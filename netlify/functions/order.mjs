import { randomUUID } from 'node:crypto';
import { products } from '../../src/productCatalog.js';

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(body),
});

const cleanText = (value, maxLength) =>
  typeof value === 'string' ? value.trim().slice(0, maxLength) : '';

const escapeHtml = (value) => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

const validEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export async function handler(event) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed.' });

  const contentType = event.headers?.['content-type'] || event.headers?.['Content-Type'] || '';
  if (!contentType.toLowerCase().includes('application/json')) return json(415, { error: 'Please submit the order form again.' });
  if ((event.body || '').length > 12_000) return json(413, { error: 'Your order details are too long.' });

  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { error: 'Please check the order form and try again.' });
  }

  if (cleanText(payload.company, 200)) return json(200, { ok: true, orderId: 'LV-RECEIVED' });

  const product = products.find((item) => item.sku === cleanText(payload.productSku, 40));
  const quantity = Number(payload.quantity);
  const name = cleanText(payload.name, 120);
  const email = cleanText(payload.email, 254).toLowerCase();
  const phone = cleanText(payload.phone, 40);
  const address = cleanText(payload.address, 1_000);

  if (!product) return json(400, { error: 'Please select a valid product.' });
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) return json(400, { error: 'Quantity must be between 1 and 50.' });
  if (!name || !validEmail(email) || !phone || !address) return json(400, { error: 'Please provide your name, a valid email, phone number, and shipping address.' });

  const token = process.env.MAILTRAP_API_TOKEN;
  const fromEmail = process.env.MAILTRAP_FROM_EMAIL;
  const adminEmail = process.env.CONTACT_TO_EMAIL;
  if (!token || !fromEmail || !adminEmail || !validEmail(fromEmail) || !validEmail(adminEmail)) {
    console.error('Order email settings are incomplete.');
    return json(503, { error: 'Online ordering is temporarily unavailable. Please contact us directly.' });
  }

  const orderId = `LV-${randomUUID().split('-')[0].toUpperCase()}`;
  const lineTotal = product.price * quantity;
  const safe = {
    orderId: escapeHtml(orderId), name: escapeHtml(name), email: escapeHtml(email), phone: escapeHtml(phone),
    address: escapeHtml(address), sku: escapeHtml(product.sku), title: escapeHtml(product.name),
    size: escapeHtml(product.size), range: escapeHtml(product.range), resolution: escapeHtml(product.resolution),
    accuracy: escapeHtml(product.accuracy), quantity: String(quantity), unitPrice: `$${product.price.toFixed(2)}`,
    lineTotal: `$${lineTotal.toFixed(2)}`,
  };

  const text = [
    `Order ${safe.orderId}`,
    `Customer: ${safe.name}`,
    `Email: ${safe.email}`,
    `Phone: ${safe.phone}`,
    `Shipping address: ${safe.address}`,
    '',
    `Product: ${safe.title}`,
    `Part number: ${safe.sku}`,
    `Range: ${safe.range}`,
    `Resolution: ${safe.resolution}`,
    `Accuracy: ${safe.accuracy}`,
    `Quantity: ${safe.quantity}`,
    `Unit price: ${safe.unitPrice} USD`,
    `Order total: ${safe.lineTotal} USD`,
    '',
    'This is an order request. Availability, shipping and payment will be confirmed by the Luxe Vertex team.',
  ].join('\n');

  const html = `<!doctype html><html><body style="margin:0;background:#f7f4ed;font-family:Arial,sans-serif;color:#24201a"><div style="max-width:620px;margin:32px auto;padding:32px;background:#fffdf8;border:1px solid #dcd6c9"><p style="font-size:11px;letter-spacing:2px;color:#8b7441">LUXE VERTEX / ORDER</p><h1 style="font-family:Georgia,serif;font-weight:400">Order received</h1><p>Hello ${safe.name},</p><p>We’ve received your order request. Keep this reference for your records.</p><p style="padding:12px 16px;background:#f0ece3"><strong>Order reference</strong> ${safe.orderId}</p><h2 style="font-family:Georgia,serif;font-weight:400">${safe.title}</h2><table style="width:100%;border-collapse:collapse"><tbody>${[
    ['Part number', safe.sku], ['Measuring range', safe.range], ['Resolution', safe.resolution], ['Accuracy', safe.accuracy],
    ['Quantity', safe.quantity], ['Unit price', `${safe.unitPrice} USD`], ['Order total', `${safe.lineTotal} USD`],
  ].map(([label, value]) => `<tr><td style="padding:9px 4px;border-bottom:1px solid #e7e1d5;color:#716b60">${label}</td><td style="padding:9px 4px;border-bottom:1px solid #e7e1d5;text-align:right">${value}</td></tr>`).join('')}</tbody></table><h3 style="font-size:14px;margin-top:26px">Shipping details</h3><p>${safe.name}<br/>${safe.email}<br/>${safe.phone}<br/>${safe.address}</p><p style="font-size:12px;line-height:1.7;color:#716b60">This is an order request. No payment has been collected. Our team will follow up to confirm availability, shipping and payment.</p><p style="font-size:11px;color:#8b7441">LUXE VERTEX</p></div></body></html>`;

  try {
    const response = await fetch('https://send.api.mailtrap.io/api/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        from: { email: fromEmail, name: 'Luxe Vertex Orders' },
        to: [{ email, name }],
        bcc: [{ email: adminEmail }],
        reply_to: { email: fromEmail, name: 'Luxe Vertex' },
        subject: `Order received ${orderId} — ${product.sku}`,
        text,
        html,
        category: 'Luxe Vertex Order',
      }),
    });

    if (!response.ok) {
      const details = await response.text();
      console.error(`Mailtrap order email failed with status ${response.status}: ${details.slice(0, 1000)}`);
      return json(502, { error: 'We couldn’t send your order confirmation. Please try again shortly.' });
    }

    return json(200, { ok: true, orderId });
  } catch (error) {
    console.error('Mailtrap order email request failed:', error);
    return json(502, { error: 'We couldn’t send your order confirmation. Please try again shortly.' });
  }
}

export default { handler };
