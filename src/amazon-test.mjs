// Teste de acesso à Creators API: busca um produto e diz se funcionou. Não manda nada para o Buffer.
import fs from 'node:fs/promises';
import { amazon, login, clean } from './amazon.mjs';

const cfg = JSON.parse(await fs.readFile('config.json', 'utf8'));
// Só o formato das credenciais, nunca o valor: ajuda a achar campo trocado ou colado errado.
const id = (process.env.AMAZON_CREDENTIAL_ID || '').trim(), secret = (process.env.AMAZON_CREDENTIAL_SECRET || '').trim();
console.log(`Tamanho: ID ${id.length}, Secret ${secret.length}. Linhas: ID ${id.split('\n').length}, Secret ${secret.split('\n').length}. ID contém "amzn1.": ${id.includes('amzn1.') ? 'sim' : 'não'}.`);
const kind = v => !v ? 'vazio' : v.startsWith('amzn1.application-oa2-client.') ? 'client id (3.x)' : v.startsWith('amzn1.oa2-cs.') ? 'client secret (3.x)' : v.startsWith('amzn1.application.') ? 'Application ID (não é a credencial)' : /\s/.test(v) ? 'tem espaço ou quebra de linha no meio' : 'outro formato';
console.log(`Formato do ID: ${kind(id)}. Formato do Secret: ${kind(secret)}.`);
try {
  const { version } = await login();
  console.log(`Login OK (credencial versão ${version}).`);
  const r = await amazon('getItems', {
    itemIds: ['B0FLYDWQDZ'], itemIdType: 'ASIN', partnerTag: cfg.amazonTag,
    resources: ['itemInfo.title', 'offersV2.listings.price'],
  });
  const item = r.itemsResult?.items?.[0];
  if (!item) throw new Error('A Amazon não devolveu o produto: ' + clean(JSON.stringify(r)));
  console.log('FUNCIONOU:', item.itemInfo?.title?.displayValue);
  console.log('Preço:', item.offersV2?.listings?.[0]?.price?.money?.displayAmount || 'não veio');
} catch (e) {
  console.error('NÃO FUNCIONOU:', clean(e.message));
  process.exitCode = 1;
}
