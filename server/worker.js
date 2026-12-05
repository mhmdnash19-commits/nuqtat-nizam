const origin = 'https://mhmdnash19-commits.github.io';
const enc = new TextEncoder();

const b64 = bytes =>
  btoa(String.fromCharCode(...bytes))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

const part = obj =>
  b64(enc.encode(JSON.stringify(obj)));

export default {
  async fetch(req, env) {
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Cache-Control': 'no-store',
      'Vary': 'Origin'
    };

    const reply = (data, status = 200) =>
      Response.json(data, { status, headers });

    const configured = !!(
      env.LIVEKIT_API_KEY &&
      env.LIVEKIT_API_SECRET &&
      env.LIVEKIT_URL &&
      env.FIREBASE_API_KEY &&
      env.ADMIN_UID
    );

    if (req.method === 'OPTIONS')
      return new Response(null, { status: 204, headers });

    if (req.method === 'GET')
      return reply({
        service: 'Nuqtat Nizam V4.2',
        configured
      });

    if (req.method !== 'POST')
      return reply({ error: 'Method not allowed' }, 405);

    if (!configured)
      return reply({ error: 'Server not configured' }, 503);

    const auth = req.headers.get('Authorization') || '';

    if (!auth.startsWith('Bearer '))
      return reply({ error: 'Unauthorized' }, 401);

    try {
      const idToken = auth.slice(7);

      const res = await fetch(
        'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' +
        encodeURIComponent(env.FIREBASE_API_KEY),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken })
        }
      );

      if (!res.ok)
        return reply({ error: 'Unauthorized' }, 401);

      const data = await res.json();
      const user = data.users?.[0];

      if (!user || user.disabled || user.localId !== env.ADMIN_UID)
        return reply({ error: 'Forbidden' }, 403);

      const now = Math.floor(Date.now() / 1000);

      const payload = {
        iss: env.LIVEKIT_API_KEY,
        sub: user.localId,
        nbf: now,
        exp: now + 300,
        video: {
          room: 'nuqtat-nizam-studio',
          roomJoin: true,
          canPublish: true,
          canSubscribe: true,
          canPublishData: true
        }
      };

      const unsigned =
        part({ alg: 'HS256', typ: 'JWT' }) +
        '.' + part(payload);

      const key = await crypto.subtle.importKey(
        'raw',
        enc.encode(env.LIVEKIT_API_SECRET),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );

      const sig = await crypto.subtle.sign(
        'HMAC', key, enc.encode(unsigned)
      );

      return reply({
        serverUrl: env.LIVEKIT_URL,
        participantToken:
          unsigned + '.' + b64(new Uint8Array(sig))
      });

    } catch {
      return reply({
        error: 'Authentication or token service failed'
      }, 502);
    }
  }
};
