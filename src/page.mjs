// Página de ofertas do link da bio (docs/, publicada pelo GitHub Pages) e gravação segura no repositório.
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

export const nextNumber = state => Math.max(0, ...Object.values(state).map(e => e.n || 0)) + 1;

export function pageEntry(deal, d, cfg, n, at = new Date()) {
  return {
    n, asin: deal.asin, title: d.title, price: `${d.price.pre} ${d.price.num}`.trim(), pct: d.pct, image: deal.image || '',
    url: `https://www.amazon.ca/dp/${deal.asin}?tag=${encodeURIComponent(cfg.amazonTag)}`,
    date: new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Toronto' }),
  };
}

const read = async f => JSON.parse(await fs.readFile(f, 'utf8'));
const git = (...args) => execFileSync('git', args, { stdio: 'inherit' });

// Aplica a mudança em cima da versão mais nova do repositório; se outra rodada gravou antes, tenta de novo.
export async function update(change, message) {
  for (let i = 0; ; i++) {
    git('fetch', '-q', 'origin', process.env.GITHUB_REF_NAME);
    git('reset', '-q', '--hard', 'FETCH_HEAD');
    const state = await read('posted.json');
    let page = await read('docs/deals.json');
    const add = item => { page = [item, ...page.filter(x => x.asin !== item.asin && x.n !== item.n)].sort((a, b) => b.n - a.n); };
    const result = change(state, add);
    await fs.writeFile('posted.json', JSON.stringify(state, null, 2));
    await fs.writeFile('docs/deals.json', JSON.stringify(page, null, 2));
    git('add', 'posted.json', 'docs/deals.json');
    try { execFileSync('git', ['diff', '--cached', '--quiet']); return result; } catch { /* há mudança */ }
    git('commit', '-qm', message);
    try { git('push', '-q'); return result; } catch (e) { if (i === 5) throw e; await new Promise(r => setTimeout(r, 2000 + Math.random() * 3000)); }
  }
}
