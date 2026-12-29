import nodemailer from 'nodemailer';
import { env } from './env.js';

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  tls: { rejectUnauthorized: env.NODE_ENV === 'production' },
});

export async function sendMail(params: { to: string; subject: string; text: string; html?: string }) {
  try {
    await transporter.sendMail({
      from: env.SMTP_FROM,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html ?? `<p>${params.text.replace(/\n/g, '<br/>')}</p>`,
    });
    return { sent: true };
  } catch (err) {
    console.warn('[mailer] Delivery failed (non-fatal in local dev if mail catcher is stopped):', (err as Error).message);
    return { sent: false, error: (err as Error).message };
  }
}
