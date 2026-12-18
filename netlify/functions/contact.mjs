const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(body),
});

const cleanText = (value, maxLength) =>
  typeof value === 'string' ? value.trim().slice(0, maxLength) : '';

export async function handler(event) {
  if (event.httpMethod !== 'POST') {
    return json(405, { error: 'Method not allowed.' });
  }

  const contentType = event.headers?.['content-type'] || event.headers?.['Content-Type'] || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return json(415, { error: 'Please submit the form again.' });
  }

  if ((event.body || '').length > 12_000) {
    return json(413, { error: 'Your message is too long. Please shorten it and try again.' });
  }

  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Please check the form and try again.' });
  }

  // Quietly accept honeypot submissions without sending an email.
  if (cleanText(payload.company, 200)) {
    return json(200, { ok: true });
  }

  const name = cleanText(payload.name, 120);
  const email = cleanText(payload.email, 254);
  const message = cleanText(payload.message, 5_000);
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  if (!name || !validEmail || !message) {
    return json(400, { error: 'Please enter your name, a valid email address, and a message.' });
  }

  const token = process.env.MAILTRAP_API_TOKEN;
  const templateUuid = process.env.MAILTRAP_TEMPLATE_UUID;
  const fromEmail = process.env.MAILTRAP_FROM_EMAIL;

  if (!token || !templateUuid || !fromEmail) {
    console.error('Contact form email settings are incomplete.');
    return json(503, { error: 'The contact form is temporarily unavailable. Please try again later.' });
  }

  try {
    const mailtrapResponse = await fetch('https://send.api.mailtrap.io/api/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        from: { email: fromEmail, name: 'Luxe Vertex Website' },
        to: [{ email: process.env.CONTACT_TO_EMAIL || 'uzairamaqbool@gmail.com' }],
        reply_to: { email, name },
        template_uuid: templateUuid,
        template_variables: { name, email, message },
      }),
    });

    if (!mailtrapResponse.ok) {
      const details = await mailtrapResponse.text();
      console.error(`Mailtrap send failed with status ${mailtrapResponse.status}: ${details.slice(0, 1000)}`);
      return json(502, { error: 'We couldn’t send your enquiry just now. Please try again shortly.' });
    }

    return json(200, { ok: true });
  } catch (error) {
    console.error('Mailtrap request failed:', error);
    return json(502, { error: 'We couldn’t send your enquiry just now. Please try again shortly.' });
  }
}

export default { handler };
