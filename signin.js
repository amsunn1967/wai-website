// One sign-in for everyone, on this website, with the person's WAI account in Wix. Used by the home page and /team/. The window event "wai-login" fires when someone signs in or out.
// waiLogin() gives {token, memberId, name, email}, or null when nobody is signed in. Wix checks the email and password, WAI never sees them.
{
const ID = 'e55fdbb3-f7a9-4b75-8516-122397bbe1a5'; // "WAI website sign-in" in Wix, Headless Settings. A public number, not a key
const IDLE = 12 * 3600e3; // a team account opens clients' details, so it signs out by itself when nobody used it for 12 hours. Clients stay signed in
const KEY = 'wai-login', SITE = 'https://www.wixapis.com';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const save = x => { try { x ? localStorage.setItem(KEY, JSON.stringify(x)) : localStorage.removeItem(KEY); } catch {} memory = x; };
let memory = read(), busy;
const call = async (method, path, body, token) => {
  const r = await fetch(SITE + path, { method, headers: { 'content-type': 'application/json', ...(token && { authorization: token }) }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.message || 'Wix ' + r.status), { status: r.status, code: j.details?.applicationError?.code });
  return j;
};
const visitor = async () => (await call('POST', '/oauth2/token', { clientId: ID, grantType: 'anonymous' })).access_token;
const random = n => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');

window.waiCall = async (method, path, body) => { const me = await waiLogin(); if (!me) throw Object.assign(new Error('signed out'), { status: 401 }); return call(method, path, body, me.token); };

const idle = () => memory?.team && Date.now() - memory.used > IDLE;
// Called once the server has said that this person is in the team
window.waiTeam = () => { if (memory && !memory.team) save({ ...memory, team: true, used: Date.now() }); };
// A page left open must not keep showing clients either
setInterval(() => { if (!idle()) return; memory = read(); if (idle()) waiSignOut(); }, 6e4);

window.waiLogin = () => busy ||= (async () => {
  await null; // so that busy is set before it is cleared below
  try {
    memory = read() || null; // another tab may have signed in or out
    if (!memory) return null;
    if (idle()) { save(null); return null; }
    if (memory.team && Date.now() - memory.used > 6e4) save({ ...memory, used: Date.now() });
    if (memory.until < Date.now() + 6e4) {
      try {
        const t = await call('POST', '/oauth2/token', { clientId: ID, grantType: 'refresh_token', refreshToken: memory.refresh });
        save({ ...memory, token: t.access_token, refresh: t.refresh_token || memory.refresh, until: Date.now() + t.expires_in * 1000 });
      } catch (e) { if (e.status >= 400 && e.status < 500) { save(null); return null; } throw e; } // no internet: stay signed in
    }
    const { token, memberId, name, email } = memory;
    return { token, memberId, name, email };
  } finally { busy = null; }
})();

// Someone who already booked without an account gets a code by email first: Wix then says REQUIRE_EMAIL_VERIFICATION, and waiCode() finishes it
let waiting; // {state, email} while Wix waits for that code
const enter = (r, v, email) => {
  if (r.state === 'SUCCESS') { waiting = null; return finish(r.sessionToken, v, email); }
  if (r.stateToken) waiting = { state: r.stateToken, email };
  throw Object.assign(new Error(r.state), { code: r.state });
};
window.waiSignIn = async (email, password) => { const v = await visitor(); return enter(await call('POST', '/_api/iam/authentication/v2/login', { loginId: { email }, password }, v), v, email); };
window.waiSignUp = async ({ first, last, email, password, robot }) => { const v = await visitor();
  return enter(await call('POST', '/_api/iam/authentication/v2/register', { loginId: { email }, password, profile: { firstName: first, lastName: last }, captchaTokens: [{ Recaptcha: robot }] }, v), v, email); };
window.waiCode = async code => { const v = await visitor(), { state, email } = waiting; return enter(await call('POST', '/_api/iam/verification/v1/auth/verify', { code, stateToken: state }, v), v, email); };

const finish = async (sessionToken, v, email) => {
  // swap the short sign-in for a lasting one: Wix answers through a hidden frame
  const secret = random(32), state = random(16), hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
  const go = await call('POST', '/_api/redirects-api/v1/redirect-session', { auth: { authRequest: { clientId: ID, codeChallenge: btoa(String.fromCharCode(...hash)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''), codeChallengeMethod: 'S256', responseMode: 'web_message', responseType: 'code', scope: 'offline_access', state, sessionToken } } }, v);
  const url = go.redirectSession.fullUrl, frame = document.createElement('iframe');
  const code = await new Promise((ok, no) => {
    const end = f => { removeEventListener('message', hear); clearTimeout(late); frame.remove(); f(); };
    const hear = e => { if (e.source !== frame.contentWindow || e.data?.state !== state) return; end(() => e.data.code ? ok(e.data.code) : no(new Error('refused'))); };
    const late = setTimeout(() => end(() => no(new Error('slow'))), 20000);
    addEventListener('message', hear); frame.hidden = true; frame.src = url; document.body.append(frame);
  });
  const t = await call('POST', '/oauth2/token', { clientId: ID, grantType: 'authorization_code', code, codeVerifier: secret });
  const { member } = await call('GET', '/members/v1/members/my?fieldsets=FULL', null, t.access_token);
  save({ token: t.access_token, refresh: t.refresh_token, until: Date.now() + t.expires_in * 1000, memberId: member.id, email: member.loginEmail || email, name: [member.contact?.firstName, member.contact?.lastName].filter(Boolean).join(' ') || member.profile?.nickname || '' });
  dispatchEvent(new Event('wai-login'));
  return waiLogin();
};
window.waiSignOut = () => { save(null); dispatchEvent(new Event('wai-login')); };
window.waiNewPassword = async email => call('POST', '/_api/iam/recovery/v1/send-email', { email, redirect: { url: 'https://wai-fitness.com/', clientId: ID } }, await visitor());
}
