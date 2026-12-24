// Robô de ofertas: lê a fila (deals.json), gera as artes e manda como rascunho para o Buffer.
// Uso: node src/run.mjs            (publica o que já está na hora)
//      DRY_RUN=1 node src/run.mjs  (só gera as artes em public/, não manda nada)
import fs from 'node:fs/promises';
import path from 'node:path';
import { nextNumber, pageEntry, update } from './page.mjs';
import { PRICE_STYLES, dealData, renderPost, renderStory, caption, loadImage } from './render.mjs';
import { draftToBuffer } from './buffer.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DRY = !!process.env.DRY_RUN;
const cfg = JSON.parse(await fs.readFile(path.join(root, 'config.json'), 'utf8'));
const deals = JSON.parse(await fs.readFile(path.join(root, 'deals.json'), 'utf8'));
const statePath = path.join(root, 'posted.json');
const state = JSON.parse(await fs.readFile(statePath, 'utf8').catch(() => '{}'));
const keyOf = d => (d.asin || d.title).replace(/[^A-Za-z0-9]+/g, '-').slice(0, 40) + (d.at ? '-' + d.at.slice(0, 10) : '');
const now = Date.now();
// Só baixa fotos da Amazon por https.
const safeUrl = u => { const x = new URL(u); if (x.protocol !== 'https:' || !/(^|\.)(media-amazon\.com|ssl-images-amazon\.com)$/.test(x.hostname)) throw new Error('Foto fora da Amazon: ' + u); return x.href; };
const due = deals.filter(d => !state[keyOf(d)]?.done && (DRY || !d.at || Date.parse(d.at) <= now)).slice(0, cfg.maxPerRun || 3);
if (!due.length) { console.log('Nada na hora de postar.'); process.exit(0); }

const logo = cfg.logo ? await loadImage(path.join(root, cfg.logo)).catch(() => null) : null;
await fs.mkdir(path.join(root, 'public'), { recursive: true });
const made = [];
for (const deal of due) {
  const key = keyOf(deal);
  // O formato do preço alterna a cada oferta; "priceStyle" no deals.json escolhe um à mão.
  const saved = state[key] || (state[key] = {});
  saved.style = deal.priceStyle || saved.style || PRICE_STYLES[(Object.keys(state).length - 1) % PRICE_STYLES.length];
  saved.n ||= nextNumber(state);
  const d = dealData({ ...deal, priceStyle: saved.style, n: saved.n }, cfg);
  const img = await loadImage(deal.image_file ? path.join(root, deal.image_file) : Buffer.from(await (await fetch(safeUrl(deal.image))).arrayBuffer()));
  const files = {};
  if (deal.post !== false) { files.post = `public/${key}-post.jpg`; await fs.writeFile(path.join(root, files.post), renderPost(d, img, logo)); }
  if (deal.story !== false) { files.story = `public/${key}-story.jpg`; await fs.writeFile(path.join(root, files.story), renderStory(d, img, logo)); }
  made.push({ deal, key, d, files });
  console.log('Artes geradas:', Object.values(files).join(', '));
}
if (DRY) process.exit(0);

let failed = false;
const pageItems = [];
for (const { deal, key, d, files } of made) {
  const st = state[key] || {};
  try {
    const alt = `${d.title} ${d.price.text}`.trim();
    if (files.post && !st.post) st.post = await draftToBuffer({ image: await fs.readFile(path.join(root, files.post)), filename: path.basename(files.post), caption: deal.caption || caption(d), type: 'post', altText: alt });
    if (files.story && !st.story) st.story = await draftToBuffer({ image: await fs.readFile(path.join(root, files.story)), filename: path.basename(files.story), type: 'story', altText: alt });
    st.done = true; st.at = new Date().toISOString();
    if (deal.asin) pageItems.push(pageEntry(deal, d, cfg, st.n));
    console.log('Rascunho no Buffer:', d.title);
  } catch (e) { st.error = e.message; failed = true; console.error('Falhou:', d.title, e.message); }
  state[key] = st;
}
await update((s, add) => { Object.assign(s, state); pageItems.forEach(add); }, 'Ofertas enviadas ao Buffer');
// Erro deixa o robô vermelho no GitHub, e o GitHub te avisa por e-mail.
if (failed) process.exitCode = 1;
