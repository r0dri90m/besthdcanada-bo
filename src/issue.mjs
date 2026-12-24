// Recebe uma oferta por issue do GitHub (aberta pelo favorito "Oferta → Buffer"),
// gera as artes e cria os rascunhos no Buffer. Título "Teste: ..." faz tudo menos mandar ao Buffer.
// O texto da issue é dado não confiável: só é lido como JSON e validado, nunca vai para o shell.
import fs from 'node:fs/promises';
import { PRICE_STYLES, SERIES, dealData, renderPost, renderStory, caption, loadImage } from './render.mjs';
import { draftToBuffer } from './buffer.mjs';
import { nextNumber, pageEntry, update } from './page.mjs';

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
async function finish(message) {
  console.log(message);
  await github('POST', '/comments', { body: message });
  await github('PATCH', '', { state: 'closed' });
}

function readDeal() {
  const body = issue.body || '';
  let raw;
  try { raw = JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1)); } catch { throw new Error('Não consegui ler os dados. Não apague as chaves { } nem as aspas.'); }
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

const message = `Oferta enviada ao Buffer (#${issue.number})`;
const save = (key, entry) => update(state => { state[key] = entry; }, message);
const style = (deal, state, entry) => deal.priceStyle || entry.style || PRICE_STYLES[Object.keys(state).length % PRICE_STYLES.length];

let key, entry;
try {
  const deal = readDeal();
  const link = `https://www.amazon.ca/dp/${deal.asin}?tag=${encodeURIComponent(cfg.amazonTag)}`;
  const state = await readState();
  const mine = Object.keys(state).filter(k => k.startsWith(deal.asin + '-'));
  const recent = mine.find(k => state[k].done && Date.now() - Date.parse(state[k].at) < 7 * 864e5);
  if (recent && !DRY) {
    await finish(`Essa oferta já foi enviada em ${state[recent].at.slice(0, 10)}, então não criei outra.\n\nLink de afiliado: ${link}`);
    process.exit(0);
  }
  key = mine.find(k => !state[k].done) || `${deal.asin}-${new Date().toISOString().slice(0, 10)}`;
  // Reserva o número e o formato do preço antes de gerar a arte (várias issues podem rodar juntas).
  const reserve = s => { const e = { ...s[key] }; e.style = style(deal, s, e); e.n ||= nextNumber(s); if (!DRY) s[key] = e; return e; };
  entry = DRY ? reserve({ ...state }) : await update(reserve, `Reserva o número da oferta (#${issue.number})`);
  const d = dealData({ ...deal, priceStyle: entry.style, n: entry.n }, cfg);

  const res = await fetch(deal.image);
  if (!res.ok) throw new Error('Não consegui baixar a foto: ' + res.status);
  const img = await loadImage(Buffer.from(await res.arrayBuffer()));
  const logo = cfg.logo ? await loadImage(cfg.logo).catch(() => null) : null;
  const art = { post: renderPost(d, img, logo), story: renderStory(d, img, logo) };
  if (DRY) {
    await finish(`Teste OK: li a oferta e gerei as artes. Nada foi para o Buffer.\n\nLegenda:\n\n~~~\n${caption(d)}\n~~~\n\nLink de afiliado: ${link}`);
    process.exit(0);
  }
  const altText = `${d.title} ${d.price.text}`;
  for (const type of ['post', 'story']) {
    entry[type] ||= await draftToBuffer({ image: art[type], filename: `${key}-${type}.jpg`, caption: caption(d), type, altText });
  }
  entry.done = true;
  entry.at = new Date().toISOString();
  await update((s, add) => { s[key] = entry; add(pageEntry(deal, d, cfg, entry.n)); }, message);
  await finish(`Pronto: oferta **#${entry.n}** na [página de ofertas](https://r0dri90m.github.io/besthdcanada-bo/). post e story estão em **Drafts** no [Buffer](https://publish.buffer.com). Confira e publique.\n\nLink de afiliado (para o sticker **Link** do story):\n\n${link}`);
} catch (e) {
  // Se só o post foi criado, guarda para não duplicar na próxima tentativa.
  if (entry?.post && !entry.done) await save(key, entry).catch(() => {});
  await github('POST', '/comments', { body: `Não deu certo: ${String(e.message).slice(0, 300)}\n\nCorrija o texto se for o caso, clique em **Close issue** e depois em **Reopen issue** para tentar de novo.` });
  console.error(e.message);
  process.exitCode = 1;
}
