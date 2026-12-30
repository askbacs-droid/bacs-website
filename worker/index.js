// Handles the contact form on bacs.mv. Everything else is served as a normal file.
const TO = 'ask.bacs@gmail.com';
const FROM = { email: 'website@notify.bacs.mv', name: 'BACS Website' };
const SERVICES = ['Brand Identity', 'Advertising Campaigns', 'Print & Packaging Design', 'Social Media & Content', 'Photo & Video Production', 'Animation & Digital Storytelling', 'Request portfolio'];

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
const line = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();

async function contact(request, env) {
  if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ ok: false, error: 'origin' }, 403);
  if (Number(request.headers.get('Content-Length') || 0) > 20000) return json({ ok: false, error: 'too_long' }, 413);

  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const { success } = await env.CONTACT_LIMIT.limit({ key: ip });
  if (!success) return json({ ok: false, error: 'rate' }, 429);

  let d;
  try { d = await request.json(); } catch { return json({ ok: false, error: 'invalid' }, 400); }
  if (!d || typeof d !== 'object') return json({ ok: false, error: 'invalid' }, 400);

  // Hidden field that people never see. Only bots fill it in.
  if (line(d.website)) return json({ ok: true });

  const name = line(d.name), email = line(d.email), msg = String(d.msg ?? '').trim();
  const service = SERVICES.includes(d.service) ? d.service : 'Not specified';
  if (!name || name.length > 100 || email.length > 200 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email) || !msg || msg.length > 5000) {
    return json({ ok: false, error: 'invalid' }, 400);
  }

  try {
    await env.EMAIL.send({
      to: TO,
      from: FROM,
      replyTo: email,
      subject: `New enquiry: ${service} - ${name}`,
      text: `Name: ${name}\nEmail: ${email}\nService: ${service}\n\n${msg}\n\n--\nSent from the contact form on bacs.mv. Press Reply to answer ${name} directly.`,
    });
    return json({ ok: true });
  } catch (e) {
    console.error('contact email failed', e?.code, e?.message);
    return json({ ok: false, error: 'send' }, 502);
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/api/contact') return contact(request, env);
    return env.ASSETS.fetch(request);
  },
};
