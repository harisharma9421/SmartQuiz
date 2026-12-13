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
      <div style="background-color: #f8fafc; padding: 32px 16px; font-family: 'Roboto', system-ui, -apple-system, sans-serif;">
        <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(15, 23, 42, 0.06);">
          <div style="background: #4648d4; padding: 24px 28px; text-align: left;">
            <span style="display: inline-block; font-size: 20px; font-weight: 700; color: #ffffff; letter-spacing: -0.02em;">QuizPulse</span>
          </div>
          <div style="padding: 28px; color: #0f172a;">
            <h2 style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #0f172a;">Reset your password</h2>
            <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
              We received a request to reset the password for your QuizPulse account. Click the button below to choose a new password:
            </p>
            <div style="margin: 24px 0;">
              <a href="${resetUrl}" style="display: inline-block; background: #4648d4; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 10px; font-size: 14px; font-weight: 600;">Reset Password</a>
            </div>
            <p style="margin: 20px 0 8px; font-size: 12px; color: #64748b;">Or copy and paste this link into your browser:</p>
            <p style="margin: 0 0 20px; font-size: 12px; color: #4648d4; word-break: break-all;">${resetUrl}</p>
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
            <p style="margin: 0; font-size: 12px; color: #94a3b8;">
              This link expires in 30 minutes. If you did not request a password reset, you can safely ignore this email.
            </p>
          </div>
        </div>
      </div>
    `,
  });
}

export async function sendEmailVerificationOtp(to: string, otp: string): Promise<boolean> {
  return sendMail({
    to,
    subject: 'QuizPulse — Your Email Verification Code',
    text: `Your QuizPulse email verification code is: ${otp}\n\nThis code expires in 10 minutes.`,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #0f172a;">
        <h2 style="margin: 0 0 12px; color: #4648d4;">Verify Your QuizPulse Email</h2>
        <p style="margin: 0 0 16px; line-height: 1.5;">Use the 6-digit verification code below to confirm your email address:</p>
        <div style="display: inline-block; font-size: 28px; font-weight: 700; letter-spacing: 6px; padding: 12px 24px; background: #f1f5f9; border-radius: 10px; color: #1e1b4b;">${otp}</div>
        <p style="margin: 16px 0 0; font-size: 12px; color: #94a3b8;">This code expires in 10 minutes. If you did not request this, you can safely ignore this email.</p>
      </div>
    `,
  });
}
