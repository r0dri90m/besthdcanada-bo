// Recebe uma oferta por issue do GitHub (aberta pelo favorito "Oferta → Buffer"),
// gera as artes e cria os rascunhos no Buffer. Título "Teste: ..." faz tudo menos mandar ao Buffer.
// O texto da issue é dado não confiável: só é lido como JSON e validado, nunca vai para o shell.
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { PRICE_STYLES, SERIES, dealData, renderPost, renderStory, caption, loadImage } from './render.mjs';
import { draftToBuffer } from './buffer.mjs';

const OWNER = 'r0dri90m';
const event = JSON.parse(await fs.readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
const issue = event.issue;
if (issue.user.login !== OWNER) process.exit(0);
const DRY = issue.title.startsWith('Teste:');
const cfg = JSON.parse(await fs.readFile('config.json', 'utf8'));
const readState = async () => JSON.parse(await fs.readFile('posted.json', 'utf8'));

async function github(method, path, body) {
  const res = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/issues/${issue.number}${path}`, {
    method, headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('GitHub: ' + res.status);
}
function readList() {
  const body = issue.body || '';
  const start = body.search(/[[{]/);
  // Tenta do último fecho para trás: pode haver texto depois do bloco de dados.
  const close = body[start] === '[' ? ']' : '}';
  let data;
  for (let end = body.lastIndexOf(close); end > start && !data; end = body.lastIndexOf(close, end - 1)) {
    try { data = JSON.parse(body.slice(start, end + 1)); } catch { /* tenta o anterior */ }
  }
  if (!data) throw new Error('Não consegui ler os dados. Não apague as chaves, colchetes nem aspas.');
  const list = Array.isArray(data) ? data : [data];
  if (!list.length || list.length > 10) throw new Error('Mande de 1 a 10 ofertas por vez.');
  return list;
}

function readDeal(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('Oferta vazia.');
  const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const price = v => { const n = parseFloat(str(v, 30).replace(/[^0-9.]/g, '')); return n > 0 && n < 100000 ? n.toFixed(2) : ''; };
  const deal = {
    asin: str(raw.asin, 10).toUpperCase(),
    title: str(raw.title, 300).split(/\s[|—–]\s|\s\|/)[0].replace(/\s*;\s*/g, ', ').trim(),
    price: price(raw.price), old: price(raw.old),
    series: Object.hasOwn(SERIES, raw.series) ? raw.series : 'hot',
    why: str(raw.why, 200), image: str(raw.image, 500),
    priceStyle: PRICE_STYLES.includes(raw.priceStyle) ? raw.priceStyle : '',
  };
  if (!/^[A-Z0-9]{10}$/.test(deal.asin)) throw new Error('Código do produto (asin) inválido.');
  if (!deal.title) throw new Error('Falta o nome do produto (title).');
  if (!deal.price) throw new Error('Falta o preço (price). Digite o preço entre as aspas e reabra a issue.');
  let url;
  try { url = new URL(deal.image); } catch { throw new Error('Falta a foto (image).'); }
  if (url.protocol !== 'https:' || !/(^|\.)(media-amazon\.com|ssl-images-amazon\.com)$/.test(url.hostname)) throw new Error('A foto precisa ser da Amazon.');
  return deal;
}

// Grava só a nossa entrada em cima da versão mais nova do repositório.
function git(...args) { execFileSync('git', args, { stdio: 'inherit' }); }
async function save(key, entry) {
  for (let i = 0; ; i++) {
    git('fetch', '-q', 'origin', process.env.GITHUB_REF_NAME);
    git('reset', '-q', '--hard', 'FETCH_HEAD');
    const state = await readState();
    state[key] = entry;
    await fs.writeFile('posted.json', JSON.stringify(state, null, 2));
    git('commit', '-qam', `Oferta enviada ao Buffer (#${issue.number})`);
    try { git('push', '-q'); return; } catch (e) { if (i === 2) throw e; }
  }
}

// Trata uma oferta e devolve o texto do resultado. Erro em uma não para as outras.
async function send(raw) {
  let key, entry;
  try {
    const deal = readDeal(raw);
    const link = `https://www.amazon.ca/dp/${deal.asin}?tag=${encodeURIComponent(cfg.amazonTag)}`;
    const state = await readState();
    const mine = Object.keys(state).filter(k => k.startsWith(deal.asin + '-'));
    const recent = mine.find(k => state[k].done && Date.now() - Date.parse(state[k].at) < 7 * 864e5);
    if (recent && !DRY) return `⏭️ **${deal.title}**: já enviada em ${state[recent].at.slice(0, 10)}, não criei outra. ${link}`;
    key = mine.find(k => !state[k].done) || `${deal.asin}-${new Date().toISOString().slice(0, 10)}`;
    entry = { ...state[key] };
    entry.style = deal.priceStyle || entry.style || PRICE_STYLES[Object.keys(state).length % PRICE_STYLES.length];
    const d = dealData({ ...deal, priceStyle: entry.style }, cfg);

    const res = await fetch(deal.image);
    if (!res.ok) throw new Error('Não consegui baixar a foto: ' + res.status);
    const img = await loadImage(Buffer.from(await res.arrayBuffer()));
    const logo = cfg.logo ? await loadImage(cfg.logo).catch(() => null) : null;
    const art = { post: renderPost(d, img, logo), story: renderStory(d, img, logo) };
    if (DRY) return `✅ **${d.title}** (teste, nada foi para o Buffer)\n\n~~~\n${caption(d)}\n~~~\n${link}`;
    const altText = `${d.title} ${d.price.text}`;
    for (const type of ['post', 'story']) {
      entry[type] ||= await draftToBuffer({ image: art[type], filename: `${key}-${type}.jpg`, caption: caption(d), type, altText });
    }
    entry.done = true;
    entry.at = new Date().toISOString();
    await save(key, entry);
    return `✅ **${d.title}**\nLink para o sticker do story: ${link}`;
  } catch (e) {
    // Se só o post foi criado, guarda para não duplicar na próxima tentativa.
    if (entry?.post && !entry.done) await save(key, entry).catch(() => {});
    failed = true;
    console.error(e.message);
    return `❌ **${String(raw?.title || raw?.asin || 'oferta').replace(/[^\p{L}\p{N} .,'-]/gu, '').slice(0, 80)}**: ${String(e.message).slice(0, 300)}`;
  }
}

let failed = false;
try {
  const results = [];
  for (const raw of readList()) results.push(await send(raw));
  const message = `${results.join('\n\n')}\n\n` + (failed
    ? 'Para tentar de novo as que falharam, clique em **Close issue** e depois em **Reopen issue**. As que já foram não se repetem.'
    : DRY ? 'Teste OK.' : 'Pronto: os rascunhos estão em **Drafts** no [Buffer](https://publish.buffer.com). Confira e publique.');
  console.log(message);
  await github('POST', '/comments', { body: message });
  if (failed) process.exitCode = 1; else await github('PATCH', '', { state: 'closed' });
} catch (e) {
  await github('POST', '/comments', { body: `Não deu certo: ${String(e.message).slice(0, 300)}` });
  console.error(e.message);
  process.exitCode = 1;
}
