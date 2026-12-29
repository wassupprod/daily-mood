// Daily Mood : petit serveur de synchronisation pour Cloudflare Workers.
//
// À configurer dans le tableau de bord Cloudflare :
//   - une liaison KV nommée DAILY_MOOD (stockage des notes) ;
//   - un secret nommé SECRET (le code que vous saisissez dans l'application) ;
//   - facultatif : une variable ALLOWED_ORIGINS, liste d'adresses séparées par des virgules.
//
// Une seule route utile : POST /sync, protégée par l'en-tête « Authorization: Bearer <code> ».
// L'application envoie ses jours et ses suppressions ; le serveur fusionne (le plus récent gagne)
// et renvoie l'état complet.

const STATE_KEY = 'state';
const DEFAULT_ORIGINS = ['https://wassupprod.github.io'];
const MAX_BODY = 1_000_000; // 1 Mo
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',') : DEFAULT_ORIGINS).map((s) => s.trim());
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (allowed.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// Comparaison à durée constante : on compare les empreintes, pas les textes.
async function sameSecret(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const u = new Uint8Array(x);
  const v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0;
}

function validEntry(e) {
  return (
    e && typeof e === 'object' &&
    typeof e.date === 'string' && DATE_RE.test(e.date) &&
    Number.isInteger(e.humeur) && e.humeur >= 1 && e.humeur <= 5 &&
    typeof e.ts === 'number' && Number.isFinite(e.ts) &&
    JSON.stringify(e).length < 4000
  );
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (request.method === 'GET' && url.pathname === '/') {
      return new Response('Daily Mood : serveur de synchronisation en ligne.', {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    if (request.method !== 'POST' || url.pathname !== '/sync') {
      return json({ error: 'not_found' }, 404, cors);
    }

    if (!env.SECRET || !env.DAILY_MOOD) {
      return json({ error: 'not_configured', message: 'Liaison KV DAILY_MOOD ou secret SECRET manquant.' }, 500, cors);
    }

    const auth = request.headers.get('Authorization') || '';
    const given = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!given || !(await sameSecret(given, env.SECRET))) {
      return json({ error: 'unauthorized' }, 401, cors);
    }

    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: 'too_large' }, 413, cors);
    let body;
    try {
      body = JSON.parse(text);
    } catch (e) {
      return json({ error: 'bad_json' }, 400, cors);
    }

    const state = (await env.DAILY_MOOD.get(STATE_KEY, 'json')) || { days: {}, removed: {} };
    state.days = state.days || {};
    state.removed = state.removed || {};
    let changed = false;

    // 1. Suppressions : elles l'emportent sur une version plus ancienne du même jour.
    for (const r of Array.isArray(body.remove) ? body.remove : []) {
      if (!r || typeof r.date !== 'string' || !DATE_RE.test(r.date) || typeof r.ts !== 'number') continue;
      const current = state.days[r.date];
      if (current && current.ts > r.ts) continue;
      if (current) delete state.days[r.date];
      if ((state.removed[r.date] || 0) < r.ts) {
        state.removed[r.date] = r.ts;
        changed = true;
      }
      if (current) changed = true;
    }

    // 2. Ajouts et modifications : le plus récent gagne.
    for (const e of Array.isArray(body.upsert) ? body.upsert : []) {
      if (!validEntry(e)) continue;
      if ((state.removed[e.date] || 0) >= e.ts) continue;
      const current = state.days[e.date];
      if (current && current.ts >= e.ts) continue;
      state.days[e.date] = e;
      delete state.removed[e.date];
      changed = true;
    }

    if (changed) await env.DAILY_MOOD.put(STATE_KEY, JSON.stringify(state));
    return json(state, 200, cors);
  },
};
