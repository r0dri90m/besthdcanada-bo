// Cliente mínimo da Creators API da Amazon (amazon.ca).
// Secrets: AMAZON_CREDENTIAL_ID e AMAZON_CREDENTIAL_SECRET (AMAZON_CREDENTIAL_VERSION é opcional).
const MARKET = 'www.amazon.ca';
// Versões das credenciais da América do Norte: 3.1 (Login with Amazon) e 2.1 (Cognito, mais antiga).
const AUTH = {
  '3.1': { url: 'https://api.amazon.com/auth/o2/token', scope: 'creatorsapi::default', json: true },
  '2.1': { url: 'https://creatorsapi.auth.us-east-1.amazoncognito.com/oauth2/token', scope: 'creatorsapi/default', json: false },
};

// Perdoa colagem com rótulo, espaços ou quebras de linha: pega só o código "amzn1..." ou, sem ele, tira os espaços.
const env = n => { const v = (process.env[n] || '').trim(); return v.match(/amzn1\.(?:application-oa2-client|oa2-cs)\.[A-Za-z0-9._-]+/)?.[0] || v.replace(/\s+/g, ''); };
// Nunca deixa a credencial aparecer no log.
export function clean(text) {
  let t = String(text);
  for (const s of [env('AMAZON_CREDENTIAL_ID'), env('AMAZON_CREDENTIAL_SECRET')]) if (s) t = t.split(s).join('***');
  return t.slice(0, 600);
}

let session = null;
export async function login() {
  if (session) return session;
  const id = env('AMAZON_CREDENTIAL_ID'), secret = env('AMAZON_CREDENTIAL_SECRET');
  const missing = [['AMAZON_CREDENTIAL_ID', id], ['AMAZON_CREDENTIAL_SECRET', secret]].filter(x => !x[1]).map(x => x[0]);
  if (missing.length) throw new Error('Falta o secret: ' + missing.join(' e '));
  const wanted = env('AMAZON_CREDENTIAL_VERSION').replace(/^v/i, '');
  if (wanted && !AUTH[wanted]) throw new Error('Versão de credencial não suportada: ' + clean(wanted));
  const errors = [];
  for (const version of wanted ? [wanted] : Object.keys(AUTH)) {
    const a = AUTH[version];
    const body = { grant_type: 'client_credentials', client_id: id, client_secret: secret, scope: a.scope };
    const res = await fetch(a.url, {
      method: 'POST',
      headers: { 'Content-Type': a.json ? 'application/json' : 'application/x-www-form-urlencoded' },
      body: a.json ? JSON.stringify(body) : new URLSearchParams(body).toString(),
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok && j.access_token) return (session = { version, token: j.access_token });
    errors.push(`versão ${version}: ${res.status} ${clean(j.error_description || j.error || '')}`);
  }
  throw new Error('A Amazon recusou o login. ' + errors.join(' | '));
}

export async function amazon(operation, params) {
  const { version, token } = await login();
  const res = await fetch('https://creatorsapi.amazon/catalog/v1/' + operation, {
    method: 'POST',
    headers: {
      Authorization: version.startsWith('3') ? `Bearer ${token}` : `Bearer ${token}, Version ${version}`,
      'Content-Type': 'application/json',
      'x-marketplace': MARKET,
    },
    body: JSON.stringify({ marketplace: MARKET, ...params }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`A Amazon respondeu ${res.status}: ${clean(text)}`);
  return JSON.parse(text);
}
