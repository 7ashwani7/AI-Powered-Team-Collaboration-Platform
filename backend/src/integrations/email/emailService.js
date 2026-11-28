import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

const devOutbox = [];
const MAX_DEV_OUTBOX = 50;

let cachedTransporter = null;

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  if (env.SMTP_HOST) {
    cachedTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER
        ? {
            user: env.SMTP_USER,
            pass: env.SMTP_PASS,
          }
        : undefined,
    });
  } else {
    cachedTransporter = nodemailer.createTransport({
      jsonTransport: true,
    });
  }

  return cachedTransporter;
}

/**
 * Dispatches transactional email via SMTP when configured or captures safely in non-production outbox.
 */
export async function sendEmail({ to, subject, text, html, meta = {} }) {
  const transporter = getTransporter();
  const message = {
    from: env.EMAIL_FROM,
    to,
    subject,
    text,
    html,
  };

  try {
    const info = await transporter.sendMail(message);

    if (!env.SMTP_HOST && env.NODE_ENV !== 'production') {
      devOutbox.push({
        to,
        subject,
        text,
        meta,
        sentAt: new Date().toISOString(),
      });
      if (devOutbox.length > MAX_DEV_OUTBOX) {
        devOutbox.shift();
      }
      logger.info('Transactional email queued via dev jsonTransport', {
        to,
        subject,
      });
    }

    return info;
  } catch (error) {
    logger.error('Failed to send transactional email', {
      to,
      subject,
      error: error.message,
    });
    if (env.NODE_ENV === 'production') {
      throw error;
    }
    return null;
  }
}

export async function sendVerificationEmail({ to, name, token }) {
  const origin = env.CLIENT_ORIGINS[0] || 'http://localhost:5173';
  const verifyUrl = `${origin}/verify-email?token=${encodeURIComponent(token)}`;

  return sendEmail({
    to,
    subject: 'Verify your UnifiedOps email address',
    text: `Hello ${name},\n\nVerify your email by opening this link (valid for 24 hours):\n${verifyUrl}\n`,
    html: `<p>Hello ${name},</p><p>Verify your email by opening this link (valid for 24 hours):</p><p><a href="${verifyUrl}">Verify Email Address</a></p>`,
    meta: { type: 'email_verification', token, verifyUrl },
  });
}

export async function sendPasswordResetEmail({ to, name, token }) {
  const origin = env.CLIENT_ORIGINS[0] || 'http://localhost:5173';
  const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(token)}`;

  return sendEmail({
    to,
    subject: 'Reset your UnifiedOps password',
    text: `Hello ${name},\n\nReset your password using this link (valid for 1 hour):\n${resetUrl}\n\nIf you did not request this, ignore this message.`,
    html: `<p>Hello ${name},</p><p>Reset your password using this link (valid for 1 hour):</p><p><a href="${resetUrl}">Reset Password</a></p><p>If you did not request this, ignore this message.</p>`,
    meta: { type: 'password_reset', token, resetUrl },
  });
}

export async function sendWorkspaceInvitationEmail({ to, workspaceName, inviterName, role, token }) {
  const origin = env.CLIENT_ORIGINS[0] || 'http://localhost:5173';
  const inviteUrl = `${origin}/invitations/accept?token=${encodeURIComponent(token)}`;

  return sendEmail({
    to,
    subject: `Invitation to join ${workspaceName} on UnifiedOps`,
    text: `${inviterName} invited you to join "${workspaceName}" as ${role}.\n\nAccept invitation (valid for 7 days):\n${inviteUrl}\n`,
    html: `<p><strong>${inviterName}</strong> invited you to join <strong>${workspaceName}</strong> as <code>${role}</code>.</p><p><a href="${inviteUrl}">Accept Workspace Invitation</a></p>`,
    meta: { type: 'workspace_invitation', token, inviteUrl, workspaceName, role },
  });
}

export function getTestOutbox() {
  return [...devOutbox];
}

export function clearTestOutbox() {
  devOutbox.length = 0;
}
