// Abre a página de nova issue já preenchida (com o login do GitHub que o Chrome já tem),
// clica em Create e fecha a aba. Nenhuma chave é usada nem guardada.
const PAGE = '/r0dri90m/besthdcanada-bo/issues/new';
const store = chrome.storage.local;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const say = (note, extra = {}) => store.set({ note, ...extra });

// Roda só na aba que a extensão abriu. Só clica se for a nossa página e com a nossa lista preenchida.
async function clickCreate(path, asins) {
  for (let i = 0; i < 40; i++) {
    if (location.hostname !== 'github.com' || location.pathname !== path) return false;
    const filled = [...document.querySelectorAll('textarea')].some(t => asins.every(a => t.value.includes(a)));
    const button = document.querySelector('[data-testid="create-issue-button"]')
      || [...document.querySelectorAll('button')].find(b => /^(Create|Submit new issue)$/.test(b.textContent.trim()));
    if (filled && button && !button.disabled) { button.click(); return true; }
    await new Promise(r => setTimeout(r, 500));
  }
  return false;
}

async function send() {
  const { list = [] } = await store.get('list');
  const items = list.slice(0, 10);
  if (!items.length) return;
  const body = '[\n' + items.map(x => JSON.stringify({ asin: x.asin, title: x.title.slice(0, 100), price: x.price, old: x.old, series: 'hot', why: '', image: x.image })).join(',\n') + '\n]';
  const url = `https://github.com${PAGE}?title=${encodeURIComponent(`Oferta: ${items.length} ofertas`)}&body=${encodeURIComponent(body)}`;
  await say('Enviando...', { sent: items.length, link: '' });
  const tab = await chrome.tabs.create({ url, active: false });

  let clicked = false;
  try {
    for (let i = 0; i < 60 && (await chrome.tabs.get(tab.id)).status !== 'complete'; i++) await sleep(500);
    const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: clickCreate, args: [PAGE, items.map(x => x.asin)] });
    clicked = !!r.result;
  } catch { /* não está logado (outra página) ou a aba foi fechada */ }

  if (!clicked) {
    await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
    await say('Não consegui clicar sozinho. Na aba do GitHub, faça login se pedir e clique em Create. Depois use o botão verde.');
  }
  // Só tira da lista quando a issue existe de verdade (o endereço vira /issues/número).
  for (let i = 0; i < 40; i++) {
    const t = await chrome.tabs.get(tab.id).catch(() => null);
    if (!t) return;
    if (/^https:\/\/github\.com\/r0dri90m\/besthdcanada-bo\/issues\/\d+/.test(t.url || '')) {
      const { list: now = [] } = await store.get('list');
      const ids = new Set(items.map(x => x.asin)), rest = now.filter(x => !ids.has(x.asin));
      await say(`${items.length} enviada(s). Os rascunhos aparecem no Buffer em alguns minutos.`, { list: rest, sent: 0, link: t.url });
      chrome.action.setBadgeText({ text: rest.length ? String(rest.length) : '' });
      await chrome.tabs.remove(tab.id).catch(() => {});
      return;
    }
    await sleep(500);
  }
  if (clicked) await say('Cliquei em Create, mas não confirmei o envio. Confira a aba do GitHub. A lista continua aqui.');
}

let busy = false;
chrome.runtime.onMessage.addListener(msg => {
  if (msg !== 'send' || busy) return;
  busy = true;
  send().catch(e => say('Não foi: ' + e.message + ' A lista continua aqui.')).finally(() => { busy = false; });
});
