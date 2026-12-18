// Private review only. Access must guard the whole hostname. Verify its signed
// user assertion here too, before resolving *either* static assets or R2.
const hash = /^[a-f0-9]{64}$/;
const types = { 'reading.webp':'image/webp', 'thumb.webp':'image/webp', 'full.jpg':'image/jpeg' };
const algorithm = { name:'RSASSA-PKCS1-v1_5', hash:'SHA-256' };
const utf8 = new TextDecoder('utf-8', {fatal:true,ignoreBOM:false});
let keyCache;

function decode(value) {
  if (!/^[a-zA-Z0-9_-]+$/.test(value)) throw Error('Invalid base64url');
  const raw = atob(value.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}

async function signingKey(issuer, kid) {
  // Cache imported public keys only, never an assertion, identity or response.
  if (!keyCache || keyCache.issuer !== issuer || keyCache.until < Date.now()) {
    const certs = await fetch(issuer + '/cdn-cgi/access/certs', {redirect:'manual'});
    if (!certs.ok) throw Error('Signing keys unavailable');
    const keys = new Map();
    for (const jwk of (await certs.json()).keys) {
      if (jwk.kty === 'RSA' && jwk.alg === 'RS256' && jwk.kid && (!jwk.use || jwk.use === 'sig')) {
        keys.set(jwk.kid, await crypto.subtle.importKey('jwk', {kty:'RSA',n:jwk.n,e:jwk.e,alg:'RS256',ext:true}, algorithm, false, ['verify']));
      }
    }
    if (!keys.size) throw Error('No signing keys');
    keyCache = {issuer, keys, until: Date.now()+300000};
  }
  return keyCache.keys.get(kid);
}

async function allowed(request, env) {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || token.length > 16384 || !hash.test(env.ACCESS_AUD) ||
      !env.ACCESS_TEAM || !/^[a-z0-9-]+$/.test(env.ACCESS_TEAM)) return false;
  const issuer = 'https://' + env.ACCESS_TEAM + '.cloudflareaccess.com';
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [head,body,signature] = parts;
  const header = JSON.parse(utf8.decode(decode(head)));
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || header.crit || 'b64' in header) return false;
  const key = await signingKey(issuer, header.kid);
  if (!key || !await crypto.subtle.verify(algorithm, key, decode(signature),
       new TextEncoder().encode(head + '.' + body))) return false;
  const claims = JSON.parse(utf8.decode(decode(body)));
  const now = Date.now()/1000;
  return claims.iss === issuer && Array.isArray(claims.aud) && claims.aud.includes(env.ACCESS_AUD) &&
    claims.type === 'app' && typeof claims.email === 'string' && !!claims.email &&
    Number.isFinite(claims.exp) && claims.exp > now &&
    (claims.nbf === undefined || (Number.isFinite(claims.nbf) && claims.nbf <= now));
}

function protect(response) {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control','private, no-store');
  headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
  headers.set('X-Content-Type-Options','nosniff');
  headers.set('Referrer-Policy','no-referrer');
  return new Response(response.body,{status:response.status,headers});
}
const empty = status => protect(new Response(null,{status}));

export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    if (url.protocol !== 'https:' || url.host !== env.REVIEW_HOST) return empty(403);
    try {
      if (!await allowed(request,env)) return empty(403);
    } catch { return empty(403) }
    if (!['HEAD','GET'].includes(request.method)) return empty(405);
    try {
      if (!url.pathname.startsWith('/media/')) return protect(await env.ASSETS.fetch(request));
      const m = /^\/media\/v01\/(\d{4})\/(reading\.webp|thumb\.webp|full\.jpg)$/.exec(url.pathname);
      if (!m || Number(m[1]) < 1 || Number(m[1]) > 1346) return empty(404);
      if (!hash.test(env.MEDIA_RELEASE)) return empty(503);
      const key = 'calov/' + env.MEDIA_RELEASE + '/v01/' + m[1] + '/' + m[2];
      const head = request.method === 'HEAD';
      const item = head ? await env.SCANS.head(key) : await env.SCANS.get(key);
      if (!item) return empty(404);
      return protect(new Response(head ? null : item.body, {headers:{
        'Content-Type':types[m[2]], 'Content-Length':String(item.size), ETag:item.httpEtag
      }}));
    } catch { return empty(503) }
  }
};
