import nodemailer from 'nodemailer';

/**
 * Checks whether Brevo Transactional Email API is configured.
 */
export function isBrevoApiConfigured() {
  return Boolean(process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL);
}

/**
 * Checks whether real SMTP email delivery is configured (e.g., Brevo SMTP or Gmail SMTP).
 */
export function isEmailSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

/**
 * Returns the active email provider: 'brevo', 'smtp', or null.
 */
export function getConfiguredEmailProvider() {
  if (isBrevoApiConfigured()) return 'brevo';
  if (isEmailSmtpConfigured()) return 'smtp';
  return null;
}

function buildEmailContent({ code, purpose }) {
  const isReset = purpose === 'reset';
  const subject = isReset
    ? 'LifeLink — Password Reset Code'
    : 'LifeLink — Email Verification OTP';

  const text = isReset
    ? `Your LifeLink password reset code is: ${code}\nIt expires in 15 minutes. If you did not request this, ignore this email.`
    : `Your LifeLink email verification OTP is: ${code}\nIt expires in 10 minutes. Do not share this code with anyone.`;

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="color:#dc2626;margin:0 0 12px;">LifeLink Verification</h2>
      <p style="color:#334155;font-size:14px;">${
        isReset
          ? 'Use the code below to reset your LifeLink password:'
          : 'Use the OTP below to verify your responder email address:'
      }</p>
      <div style="font-size:32px;font-weight:bold;letter-spacing:6px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:12px 16px;text-align:center;color:#0f172a;margin:16px 0;">
        ${code}
      </div>
      <p style="color:#64748b;font-size:12px;margin:0;">
        Expires in ${isReset ? '15' : '10'} minutes. Do not share this code.
      </p>
    </div>
  `;

  return { subject, text, html };
}

function createSmtpTransporter() {
  const port = Number(process.env.SMTP_PORT) || 587;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

/**
 * Sends a 6-digit OTP (or password reset code) via Brevo HTTP API (recommended)
 * or SMTP (Brevo SMTP / Gmail SMTP). Never fakes real email delivery.
 */
export async function sendEmailOtp({ to, code, purpose = 'verification' }) {
  const provider = getConfiguredEmailProvider();

  if (!provider) {
    console.log(`[OTP EMAIL - NOT CONFIGURED] To: ${to} | Purpose: ${purpose} | Code: ${code}`);
    return {
      deliveredVia: 'dev_console',
      configured: false,
    };
  }

  const { subject, text, html } = buildEmailContent({ code, purpose });

  if (provider === 'brevo') {
    const senderEmail = process.env.BREVO_SENDER_EMAIL.trim();
    const senderName = (process.env.BREVO_SENDER_NAME || 'LifeLink Verification').trim();

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY.trim(),
        'Content-Type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: to }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Brevo email failed (${res.status}): ${errText.slice(0, 220)}`);
    }

    return {
      deliveredVia: 'brevo',
      configured: true,
    };
  }

  const transporter = createSmtpTransporter();
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  await transporter.sendMail({ from, to, subject, text, html });

  return {
    deliveredVia: 'smtp',
    configured: true,
  };
}
