// Manda as artes para o Buffer como RASCUNHO do Instagram. Nada é publicado sozinho:
// você revisa e aprova cada post no Buffer.
// Precisa do secret BUFFER_API_KEY (crie em Buffer > Settings > API).
const API = 'https://api.buffer.com';
const UP = 'https://uploads.buffer.com/uploads';
const key = () => { const k = process.env.BUFFER_API_KEY; if (!k) throw new Error('Falta o secret BUFFER_API_KEY'); return k; };
const auth = () => ({ Authorization: `Bearer ${key()}` });

export async function gql(query, variables = {}) {
  const res = await fetch(API, { method: 'POST', headers: { ...auth(), 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables }) });
  if (res.status === 401 || res.status === 403) throw new Error('Chave do Buffer recusada (vencida ou apagada). Crie outra e atualize o secret BUFFER_API_KEY.');
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.errors?.length) throw new Error(`Buffer: ${json.errors?.[0]?.message || res.status}`);
  return json.data;
}

let ids = null;
// Descobre a organização e o canal do Instagram (ou usa BUFFER_ORG_ID / BUFFER_CHANNEL_ID).
export async function bufferIds() {
  if (ids) return ids;
  let org = process.env.BUFFER_ORG_ID, ch = process.env.BUFFER_CHANNEL_ID;
  if (!org) org = (await gql('query { account { organizations { id name } } }')).account.organizations[0]?.id;
  if (!org) throw new Error('Nenhuma organização no Buffer.');
  if (!ch) {
    const want = (process.env.IG_HANDLE || '').replace('@', '').toLowerCase();
    const list = (await gql('query($o: OrganizationId!) { channels(input: { organizationId: $o }) { id name displayName service } }', { o: org })).channels
      .filter(c => String(c.service).toLowerCase() === 'instagram');
    ch = (list.find(c => [c.name, c.displayName].some(n => String(n || '').toLowerCase() === want)) || list[0])?.id;
    if (!ch) throw new Error('Nenhum Instagram conectado no Buffer.');
    console.log('Buffer: canal do Instagram encontrado.');
  }
  return (ids = { org, ch });
}

// Sobe a imagem direto do robô (o repositório pode ser privado).
export async function upload(buf, filename) {
  const { org } = await bufferIds();
  const meta = `filename ${Buffer.from(filename).toString('base64')},organizationId ${Buffer.from(org).toString('base64')}`;
  const res = await fetch(UP, { method: 'POST', headers: { ...auth(), 'Tus-Resumable': '1.0.0', 'Content-Type': 'application/offset+octet-stream', 'Upload-Length': String(buf.length), 'Upload-Metadata': meta }, body: buf });
  if (res.status === 401 || res.status === 403) throw new Error('Chave do Buffer recusada ao subir a imagem (precisa da permissão assets:write).');
  if (res.status !== 201 && res.status !== 200) throw new Error(`Buffer upload: ${res.status} ${await res.text().catch(() => '')}`);
  const asset = await res.json();
  let status = asset.status, wait = 5000;
  for (let i = 0; status !== 'ready' && i < 8; i++) {
    if (status === 'failed') throw new Error('O Buffer não aceitou a imagem.');
    await new Promise(r => setTimeout(r, wait)); wait = Math.min(wait * 2, 60000);
    const d = await gql('query($i: AssetsInput!) { assets(input: $i) { edges { node { id status } } } }', { i: { organizationId: org, ids: [asset.id] } });
    status = d.assets.edges.find(e => e.node.id === asset.id)?.node.status;
  }
  if (status !== 'ready') throw new Error('A imagem demorou demais no Buffer.');
  return asset.id;
}

// type: 'post' (feed) ou 'story'. Sempre como rascunho.
export async function draftToBuffer({ image, filename, caption = '', type = 'post', altText = '' }) {
  const { ch } = await bufferIds();
  const assetId = await upload(image, filename);
  const input = {
    channelId: ch, text: type === 'story' ? '' : caption, schedulingType: 'automatic', mode: 'addToQueue', saveToDraft: true,
    assets: [{ image: { id: assetId, ...(altText ? { metadata: { altText } } : {}) } }],
    metadata: { instagram: { type, shouldShareToFeed: type === 'post' } },
  };
  const d = await gql('mutation($in: CreatePostInput!) { createPost(input: $in) { ... on PostActionSuccess { post { id } } ... on MutationError { message } } }', { in: input });
  if (d.createPost.message) throw new Error('Buffer: ' + d.createPost.message);
  return d.createPost.post.id;
}
