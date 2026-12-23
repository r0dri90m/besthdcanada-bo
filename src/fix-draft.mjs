// Uso único: tira "link in bio" dos rascunhos do Ray-Ban que já estão no Buffer (legenda e arte).
// Só edita rascunhos existentes: não cria, não agenda e não publica nada.
import fs from 'node:fs/promises';
import { dealData, renderPost, renderStory, loadImage } from './render.mjs';
import { gql, upload } from './buffer.mjs';

const KEY = 'B0FLYDWQDZ-2026-12-23';
const read = async f => JSON.parse(await fs.readFile(f, 'utf8'));
const cfg = await read('config.json'), st = (await read('posted.json'))[KEY];
const deal = (await read('deals.json')).find(d => d.asin === 'B0FLYDWQDZ');
const d = dealData({ ...deal, priceStyle: 'approx' }, cfg);
const res = await fetch(deal.image);
if (!res.ok) throw new Error('Foto: ' + res.status);
const img = await loadImage(Buffer.from(await res.arrayBuffer()));
const logo = await loadImage(cfg.logo);

for (const type of ['post', 'story']) {
  const id = st[type];
  const { post } = await gql('query($i: PostInput!) { post(input: $i) { id status text } }', { i: { id } });
  if (post.status !== 'draft') { console.log(`${type}: status "${post.status}", não mexi.`); continue; }
  const text = (post.text || '').split('\n').filter(l => !l.startsWith('👉 Link')).join('\n').replace(/\n{3,}/g, '\n\n');
  const assetId = await upload((type === 'post' ? renderPost : renderStory)(d, img, logo), `${KEY}-${type}-v2.jpg`);
  const input = {
    id, text, schedulingType: 'automatic', saveToDraft: true,
    assets: [{ image: { id: assetId, metadata: { altText: `${d.title} ${d.price.text}` } } }],
    metadata: { instagram: { type, shouldShareToFeed: type === 'post' } },
  };
  const r = await gql('mutation($in: EditPostInput!) { editPost(input: $in) { ... on PostActionSuccess { post { id status text } } ... on MutationError { message } } }', { in: input });
  if (r.editPost.message) throw new Error(`${type}: ${r.editPost.message}`);
  console.log(`${type}: corrigido, status "${r.editPost.post.status}".`);
  console.log(r.editPost.post.text);
}
