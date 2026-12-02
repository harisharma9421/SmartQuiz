import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

let cachedTransporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!env.EMAIL_USER || !env.EMAIL_PASS) {
    return null;
  }
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.EMAIL_USER,
        pass: env.EMAIL_PASS,
      },
    });
  }
  return cachedTransporter;
}

/**
 * Sends an email via SMTP when EMAIL_USER & EMAIL_PASS are configured.
 * In test/unconfigured environments, logs the dispatch and resolves cleanly.
 */
export async function sendMail(options: SendMailOptions): Promise<boolean> {
  const transporter = getTransporter();
  if (!transporter || env.NODE_ENV === 'test') {
    logger.info({ to: options.to, subject: options.subject }, 'SMTP mail skipped (unconfigured or test mode)');
    return false;
  }

  await transporter.sendMail({
    from: `"QuizPulse" <${env.EMAIL_USER}>`,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
  });

  logger.info({ to: options.to, subject: options.subject }, 'SMTP mail sent');
  return true;
}

export async function sendPasswordResetEmail(to: string, resetToken: string): Promise<boolean> {
  const baseUrl = env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:5173';
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;

  return sendMail({
    to,
    subject: 'QuizPulse — Reset Your Password',
    text: `You requested a password reset for your QuizPulse account.\n\nReset your password here: ${resetUrl}\n\nThis link expires in 30 minutes. If you did not request this, you can safely ignore this email.`,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0f172a;">
        <h2 style="margin: 0 0 12px; color: #4648d4;">Reset Your QuizPulse Password</h2>
        <p style="margin: 0 0 16px; line-height: 1.5;">You requested a password reset for your QuizPulse account. Click the button below to choose a new password:</p>
        <a href="${resetUrl}" style="display: inline-block; background: #4648d4; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">Reset Password</a>
        <p style="margin: 20px 0 0; font-size: 13px; color: #64748b;">Or copy this link: ${resetUrl}</p>
        <p style="margin: 12px 0 0; font-size: 12px; color: #94a3b8;">This link expires in 30 minutes. If you did not request this, you can safely ignore this email.</p>
      </div>
    `,
  });
}
