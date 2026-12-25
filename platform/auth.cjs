'use strict';
const { randomBytes, createHash } = require('node:crypto');
const { check } = require('./rules.cjs');
const token = () => randomBytes(32).toString('base64url');
const digest = (value) => createHash('sha256').update(value).digest('base64url');
const cookie = (req, key) =>
  req.headers.cookie
    ?.split(/;\s*/)
    .find((s) => s.startsWith(key + '='))
    ?.slice(key.length + 1) || '';

// Only the signed-in browser gets the full domain. Never persist a raw email.
function emailHint(email) {
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email)) return '';
  const [name, domain] = email.split('@');
  return Array.from(name)[0] + '***@' + domain;
}

const identities = {
  github: {
    authorize: 'https://github.com/login/oauth/authorize',
    exchange: 'https://github.com/login/oauth/access_token',
    // Public profile only. No repository or private email scope.
    user: 'https://api.github.com/user',
    profile: (p) => ({
      id: p.id,
      nick: p.name || p.login,
      avatar: p.avatar_url,
      hint: emailHint(p.email),
    }),
  },
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    exchange: 'https://oauth2.googleapis.com/token',
    scope: 'openid email profile',
    user: 'https://openidconnect.googleapis.com/v1/userinfo',
    profile: (p) => ({
      id: p.sub,
      nick: p.name,
      avatar: p.picture,
      hint: p.email_verified === true ? emailHint(p.email) : '',
    }),
  },
};
function auth(store, origin, env, local) {
  const services = {};
  for (const [key, service] of Object.entries(identities)) {
    const client_id = env[key.toUpperCase() + '_CLIENT_ID'],
      client_secret = env[key.toUpperCase() + '_CLIENT_SECRET'];
    if (client_id && client_secret)
      services[key] = {
        ...service,
        client_id,
        client_secret,
        redirect_uri: origin + '/auth/' + key + '/callback',
      };
  }
  function setCookie(res, name, value, age) {
    res.appendHeader(
      'Set-Cookie',
      name +
        '=' +
        value +
        '; Max-Age=' +
        age +
        '; HttpOnly; SameSite=Lax; Path=/' +
        (origin.startsWith('https:') ? '; Secure' : ''),
    );
  }
  function session(req) {
    return store.get(
      'SELECT player FROM sessions WHERE hash=? AND expires>?',
      digest(cookie(req, 'session')),
      Date.now(),
    )?.player;
  }
  function signOut(req, res) {
    store.run('DELETE FROM sessions WHERE hash=?', digest(cookie(req, 'session')));
    setCookie(res, 'session', '', 0);
  }
  function accountHint(req) {
    return (
      store.get(
        'SELECT hint FROM session_hints JOIN sessions USING(hash) WHERE hash=? AND expires>?',
        digest(cookie(req, 'session')),
        Date.now(),
      )?.hint || ''
    );
  }
  function signIn(req, res, id, hint = '') {
    const sid = token();
    store.run(
      'DELETE FROM sessions WHERE hash=? OR expires<=?',
      digest(cookie(req, 'session')),
      Date.now(),
    );
    store.run('INSERT INTO sessions VALUES(?,?,?)', digest(sid), id, Date.now() + 30 * 86400000);
    if (hint) store.run('INSERT INTO session_hints(hash,hint) VALUES(?,?)', digest(sid), hint);
    setCookie(res, 'session', sid, 30 * 86400);
  }
  function localLogin(req, res) {
    check(local, '仅单机模式支持本机用户', 403);
    signIn(req, res, store.login('local', '本机玩家'));
  }
  async function redirect(req, res, key, url, isCallback) {
    check(Object.hasOwn(services, key), '此登录方式尚未配置', 503);
    const svc = services[key];
    const { client_id, client_secret, redirect_uri, scope } = svc;
    if (!isCallback) {
      const state = token(),
        verifier = token();
      store.run('DELETE FROM oauth WHERE expires<=?', Date.now());
      store.run('INSERT INTO oauth VALUES(?,?,?,?)', digest(state), key, verifier, Date.now() + 600000);
      setCookie(res, 'login', state, 600);
      const params = new URLSearchParams({
        client_id,
        redirect_uri,
        response_type: 'code',
        ...(scope ? { scope } : {}),
        state,
        code_challenge_method: 'S256',
        code_challenge: digest(verifier),
      });
      res.writeHead(302, { Location: svc.authorize + '?' + params });
      return res.end();
    }
    const state = url.searchParams.get('state'),
      code = url.searchParams.get('code');
    check(state && state === cookie(req, 'login'), '登录已失效，请重新登录');
    const row = store.get(
      'DELETE FROM oauth WHERE hash=? AND provider=? AND expires>? RETURNING verifier',
      digest(state),
      key,
      Date.now(),
    );
    check(row && code, '登录已取消或过期');
    setCookie(res, 'login', '', 0);
    const headers = { Accept: 'application/json', 'User-Agent': 'SkyRace' };
    const response = await fetch(svc.exchange, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(12000),
      body: new URLSearchParams({
        code,
        client_id,
        client_secret,
        redirect_uri,
        grant_type: 'authorization_code',
        code_verifier: row.verifier,
      }),
    });
    const result = await response.json();
    check(response.ok && result.access_token, '授权失败，请核对回调地址与应用配置', 502);
    const user = await fetch(svc.user, {
      headers: { ...headers, Authorization: 'Bearer ' + result.access_token },
      signal: AbortSignal.timeout(12000),
    });
    check(user.ok, '无法读取用户资料', 502);
    const p = svc.profile(await user.json());
    check(p.id, '无法确认用户身份', 502);
    const nick = String(p.nick || '')
      .trim()
      .slice(0, 64);
    const displayName = !nick || nick.includes('@') ? null : nick;
    const id = store.login(key + ':' + p.id, displayName, p.avatar || '');
    // Do not repurpose private hints from earlier sessions. Refresh only on a new OAuth login.
    if (p.hint) {
      const [local, domain] = p.hint.split('@');
      const suffix = domain.match(/\.[a-z]{2,12}$/i)?.[0] || '';
      const masked = local + '@' + Array.from(domain)[0] + '***' + suffix;
      store.run('INSERT OR REPLACE INTO public_contacts(player,masked) VALUES(?,?)', id, masked);
    } else {
      store.run('DELETE FROM public_contacts WHERE player=?', id);
    }
    signIn(req, res, id, p.hint);
    res.writeHead(302, { Location: '/create' });
    res.end();
  }
  return {
    session,
    accountHint,
    localLogin,
    signOut,
    redirect,
    providers: Object.keys(services),
    local,
  };
}
module.exports = { auth };
