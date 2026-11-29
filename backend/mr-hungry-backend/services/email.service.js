const nodemailer = require('nodemailer');

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

function createEmailService() {
  const from = process.env.EMAIL_FROM;
  const fromName = process.env.EMAIL_FROM_NAME || 'Mr. Hungry';

  let transporter = null;
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 2525,
      secure: false,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    });
  }

  async function sendViaSmtp(message) {
    await transporter.sendMail({
      from: `"${fromName}" <${from}>`,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html
    });
  }

  // HTTPS fallback (works even where SMTP ports are blocked)
  async function sendViaApi(message) {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'api-key': process.env.BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: fromName, email: from },
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text
      })
    });

    if (!response.ok) {
      throw new Error(`Brevo API ${response.status}: ${await response.text()}`);
    }
  }

  async function send(message) {
    const errors = [];

    if (transporter) {
      try {
        await sendViaSmtp(message);
        console.log('Email sent via SMTP (Nodemailer).');
        return;
      } catch (error) {
        errors.push(`SMTP: ${error.message}`);
      }
    }

    if (process.env.BREVO_API_KEY) {
      try {
        await sendViaApi(message);
        console.log('Email sent via Brevo API.');
        return;
      } catch (error) {
        errors.push(`API: ${error.message}`);
      }
    }

    throw new Error(errors.length ? errors.join(' | ') : 'No email provider is configured.');
  }

  async function sendPasswordReset(to, name, link) {
    const safeName = escapeHtml(name || 'there');

    await send({
      to,
      subject: 'Reset your Mr. Hungry password',
      text:
        `Hi ${name || 'there'},\n\nWe received a request to reset your password. ` +
        `Open this link within 30 minutes to choose a new one:\n${link}\n\n` +
        `If you did not ask for this, you can ignore this email.`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #fed7aa;border-radius:12px">
          <h2 style="color:#ea580c;margin-top:0">Mr. Hungry</h2>
          <p>Hi ${safeName},</p>
          <p>We received a request to reset your password. Click the button below to choose a new one. This link expires in 30 minutes.</p>
          <p><a href="${link}" style="display:inline-block;background:#ea580c;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Reset my password</a></p>
          <p style="font-size:13px;color:#6b7280">If the button does not work, copy this link into your browser:<br>${link}</p>
          <p style="font-size:13px;color:#6b7280">If you did not ask for this, you can ignore this email.</p>
        </div>`
    });
  }

  return { sendPasswordReset };
}

module.exports = createEmailService;