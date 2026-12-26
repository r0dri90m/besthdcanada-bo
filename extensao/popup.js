// Lista de ofertas. O envio ao GitHub é feito pelo background.js, sem chave.
const $ = id => document.getElementById(id);
const store = chrome.storage.local;
let list = [], sent = 0;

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
}

$('send').onclick = () => { $('send').disabled = true; note('Enviando...'); chrome.runtime.sendMessage('send'); };
// O background avisa pelo armazenamento o que aconteceu.
chrome.storage.onChanged.addListener(c => {
  if (c.list) list = c.list.newValue || [];
  if (c.sent) sent = c.sent.newValue || 0;
  draw();
  if (c.note) { note(c.note.newValue, c.link?.newValue); if (c.note.newValue !== 'Enviando...') $('send').disabled = false; }
});
$('done').onclick = () => { const n = sent; sent = 0; store.remove('sent'); setList(list.slice(n)); };
$('clear').onclick = () => {
  if ($('clear').dataset.ok) { delete $('clear').dataset.ok; $('clear').textContent = 'Limpar lista'; sent = 0; store.remove('sent'); setList([]); }
  else { $('clear').dataset.ok = 1; $('clear').textContent = 'Clique de novo para apagar tudo'; }
};
// Abrir a extensão numa página de produto já junta a oferta.
(async () => {
  const saved = await store.get(['list', 'sent']);
  store.remove('key'); // chave da versão anterior, se existir
  sent = saved.sent || 0;
  list = saved.list || [];
  draw();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let item = null;
  try { item = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readProduct }))[0].result; } catch { /* aba sem acesso */ }
  if (!item) return note(list.length ? '' : 'Abra um produto na amazon.ca e clique neste ícone.');
  await setList([...list.filter(x => x.asin !== item.asin), item]);
  note(item.price ? 'Oferta adicionada.' : 'Adicionada, mas sem preço: o robô não vai aceitar. Tire e tente de novo.');
})();
