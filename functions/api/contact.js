const CONTACT_TO = 'saad@goshahousing.com';
const CONTACT_FROM = 'Gosha Contact <contact@goshahousing.com>';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function clip(value, max) {
  return String(value ?? '').trim().slice(0, max);
}

function successRedirect(request) {
  const url = new URL('/contact', request.url);
  url.searchParams.set('sent', '1');
  return Response.redirect(url.toString(), 303);
}

export async function onRequestPost({ request, env }) {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.includes('application/x-www-form-urlencoded') && !contentType.includes('multipart/form-data')) {
    return new Response('Unsupported content-type', { status: 415 });
  }

  const form = await request.formData();

  // Honeypot: bots fill hidden fields. Silently treat as success so they don't retry.
  if (clip(form.get('company'), 1)) {
    return successRedirect(request);
  }

  const name = clip(form.get('name'), 200);
  const email = clip(form.get('email'), 200);
  const phone = clip(form.get('phone'), 100);
  const message = clip(form.get('message'), 5000);

  if (!name || !email || !message) {
    return new Response('Missing required fields', { status: 400 });
  }
  if (!EMAIL_RE.test(email)) {
    return new Response('Invalid email', { status: 400 });
  }

  if (!env.RESEND_API_KEY) {
    return new Response('Server is not configured for email delivery', { status: 500 });
  }

  const textBody = [
    `From: ${name} <${email}>`,
    `Phone: ${phone || '(not provided)'}`,
    '',
    message,
  ].join('\n');

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: CONTACT_FROM,
      to: [CONTACT_TO],
      reply_to: email,
      subject: `Contact form: ${name}`,
      text: textBody,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    console.error('Resend send failed', response.status, detail);
    return new Response('Send failed', { status: 502 });
  }

  return successRedirect(request);
}
