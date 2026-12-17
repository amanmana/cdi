import { D1Database } from '@cloudflare/workers-types';
import { sendGmail, MailerEnv } from './mailer';

export interface MiHubSettings {
  enabled: boolean;
  mode: 'webhook' | 'email';
  webhookUrl: string;
  webhookSecret: string;
  syncEmail: string;
  formUrl: string;
}

const DEFAULT_FORM_URL =
  'https://mimosmy.sharepoint.com/sites/MI-HUB/_layouts/15/listforms.aspx?cid=NjI1ZjBhMmYtZDIzNC00OGQyLWI1OTItNGJlNTRiYTMxZTY3&nav=MzQ3MjgwYWMtMTJjMS00MDExLWFhNzAtNzc3NDBkOGVhYTM5';

export async function getMiHubSettings(db: D1Database): Promise<MiHubSettings> {
  const { results } = await db
    .prepare(
      `SELECT key, value FROM system_settings WHERE key IN (
        'mihub_sync_enabled',
        'mihub_sync_mode',
        'mihub_webhook_url',
        'mihub_webhook_secret',
        'mihub_sync_email',
        'mihub_form_url'
      )`
    )
    .all<{ key: string; value: string }>();

  const map: Record<string, string> = {};
  (results || []).forEach((r) => {
    map[r.key] = r.value;
  });

  const enabled =
    map.mihub_sync_enabled === 'true' ||
    map.mihub_sync_enabled === '1' ||
    map.mihub_sync_enabled === 'on';

  const mode = map.mihub_sync_mode === 'email' ? 'email' : 'webhook';

  return {
    enabled,
    mode,
    webhookUrl: (map.mihub_webhook_url || '').trim(),
    webhookSecret: (map.mihub_webhook_secret || '').trim(),
    syncEmail: (map.mihub_sync_email || '').trim(),
    formUrl: (map.mihub_form_url || '').trim() || DEFAULT_FORM_URL,
  };
}

