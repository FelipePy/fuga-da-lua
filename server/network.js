// Descobre os endereços da rede local e abre o túnel da Cloudflare.

const os = require('os');
const fs = require('fs');
const dns = require('dns');
const https = require('https');
const { spawn } = require('child_process');

function isWSL() {
  return os.release().toLowerCase().includes('microsoft');
}

// IPs da rede local (IPv4), os mais prováveis primeiro (192.168 > 10 > 172)
function lanAddresses() {
  const list = [];
  for (const [ifname, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      if (/^(docker|br-|veth|virbr)/.test(ifname)) continue;
      list.push(a.address);
    }
  }
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);
  return list.sort((a, b) => rank(a) - rank(b));
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const MAX_ATTEMPTS = 3;

// Pergunta ao link público se ele responde de verdade.
// Conecta direto num IP da Cloudflare para não cair no cache de DNS do computador,
// que às vezes guarda "esse endereço não existe" de quando o link ainda era novo.
function probe(url, edgeIp) {
  return new Promise((resolve) => {
    const req = https.get(`${url}/api/ping`, {
      timeout: 8000,
      lookup: edgeIp ? (host, opts, cb) => (opts?.all ? cb(null, [{ address: edgeIp, family: 4 }]) : cb(null, edgeIp, 4)) : undefined,
    }, (res) => { res.resume(); resolve(res.statusCode); });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(0));
  });
}

// Abre um "quick tunnel" uma vez. Resolve com { url, child } quando conectado, ou null.
function openOnce(bin, port, logLines) {
  return new Promise((resolve) => {
    // http2 (TCP) é mais confiável que QUIC (UDP), que muitas redes bloqueiam.
    const protocol = process.env.TUNNEL_PROTOCOL || 'http2';
    // 127.0.0.1 em vez de "localhost": evita o cloudflared tentar IPv6 (::1)
    const child = spawn(bin, ['tunnel', '--no-autoupdate', '--protocol', protocol, '--url', `http://127.0.0.1:${port}`], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let url = null;
    let done = false;
    const finish = (value) => { if (!done) { done = true; clearTimeout(timer); resolve(value); } };
    const timer = setTimeout(() => { child.kill(); finish(null); }, 45000);

    const onData = (buf) => {
      const text = buf.toString();
      if (process.env.TUNNEL_DEBUG) process.stderr.write(text);
      for (const l of text.split('\n')) if (/ERR|WRN|error/i.test(l)) logLines.push(l.trim());
      const m = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (m && !url) url = m[0];
      if (url && /Registered tunnel connection/.test(text)) finish({ url, child });
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (err) => { logLines.push(err.message); finish(null); });
    child.on('exit', () => finish(null));
  });
}

// Abre o túnel, confere se o link responde e, se não responder, tenta um link novo.
// Chama onUrl(url) só quando o link estiver funcionando.
async function startTunnel(port, onUrl, log = console.log) {
  let bin;
  try {
    const cf = require('cloudflared');
    bin = cf.bin;
    if (!fs.existsSync(bin)) {
      log('⏬ Baixando o cloudflared (só na primeira vez)...');
      await cf.install(bin);
    }
  } catch (err) {
    log(`⚠️  Não consegui preparar o cloudflared: ${err.message}`);
    return;
  }

  let current = null;
  const stop = () => current?.kill();
  process.on('exit', stop);
  process.on('SIGINT', () => { stop(); process.exit(0); });
  process.on('SIGTERM', () => { stop(); process.exit(0); });

  const edgeIp = await new Promise((r) => dns.lookup('trycloudflare.com', { family: 4 }, (e, a) => r(e ? null : a)));
  const logLines = [];

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const opened = await openOnce(bin, port, logLines);
    if (!opened) {
      log(`⚠️  Tentativa ${attempt}/${MAX_ATTEMPTS}: o cloudflared não conseguiu conectar.`);
      continue;
    }
    current = opened.child;
    log(`🔎 Link criado (${opened.url}). Conferindo se ele responde...`);

    // O endereço novo pode levar alguns segundos para começar a responder.
    let status = 0;
    for (let i = 0; i < 12; i++) {
      await wait(5000);
      status = await probe(opened.url, edgeIp);
      if (status === 200) break;
      if (current.exitCode !== null) break;
    }
    if (status === 200) {
      opened.child.on('exit', (code) => log(`⚠️  O túnel da Cloudflare caiu (código ${code}). Reinicie o servidor para ganhar um link novo.`));
      onUrl(opened.url);
      return;
    }
    log(`⚠️  Tentativa ${attempt}/${MAX_ATTEMPTS}: o link não respondeu (código ${status || 'sem resposta'}).${attempt < MAX_ATTEMPTS ? ' Pegando outro...' : ''}`);
    current.kill();
    current = null;
  }

  log('\n❌ O link público da Cloudflare não funcionou. O jogo continua na rede local.');
  if (logLines.length) log('   Últimas mensagens do cloudflared:\n   ' + logLines.slice(-5).join('\n   '));
  log('   Os links gratuitos (trycloudflare.com) não têm garantia e às vezes ficam fora do ar.');
  log('   Veja "Problemas comuns" no README para outras opções.');
}

module.exports = { lanAddresses, startTunnel, isWSL };
