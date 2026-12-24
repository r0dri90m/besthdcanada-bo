// Desenha o post (1080x1350) e o stories (1080x1920) de uma oferta.
// Mesmo visual do Gerador de ofertas, mas roda no servidor.
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
GlobalFonts.registerFromPath(path.join(dir, '../fonts/ArchivoBlack.ttf'), 'ArchivoBlack');
GlobalFonts.registerFromPath(path.join(dir, '../fonts/Archivo.ttf'), 'Archivo');

const RED = '#e8322b', INK = '#141414', YEL = '#ffc72c', GRY = '#8a8a8a';
export const SERIES = {
  hot: { en: 'Hot Deal', pt: 'Oferta quente', c: RED, tag: '#hotdeals' },
  daily: { en: 'Daily Deal', pt: 'Oferta do dia', c: RED, tag: '#dailydeals' },
  ate25: { en: 'Under $25', pt: 'Achados até $25', c: RED, tag: '#achadosate25' },
  casa: { en: 'Home Find', pt: 'Casa e cozinha', c: '#1e9e5a', tag: '#casaecozinha' },
  tech: { en: 'Tech Deal', pt: 'Tech e gadgets', c: '#1f4fd8', tag: '#techdeals' },
  familia: { en: 'Family Find', pt: 'Família e bebê', c: '#f28c28', tag: '#familydeals' },
  menor: { en: 'Lowest Price Ever', pt: 'Menor preço histórico', c: YEL, tag: '#menorpreco' },
  datas: { en: 'Boxing Day', pt: 'Boxing Day', c: INK, tag: '#boxingday' },
};
const TX = {
  en: { aff: 'affiliate link', bio: 'link in bio', off: 'off', low: 'LOWEST PRICE EVER' },
  pt: { aff: 'link de afiliado', bio: 'link na bio', off: 'off', low: 'MENOR PREÇO HISTÓRICO' },
};
const F = (w, s) => (w >= 800 ? `${s}px ArchivoBlack` : `${w} ${s}px Archivo`);
// Formas de mostrar o preço. 'under' usa sempre um valor acima do preço real; 'only' e 'exact' usam o preço exato.
const PRICE_STYLES = ['approx', 'under', 'only', 'exact'];
function priceParts(p, style, lang) {
  if (p == null) return { pre: '', num: '', text: '' };
  const en = lang === 'en', exact = '$' + p.toFixed(2);
  if (style === 'under') { const n = '$' + (Math.floor(p) + 1), pre = en ? 'Under' : 'Menos de'; return { pre, num: n, text: `${pre.toLowerCase()} ${n}` }; }
  if (style === 'only') { const pre = en ? 'Only' : 'Só'; return { pre, num: exact, text: `${pre.toLowerCase()} ${exact}` }; }
  if (style === 'exact') return { pre: '', num: exact, text: exact };
  const n = Math.round(p); return { pre: '', num: '~$' + n, text: `${en ? 'about' : 'cerca de'} $${n}` };
}
function priceFoot(style, lang, hasPct) {
  if (style === 'approx') return lang === 'en' ? 'Discount verified at time of posting. Price is approximate and subject to change.' : 'Desconto verificado no momento da publicação. Preço aproximado, pode mudar.';
  if (lang === 'en') return `${hasPct ? 'Price & discount' : 'Price'} verified at time of posting. Subject to change.`;
  return `${hasPct ? 'Preço e desconto verificados' : 'Preço verificado'} no momento da publicação. Pode mudar.`;
}
// Desenha "Under $45" com a primeira palavra menor, encolhendo se não couber ao lado do botão.
function drawPrice(c, parts, x, y, k, maxW) {
  let s = 130 * k, pw = 0, nw = 0;
  for (;;) { pw = 0; if (parts.pre) { c.font = F(900, s * 0.45); pw = c.measureText(parts.pre + ' ').width; } c.font = F(900, s); nw = c.measureText(parts.num).width; if (pw + nw <= maxW || s < 40) break; s -= 4; }
  if (parts.pre) { c.font = F(900, s * 0.45); c.fillText(parts.pre, x, y); }
  c.font = F(900, s); c.fillText(parts.num, x + pw, y);
}
const num = s => { const n = parseFloat(String(s ?? '').replace(/[^0-9.,]/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.')); return isFinite(n) ? n : null; };

export function dealData(deal, cfg = {}) {
  const lang = deal.lang || cfg.lang || 'en', sid = SERIES[deal.series] ? deal.series : 'hot', S = { id: sid, ...SERIES[sid] };
  const p = num(deal.price), o = num(deal.old), ok = p != null && o != null && o > p;
  const style = PRICE_STYLES.includes(deal.priceStyle) ? deal.priceStyle : 'approx';
  const linkInBio = !!(deal.linkInBio ?? cfg.linkInBio);
  return { n: deal.n || 0, linkInBio, style, price: priceParts(p, style, lang), foot: priceFoot(style, lang, ok), lang, L: TX[lang], S, name: S[lang], p, o: ok ? o : null, pct: ok ? Math.round((1 - p / o) * 100) : 0, eco: ok ? o - p : 0,
    title: String(deal.title || '').trim(), why: String(deal.why || '').trim(), low: !!deal.low || deal.series === 'menor', handle: deal.handle || cfg.handle || '' };
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function wrap(c, text, maxW, lines) { const words = text.split(/\s+/), out = []; let cur = ''; for (const w of words) { const t = cur ? cur + ' ' + w : w; if (c.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; } if (cur) out.push(cur); if (out.length > lines) { out.length = lines; let l = out[lines - 1]; while (c.measureText(l + '…').width > maxW && l.length) l = l.slice(0, -1); out[lines - 1] = l.trimEnd() + '…'; } return out; }
function head(c, d, W, y, size) { let s = size; c.font = F(900, s); while (c.measureText(d.name).width > W - 140 && s > 60) { s -= 6; c.font = F(900, s); } c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(d.name, W / 2, y); c.fillStyle = d.S.c === INK ? RED : d.S.c; rr(c, W / 2 - 80, y + 26, 160, 12, 6); c.fill(); }
function photo(c, img, x, y, w, h) { if (!img) return; const s = Math.min(w / img.width, h / img.height), iw = img.width * s, ih = img.height * s; c.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); }
function lowSeal(c, d, x, y) { if (!d.low) return; c.font = F(900, 34); const w = c.measureText(d.L.low).width + 48; c.fillStyle = YEL; rr(c, x, y, w, 64, 12); c.fill(); c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(d.L.low, x + 24, y + 34); }
function nameLine(c, d, W, y, size) { c.fillStyle = '#4a4a4a'; c.font = F(600, size); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(wrap(c, d.title, W - 160, 1)[0] || '', W / 2, y); }
function priceBlock(c, d, x, y, k, maxW) { c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = RED; let yy = y; if (d.pct) { c.font = F(900, 90 * k); c.fillText(`${d.pct}% ${d.L.off}`, x, yy); yy += 130 * k; } drawPrice(c, d.price, x, yy, k, maxW); }
function linkIcon(c, x, y, r) { c.save(); c.strokeStyle = '#fff'; c.lineWidth = r * 0.28; c.translate(x, y); c.rotate(-Math.PI / 4); rr(c, -r * 1.15, -r * 0.45, r * 1.3, r * 0.9, r * 0.45); c.stroke(); rr(c, -r * 0.15, -r * 0.45, r * 1.3, r * 0.9, r * 0.45); c.stroke(); c.restore(); }
function dealPill(c, text, x, y, h) { c.font = F(700, h * 0.4); const w = c.measureText(text).width + h * 1.5; c.fillStyle = INK; rr(c, x, y, w, h, h * 0.28); c.fill(); linkIcon(c, x + h * 0.55, y + h / 2, h * 0.2); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(text, x + h, y + h / 2 + 2); }
function dealNumber(c, d, x, y, size) { if (!d.linkInBio || !d.n) return; c.font = F(900, size); c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(`Deal #${d.n}`, x, y); }
function handlePill(c, d, logo, W, y, h) { const t = d.handle ? (d.handle.startsWith('@') ? d.handle : '@' + d.handle) : ''; if (!t) return; c.font = F(800, h * 0.5); const lw = logo ? h * 0.8 + 14 : 0, w = c.measureText(t).width + h + lw, x = (W - w) / 2; c.fillStyle = '#fde3e1'; rr(c, x, y, w, h, h / 2); c.fill(); if (logo) { c.save(); c.beginPath(); c.arc(x + h * 0.8, y + h / 2, h * 0.4, 0, 7); c.clip(); c.drawImage(logo, x + h * 0.4, y + h * 0.1, h * 0.8, h * 0.8); c.restore(); } c.fillStyle = INK; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, x + h * 0.5 + lw, y + h / 2 + 2); }
function disclaimer(c, d, W, y, size) { c.fillStyle = '#555'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = F(700, size * 1.25); c.fillText(d.L.aff, W / 2, y); c.font = F(500, size); c.fillText(d.foot, W / 2, y + size * 1.6); }

export function renderPost(d, img, logo) {
  const W = 1080, H = 1350, cv = createCanvas(W, H), c = cv.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); head(c, d, W, 165, 124); photo(c, img, 120, 230, 840, 640); lowSeal(c, d, 120, 810); nameLine(c, d, W, 935, 38); priceBlock(c, d, 90, 1040, 0.85, d.linkInBio ? 490 : 900); if (d.linkInBio) dealPill(c, d.L.bio, 600, 1010, 104); dealNumber(c, d, 604, 992, 44); handlePill(c, d, logo, W, 1195, 64); disclaimer(c, d, W, 1296, 24);
  return cv.toBuffer('image/jpeg', 92);
}
// No stories automático a API não põe a figurinha de link, então a arte pode dizer "link in bio" (config.json > linkInBio).
export function renderStory(d, img, logo) {
  const W = 1080, H = 1920, cv = createCanvas(W, H), c = cv.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); head(c, d, W, 380, 150); photo(c, img, 90, 450, 900, 730); lowSeal(c, d, 110, 1110); nameLine(c, d, W, 1255, 42); priceBlock(c, d, 90, 1370, 1, d.linkInBio ? 500 : 900); if (d.linkInBio) dealPill(c, d.L.bio, 610, 1340, 120); dealNumber(c, d, 614, 1320, 52); handlePill(c, d, logo, W, 1620, 84); disclaimer(c, d, W, 1760, 26);
  return cv.toBuffer('image/jpeg', 92);
}
function tagsFor(d) { const t = (d.lang === 'en' ? ['#amazonfinds', '#amazoncanada', '#canadadeals'] : ['#promocoescanada', '#achadosamazon', '#brasileirosnocanada']).concat(d.S.tag, '#amazonca'); return [...new Set(t)].slice(0, 5).join(' '); }
function captionEN(d){const P=d.price.text,A=[d.foot,'#ad As an Amazon Associate I earn from qualifying purchases.'],id=d.S.id;let L;
 if(id==='ate25')L=[`Under $25 find 💸 ${d.title}: ${P}`+(d.pct?` (${d.pct}% off)`:''),d.why,'',"👉 Comment DEAL and I'll DM you the link",...A];
 else if(id==='menor'||d.low)L=[`⚠️ LOWEST PRICE EVER: ${d.title} is now ${P}. Checked the price history, it's never been this low.`,d.why,'','👉 Link in bio and stories',...A];
 else if(id==='datas')L=[`🎁 BOXING DAY: ${d.title}`+(d.pct?` ${d.pct}% off, now ${P}`:` ${P}`),d.why,'','Posting the best deals all day in stories. Turn on notifications 🔔',...A];
 else L=[`🔥 ${d.title} for ${P}`+(d.pct?` (${d.pct}% off)`:''),d.why,'',`👉 Link in bio and stories`,...A];
 return L.filter(x=>x!=null&&(d.linkInBio||!x.startsWith('👉 Link'))).join('\n').replace(/\n{3,}/g,'\n\n')+'\n\n'+tagsFor(d)}
export function caption(d) {
  const text = baseCaption(d);
  if (!d.linkInBio || !d.n) return text;
  // "Deal #N, link in bio": o número é o mesmo da página de ofertas.
  const lines = text.split('\n'), line = d.lang === 'en' ? `👉 Deal #${d.n}, link in bio` : `👉 Oferta #${d.n}, link na bio`;
  const i = lines.findIndex(l => l.startsWith('👉 Link'));
  if (i >= 0) lines[i] = line; else lines.splice(lines.indexOf(d.foot), 0, line);
  return lines.join('\n');
}
function baseCaption(d) {
  if (d.lang === 'en') return captionEN(d);
  const P=d.price.text;
  const tags = (d.lang === 'en' ? ['#amazonfinds', '#amazoncanada', '#canadadeals'] : ['#promocoescanada', '#achadosamazon', '#brasileirosnocanada']).concat(d.S.tag, '#amazonca');
  const L = d.lang === 'en'
    ? [`🔥 ${d.title} for ${P}` + (d.pct ? ` (${d.pct}% off)` : ''), '', d.why, '', '👉 Link in bio and stories', d.foot, '#ad As an Amazon Associate I earn from qualifying purchases.', '', [...new Set(tags)].slice(0, 5).join(' ')]
    : [`🔥 ${d.title} por ${P}` + (d.pct ? ` (${d.pct}% off)` : ''), '', d.why, '', '👉 Link na bio e nos stories', d.foot, '#ad | Link de afiliado: posso ganhar comissão sem custo extra para você.', '', [...new Set(tags)].slice(0, 5).join(' ')];
  return L.filter(x => d.linkInBio || !x.startsWith('👉 Link')).join('\n').replace(/\n{3,}/g, '\n\n');
}
export { loadImage, PRICE_STYLES };