export function isMiHubConfigured(settings: MiHubSettings): { ready: boolean; reason?: string } {
  if (!settings.enabled) {
    return { ready: false, reason: 'MI-HUB Power Automate sync is currently disabled in System Settings.' };
  }
  if (settings.mode === 'webhook') {
    if (!settings.webhookUrl || !/^https?:\/\//i.test(settings.webhookUrl)) {
      return { ready: false, reason: 'Power Automate HTTP Webhook URL is not configured in System Settings.' };
    }
    return { ready: true };
  }
  if (!settings.syncEmail || !settings.syncEmail.includes('@')) {
    return { ready: false, reason: 'Power Automate Email Trigger recipient address is not configured in System Settings.' };
  }
  return { ready: true };
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function dispatchToMiHub({
  settings,
  payload,
  db,
  mailerEnv,
  triggeredBy,
  isTest = false,
}: {
  settings: MiHubSettings;
  payload: Record<string, any>;
  db: D1Database;
  mailerEnv?: MailerEnv;
  triggeredBy: string;
  isTest?: boolean;
}): Promise<{ ok: boolean; status?: number; message: string }> {
  const check = isMiHubConfigured(settings);
  if (!check.ready) {
    return { ok: false, status: 400, message: check.reason || 'MI-HUB integration is not configured.' };
  }

  const enrichedPayload: Record<string, any> = {
    ...payload,
    synced_by: triggeredBy,
    synced_at: new Date().toISOString(),
    is_test: isTest,
  };

  if (settings.mode === 'webhook') {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (settings.webhookSecret) {
        headers['X-CCI-Secret'] = settings.webhookSecret;
      }

      const res = await fetch(settings.webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(enrichedPayload),
      });

      const resBody = await res.text().catch(() => '');
      if (!res.ok) {
        console.error('MI-HUB Webhook failed:', res.status, resBody);
        return {
          ok: false,
          status: res.status,
          message: `Power Automate Webhook returned HTTP ${res.status}${resBody ? `: ${resBody.slice(0, 200)}` : ''}`,
        };
      }

      return {
        ok: true,
        status: res.status,
        message: 'Payload successfully delivered to Power Automate HTTP Webhook.',
      };
    } catch (err: any) {
      console.error('MI-HUB Webhook network error:', err);
      return {
        ok: false,
        status: 502,
        message: `Unable to reach Power Automate Webhook: ${err?.message || err}`,
      };
    }
  }

  // Mode 2: Standard Free M365 Power Automate Email Trigger
  const jsonBlock = JSON.stringify(enrichedPayload, null, 2);
  const subjectPrefix = isTest ? '[MIHUB-SYNC] [TEST]' : '[MIHUB-SYNC]';
  const subject = `${subjectPrefix} #${enrichedPayload.ticket_no || 'TEST'} - ${enrichedPayload.event_title || 'Event Request'}`;

  const plainText = [
    `CCI Portal -> MI-HUB Power Automate Sync`,
    `Triggered By: ${triggeredBy}`,
    `Ticket: #${enrichedPayload.ticket_no || 'N/A'}`,
    `Event Title: ${enrichedPayload.event_title || ''}`,
    `Venue: ${enrichedPayload.venue || ''}`,
    `Start: ${enrichedPayload.start_datetime || ''}`,
    `End: ${enrichedPayload.end_datetime || ''}`,
    ``,
    `---MIHUB-JSON-START---`,
    jsonBlock,
    `---MIHUB-JSON-END---`,
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 680px;">
      <h2 style="margin: 0 0 8px 0; color: #0f766e;">${escapeHtml(subject)}</h2>
      <p style="margin: 0 0 12px 0; font-size: 13px; color: #475569;">
        Synced from <strong>ccirequest.com</strong> by <strong>${escapeHtml(triggeredBy)}</strong>.
        Power Automate extracts the structured JSON block below to create the SharePoint MI-HUB List item.
      </p>
      <table style="border-collapse: collapse; width: 100%; font-size: 12px; margin-bottom: 16px;">
        <tr><td style="padding:6px;border:1px solid #e2e8f0;font-weight:bold;">Event Title</td><td style="padding:6px;border:1px solid #e2e8f0;">${escapeHtml(enrichedPayload.event_title)}</td></tr>
        <tr><td style="padding:6px;border:1px solid #e2e8f0;font-weight:bold;">Venue</td><td style="padding:6px;border:1px solid #e2e8f0;">${escapeHtml(enrichedPayload.venue)}</td></tr>
        <tr><td style="padding:6px;border:1px solid #e2e8f0;font-weight:bold;">Start</td><td style="padding:6px;border:1px solid #e2e8f0;">${escapeHtml(enrichedPayload.start_datetime)}</td></tr>
        <tr><td style="padding:6px;border:1px solid #e2e8f0;font-weight:bold;">End</td><td style="padding:6px;border:1px solid #e2e8f0;">${escapeHtml(enrichedPayload.end_datetime)}</td></tr>
        <tr><td style="padding:6px;border:1px solid #e2e8f0;font-weight:bold;">Category</td><td style="padding:6px;border:1px solid #e2e8f0;">${escapeHtml(enrichedPayload.event_category)}</td></tr>
        <tr><td style="padding:6px;border:1px solid #e2e8f0;font-weight:bold;">Requestor</td><td style="padding:6px;border:1px solid #e2e8f0;">${escapeHtml(enrichedPayload.requestor_name)} (${escapeHtml(enrichedPayload.requestor_email)})</td></tr>
        <tr><td style="padding:6px;border:1px solid #e2e8f0;font-weight:bold;">SLT/MEXCO</td><td style="padding:6px;border:1px solid #e2e8f0;">${escapeHtml(enrichedPayload.slt_mexco_approved)}</td></tr>
      </table>
      <pre style="background:#f8fafc;border:1px solid #cbd5e1;padding:12px;border-radius:8px;font-size:11px;white-space:pre-wrap;">---MIHUB-JSON-START---
${escapeHtml(jsonBlock)}
---MIHUB-JSON-END---</pre>
    </div>
  `;

  const sent = await sendGmail({
    to: settings.syncEmail,
    subject,
    html,
    text: plainText,
    db,
    env: mailerEnv,
    bypassNotificationSwitch: true,
  });

  if (!sent) {
    return {
      ok: false,
      status: 502,
      message: 'Failed to dispatch MI-HUB sync email. Please check email/Resend settings.',
    };
  }

  return {
    ok: true,
    status: 200,
    message: `Structured MI-HUB sync email dispatched to ${settings.syncEmail} for Power Automate.`,
  };
}
