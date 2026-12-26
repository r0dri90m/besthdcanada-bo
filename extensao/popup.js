// Lista de ofertas e envio ao robô. A chave do GitHub fica só no armazenamento da extensão:
// as páginas da Amazon não têm acesso a ela.
const REPO = 'r0dri90m/besthdcanada-bo';
const $ = id => document.getElementById(id);
const store = chrome.storage.local;
let list = [], key = '', sent = 0;

// Roda dentro da página do produto e só devolve os dados da oferta.
function readProduct() {
const q=s=>document.querySelector(s),t=s=>(q(s)?.textContent||'').trim();
const asin=(q('#ASIN')?.value)||(location.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/)||[])[1]||'';
if(!asin||!q('#productTitle')){return null}
const v=s=>(q(s)?.value||'').trim();
let price=t('#corePrice_feature_div .priceToPay .a-offscreen')||t('.priceToPay .a-offscreen')||t('.apexPriceToPay .a-offscreen')||t('#apex_offerDisplay_desktop .a-price:not(.a-text-price) .a-offscreen')||t('#corePriceDisplay_desktop_feature_div .a-price:not(.a-text-price) .a-offscreen')||t('#corePrice_desktop .a-price:not(.a-text-price) .a-offscreen')||t('#tp_price_block_total_price_ww .a-offscreen')||t('#priceblock_dealprice')||t('#priceblock_ourprice')||v('#twister-plus-price-data-price')||v('#attach-base-product-price')||t('#apex_desktop .a-price .a-offscreen');
let old=t('.basisPrice .a-offscreen')||t('#corePriceDisplay_desktop_feature_div .a-text-price .a-offscreen')||t('#corePrice_desktop .a-text-price .a-offscreen')||t('span.a-price[data-a-strike="true"] .a-offscreen');
if(!price&&old){price=old;old=''}
const li=q('#landingImage')||q('#imgTagWrapperId img');let src=li?.getAttribute('data-old-hires')||'';
if(!src){try{const d=JSON.parse(li.getAttribute('data-a-dynamic-image'));src=Object.keys(d).sort((a,b)=>d[b][0]-d[a][0])[0]}catch(e){src=li?.src||''}}
src=src.replace(/\._[^/]*_\.(jpg|png)$/i,'._AC_SL1000_.$1');
if(!price&&!q('#productTitle'))return null;
src=src.replace(/\/images\/W\/[^/]+\/images\//,'/images/');
return {asin,title:t('#productTitle').slice(0,200),price,old,image:src};
}

const body = items => '[\n' + items.map(x => JSON.stringify({ asin: x.asin, title: x.title, price: x.price, old: x.old, series: 'hot', why: '', image: x.image })).join(',\n') + '\n]';
const note = (text, url) => {
  $('note').textContent = text;
  if (url) { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.textContent = ' Ver resultado'; $('note').appendChild(a); }
};
async function setList(next) { list = next; await store.set({ list }); chrome.action.setBadgeText({ text: list.length ? String(list.length) : '' }); draw(); }

function draw() {
  $('title').textContent = `Lista: ${list.length} oferta(s)`;
  $('list').textContent = '';
  for (const x of list) {
    const row = document.createElement('div'), name = document.createElement('span'), rm = document.createElement('button');
    name.textContent = `${x.title.slice(0, 50)} ${x.price || '(sem preço)'}`;
    rm.textContent = '✕'; rm.type = 'button';
    rm.onclick = () => { sent = 0; store.remove('sent'); setList(list.filter(y => y.asin !== x.asin)); };
    row.append(name, rm); $('list').appendChild(row);
  }
  const n = Math.min(list.length, 10);
  $('send').hidden = $('clear').hidden = !list.length;
  $('send').textContent = `Mandar ${n} ao Buffer`;
  $('done').hidden = !sent;
  $('keystate').textContent = key ? 'Chave do GitHub: salva ✓' : 'Chave do GitHub: não salva (vai abrir o GitHub)';
}

$('send').onclick = async () => {
  const items = list.slice(0, 10), title = `Oferta: ${items.length} ofertas`;
  if (!key) { // sem chave: caminho antigo, com o botão Create
    sent = items.length; await store.set({ sent }); draw();
    chrome.tabs.create({ url: `https://github.com/${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body(items))}` });
    return;
  }
  $('send').disabled = true; note('Enviando...');
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/issues`, {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, Accept: 'application/vnd.github+json' }, body: JSON.stringify({ title, body: body(items) }),
    });
    if (res.status === 401) throw new Error('A chave venceu ou está errada. Crie outra e salve aqui.');
    if (res.status === 403 || res.status === 404) throw new Error('A chave não tem permissão de Issues neste repositório.');
    if (res.status !== 201) throw new Error('O GitHub respondeu ' + res.status + '.');
    const issue = await res.json(), ids = new Set(items.map(x => x.asin));
    await setList(list.filter(x => !ids.has(x.asin)));
    note(`${items.length} enviada(s). Os rascunhos aparecem no Buffer em alguns minutos.`, issue.html_url);
  } catch (e) { note('Não foi: ' + e.message + ' A lista continua aqui.'); }
  $('send').disabled = false;
};
$('done').onclick = () => { const n = sent; sent = 0; store.remove('sent'); setList(list.slice(n)); };
$('clear').onclick = () => {
  if ($('clear').dataset.ok) { delete $('clear').dataset.ok; $('clear').textContent = 'Limpar lista'; sent = 0; store.remove('sent'); setList([]); }
  else { $('clear').dataset.ok = 1; $('clear').textContent = 'Clique de novo para apagar tudo'; }
};
$('savekey').onclick = async () => {
  const v = $('key').value.trim();
  if (!v.startsWith('github_pat_')) return note('Essa não parece a chave certa: ela começa com github_pat_');
  key = v; $('key').value = ''; await store.set({ key }); note('Chave salva.'); draw();
};
$('delkey').onclick = async () => { key = ''; await store.remove('key'); note('Chave apagada deste navegador.'); draw(); };

// Abrir a extensão numa página de produto já junta a oferta.
(async () => {
  const saved = await store.get(['list', 'key', 'sent']);
  sent = saved.sent || 0;
  list = saved.list || []; key = saved.key || '';
  draw();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let item = null;
  try { item = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readProduct }))[0].result; } catch { /* aba sem acesso */ }
  if (!item) return note(list.length ? '' : 'Abra um produto na amazon.ca e clique neste ícone.');
  await setList([...list.filter(x => x.asin !== item.asin), item]);
  note(item.price ? 'Oferta adicionada.' : 'Adicionada, mas sem preço: o robô não vai aceitar. Tire e tente de novo.');
})();
