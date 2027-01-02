// TEMPORARY: the whole website is offline at Anamore's request (1 January 2027).
// Every address (pages, /team/, /app, pictures, booking) answers with this page instead.
// To bring the website back: delete this file, which is what the "Bring the website back" pull request does.
const PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WAI: back soon</title>
<style>
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-content:center;justify-items:center;text-align:center;padding:24px;box-sizing:border-box;background:#F8F9FA;color:#1A1A1A;font:20px/1.5 Montserrat,system-ui,-apple-system,"Segoe UI",sans-serif}
img{width:min(240px,70vw);height:auto;margin-bottom:32px}
h1{font-size:40px;line-height:1.15;margin:0 0 12px}
p{margin:0 0 28px;max-width:30ch}
a{display:inline-flex;align-items:center;min-height:52px;padding:0 28px;border-radius:10px;background:#F19A5C;color:#1A1A1A;font-weight:600;text-decoration:none}
a:focus-visible{outline:3px solid #048793;outline-offset:3px}
small{margin-top:16px;font-size:18px}
</style>
</head>
<body>
<img src="data:image/png;base64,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" alt="WAI Wellness Athletics Integrated">
<h1>Back soon</h1>
<p>Our website is taking a short break. For classes and questions, message us on WhatsApp.</p>
<a href="https://wa.me/23059347110">Message us on WhatsApp</a>
<small>+230 5934 7110</small>
</body>
</html>`;

// Testers: https://wai-fitness.com/check/<code> lets that phone or computer past this page for 14 days.
// The code is CHECK_CODE in Netlify (Project configuration > Environment variables), never in this public repository.
// To shut testers out: delete or change CHECK_CODE there, then publish again (a new value needs a new deploy).
const COOKIE = '__Host-wai-check';

// The "Back to website" card in WhatsApp: WhatsApp has to read this page and picture. The page only leads on to the front page, which stays offline.
const CARD = /^\/back\/?$|^\/images\/back-to-website\.jpg$/;

// Testers also see the unfinished parts of the front page (data-draft in index.html). This note to the page lasts a day,
// so once this file is gone everyone sees the same website.
const withDrafts = async context => {
  const page = await context.next(), res = new Response(page.body, page);
  res.headers.append('Set-Cookie', 'wai-drafts=1; Path=/; Max-Age=86400; Secure; SameSite=Lax');
  return res;
};

export default (req, context) => {
  if (CARD.test(new URL(req.url).pathname)) return;
  const code = Netlify.env.get('CHECK_CODE');
  if (code) {
    if (new URL(req.url).pathname === '/check/' + code) return new Response(null, {
      status: 302,
      headers: { Location: '/', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Set-Cookie': `${COOKIE}=${code}; Path=/; Max-Age=1209600; Secure; HttpOnly; SameSite=Lax` },
    });
    if ((req.headers.get('cookie') || '').split(/;\s*/).includes(`${COOKIE}=${code}`)) return new URL(req.url).pathname === '/' ? withDrafts(context) : undefined; // on to the real website
  }
  // 503 tells Google that the break is temporary, so the website keeps its place in search
  return new Response(PAGE, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '86400' },
  });
};

export const config = { path: '/*' };
