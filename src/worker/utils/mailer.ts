import { D1Database } from '@cloudflare/workers-types';

export interface MailerEnv {
  DB?: D1Database;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_REPLY_TO?: string;
}

export interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  text?: string;
  db?: D1Database;
  env?: MailerEnv;
  bypassNotificationSwitch?: boolean;
}

const GOOGLE_WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbyM_KfWr2O-azWBy18mtEJpjOq8Pj8md6USDmqpz2Ez7irxlsJ1QixPh7qnmqz6HNefZg/exec';
const RESEND_API_URL = 'https://api.resend.com/emails';

function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|tr|br)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&rarr;/gi, '->')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
}

export async function isEmailNotificationsEnabled(db?: D1Database): Promise<boolean> {
  if (!db) return true;
  try {
    const setting = await db.prepare('SELECT value FROM system_settings WHERE key = ?').bind('email_notifications_enabled').first<{ value: string }>();
    if (setting && (setting.value === 'false' || setting.value === 'off' || setting.value === '0')) {
      return false;
    }
  } catch (err) {
    console.warn('Could not check email_notifications_enabled setting:', err);
  }
  return true;
}

async function sendViaResend({
  to,
  subject,
  html,
  text,
  apiKey,
  from,
  replyTo,
}: {
  to: string;
  subject: string;
  html: string;
  text: string;
  apiKey: string;
  from: string;
  replyTo?: string;
}): Promise<boolean> {
  try {
    const payload: Record<string, any> = {
      from,
      to: [to],
      subject,
      html,
      text,
    };
    if (replyTo) {
      payload.reply_to = replyTo;
    }

    const res = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const resText = await res.text();
    console.log('Resend Email Dispatch Status:', res.status, 'Response:', resText);
    return res.ok;
  } catch (err) {
    console.error('Resend Email Exception:', err);
    return false;
  }
}

export async function sendGmail({ to, subject, html, text, db, env, bypassNotificationSwitch }: SendEmailParams): Promise<boolean> {
  const effectiveDb = db || env?.DB;
  if (effectiveDb && !bypassNotificationSwitch) {
    const enabled = await isEmailNotificationsEnabled(effectiveDb);
    if (!enabled) {
      console.log(`[EMAIL DISPATCH SKIPPED] To: ${to} | Subject: "${subject}" (Reason: email_notifications_enabled is OFF in System Settings)`);
      return false;
    }
  }

  const plainText = text || stripHtmlToText(html);

  // 1. Primary provider: Resend (authenticated custom domain with SPF/DKIM/DMARC)
  if (env?.RESEND_API_KEY) {
    const fromAddress = env.EMAIL_FROM || 'CDI System <onboarding@resend.dev>';
    const sent = await sendViaResend({
      to,
      subject,
      html,
      text: plainText,
      apiKey: env.RESEND_API_KEY,
      from: fromAddress,
      replyTo: env.EMAIL_REPLY_TO,
    });
    if (sent) return true;
    console.warn('Resend dispatch failed; falling back to Google Apps Script webhook.');
  }

  // 2. Fallback provider: Google Apps Script Webhook
  try {
    const res = await fetch(GOOGLE_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        to,
        subject,
        html,
        text: plainText,
        name: 'CDI System',
      }),
      redirect: 'follow',
    });
    const resText = await res.text();
    console.log('Google Webhook Email Dispatch Status:', res.status, 'Response:', resText);
    return res.ok || res.status === 200 || res.status === 302 || resText.includes('success');
  } catch (err) {
    console.error('Google Webhook Exception:', err);
    return false;
  }
}

export const sendEmail = sendGmail;
