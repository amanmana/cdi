import { Hono } from 'hono';
import { D1Database, R2Bucket } from '@cloudflare/workers-types';
import { AuthUser, verifyToken } from '../auth';
import { WorkflowEngine } from '../services/workflow';
import { sendGmail, MailerEnv } from '../utils/mailer';
import { getMiHubSettings, isMiHubConfigured, dispatchToMiHub } from '../utils/mihubSync';

async function notifyClientCancellation({
  clientEmail,
  clientName,
  ticketNo,
  title,
  managerName,
  managerUnit,
  reason,
  origin,
  env,
}: {
  clientEmail: string;
  clientName: string;
  ticketNo: string;
  title: string;
  managerName: string;
  managerUnit?: string;
  reason: string;
  origin: string;
  env?: MailerEnv;
}) {
  if (!clientEmail) return;

  const trackUrl = `${origin}/track/${ticketNo}`;

  const emailHtml = `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"><title>Job Request Cancelled</title></head>
    <body style="margin:0; padding:0; background-color:#f8fafc; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;">
      <!-- Hidden Preheader -->
      <div style="display:none; max-height:0px; overflow:hidden;">
        Important notification regarding your job request #${ticketNo}.
      </div>
      <div style="max-width: 580px; margin: 20px auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 20px; background-color: #ffffff;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
          <tr>
            <td bgcolor="#b91c1c" style="background-color: #b91c1c; background-image: linear-gradient(135deg, #991b1b, #dc2626); padding: 28px; text-align: center; border-radius: 16px;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 900; letter-spacing: -0.5px;">REQUEST CANCELLED</h1>
              <p style="color: #fca5a5; margin: 6px 0 0 0; font-size: 12px; font-weight: 600;">CDI Corporate Communication &amp; Identity Portal</p>
            </td>
          </tr>
        </table>
        <div style="padding: 24px 8px; text-align: left; color: #1e293b;">
          <p style="font-size: 14px; color: #475569;">Hello <strong>${clientName || 'Client'}</strong>,</p>
          <p style="font-size: 14px; color: #475569; line-height: 1.6;">Your job request <strong>#${ticketNo}</strong> (${title}) has been cancelled/rejected by the Manager.</p>
          
          <div style="background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 16px; border-radius: 12px; margin: 20px 0;">
            <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Ticket Number:</strong> <span style="color: #dc2626; font-weight: 800;">#${ticketNo}</span></p>
            <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Project Title:</strong> ${title}</p>
            <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Action By:</strong> ${managerName} (${managerUnit || 'Manager'})</p>
            <p style="margin: 0; font-size: 13px; color: #991b1b;"><strong>Cancellation Reason:</strong> ${reason || 'No specific reason provided.'}</p>
          </div>

          <div style="text-align: center; margin: 28px 0;">
            <a href="${trackUrl}" style="background-color: #1e293b; color: #ffffff; padding: 14px 28px; text-decoration: none; font-weight: 800; font-size: 14px; border-radius: 12px; display: inline-block;">
              View Ticket Details &rarr;
            </a>
          </div>
          <hr style="border: 0; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
          <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">Official System Notification — CDI Management System</p>
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    await sendGmail({
      to: clientEmail,
      subject: `[CANCELLED] Job Request #${ticketNo} - ${title}`,
      html: emailHtml,
      env,
    });
  } catch (err) {
    console.error('Failed to dispatch client cancellation email:', err);
  }
}

async function notifyClientOnHold({
  clientEmail,
  clientName,
  ticketNo,
  title,
  managerName,
  managerUnit,
  reason,
  origin,
  env,
}: {
  clientEmail: string;
  clientName: string;
  ticketNo: string;
  title: string;
  managerName: string;
  managerUnit?: string;
  reason: string;
  origin: string;
  env?: MailerEnv;
}) {
  if (!clientEmail) return;

  const trackUrl = `${origin}/track/${ticketNo}`;

  const emailHtml = `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"><title>Job Request On Hold</title></head>
    <body style="margin:0; padding:0; background-color:#f8fafc; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;">
      <!-- Hidden Preheader -->
      <div style="display:none; max-height:0px; overflow:hidden;">
        Important update regarding your job request #${ticketNo}.
      </div>
      <div style="max-width: 580px; margin: 20px auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 20px; background-color: #ffffff;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
          <tr>
            <td bgcolor="#d97706" style="background-color: #d97706; background-image: linear-gradient(135deg, #d97706, #f59e0b); padding: 28px; text-align: center; border-radius: 16px;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 900; letter-spacing: -0.5px;">REQUEST PLACED ON HOLD</h1>
              <p style="color: #fef3c7; margin: 6px 0 0 0; font-size: 12px; font-weight: 600;">CDI Corporate Communication &amp; Identity Portal</p>
            </td>
          </tr>
        </table>
        <div style="padding: 24px 8px; text-align: left; color: #1e293b;">
          <p style="font-size: 14px; color: #475569;">Hello <strong>${clientName || 'Client'}</strong>,</p>
          <p style="font-size: 14px; color: #475569; line-height: 1.6;">Your job request <strong>#${ticketNo}</strong> (${title}) has been temporarily placed on hold by Manager <strong>${managerName}</strong>.</p>
          
          <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 16px; border-radius: 12px; margin: 20px 0;">
            <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Ticket Number:</strong> <span style="color: #d97706; font-weight: 800;">#${ticketNo}</span></p>
            <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Project Title:</strong> ${title}</p>
            <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Action By:</strong> ${managerName} (${managerUnit || 'Manager'})</p>
            <p style="margin: 0; font-size: 13px; color: #b45309;"><strong>Reason for Hold:</strong> ${reason || 'Project placed on temporary hold.'}</p>
          </div>

          <div style="text-align: center; margin: 28px 0;">
            <a href="${trackUrl}" style="background-color: #d97706; color: #ffffff; padding: 14px 28px; text-decoration: none; font-weight: 800; font-size: 14px; border-radius: 12px; display: inline-block; box-shadow: 0 4px 12px rgba(217,119,6,0.25);">
              View Ticket Details &rarr;
            </a>
          </div>
          <hr style="border: 0; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
          <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">Official System Notification — CDI Management System</p>
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    await sendGmail({
      to: clientEmail,
      subject: `[ON HOLD] Job Request #${ticketNo} - ${title}`,
      html: emailHtml,
      env,
    });
  } catch (err) {
    console.error('Failed to dispatch client on-hold email:', err);
  }
}

async function notifyClientCompletion({
  clientEmail,
  clientName,
  ticketNo,
  title,
  unit,
  completedBy,
  notes,
  origin,
  env,
}: {
  clientEmail: string;
  clientName: string;
  ticketNo: string;
  title: string;
  unit?: string;
  completedBy?: string;
  notes?: string;
  origin: string;
  env?: MailerEnv;
}) {
  if (!clientEmail) return;

  const trackUrl = `${origin}/track/${ticketNo}`;

  const emailHtml = `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"><title>Job Request Completed</title></head>
    <body style="margin:0; padding:0; background-color:#f8fafc; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;">
      <div style="display:none; max-height:0px; overflow:hidden;">
        Good news! Your job request #${ticketNo} (${title}) has been completed.
      </div>
      <div style="max-width: 580px; margin: 20px auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 20px; background-color: #ffffff;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
          <tr>
            <td bgcolor="#059669" style="background-color: #059669; background-image: linear-gradient(135deg, #059669, #10b981); padding: 28px; text-align: center; border-radius: 16px;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 900; letter-spacing: -0.5px;">JOB REQUEST COMPLETED</h1>
              <p style="color: #d1fae5; margin: 6px 0 0 0; font-size: 12px; font-weight: 600;">Corporate Communication &amp; Identity Portal</p>
            </td>
          </tr>
        </table>
        <div style="padding: 24px 8px; text-align: left; color: #1e293b;">
          <p style="font-size: 14px; color: #475569;">Hello <strong>${clientName || 'Valued Client'}</strong>,</p>
          <p style="font-size: 14px; color: #475569; line-height: 1.6;">
            We are pleased to inform you that your job request has been <strong>marked as completed</strong> by our team.
          </p>

          <div style="background-color: #ecfdf5; border-left: 4px solid #10b981; padding: 16px; border-radius: 12px; margin: 20px 0;">
            <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Ticket Number:</strong> <span style="color: #059669; font-weight: 800;">#${ticketNo}</span></p>
            <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Project Title:</strong> ${title}</p>
            ${unit ? `<p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Service Unit:</strong> ${unit}</p>` : ''}
            ${completedBy ? `<p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Finalized By:</strong> ${completedBy}</p>` : ''}
            ${notes ? `<p style="margin: 6px 0 0 0; font-size: 13px; color: #047857;"><strong>Completion Notes:</strong> ${notes}</p>` : ''}
          </div>

          <div style="text-align: center; margin: 28px 0;">
            <a href="${trackUrl}" style="background-color: #059669; color: #ffffff; padding: 14px 28px; text-decoration: none; font-weight: 800; font-size: 14px; border-radius: 12px; display: inline-block; box-shadow: 0 4px 12px rgba(5,150,105,0.25);">
              View Completed Ticket &rarr;
            </a>
          </div>
          <hr style="border: 0; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
          <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">Thank you for working with Corporate Communication &amp; Identity (CCI).</p>
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    await sendGmail({
      to: clientEmail,
      subject: `[COMPLETED] Job Request #${ticketNo} - ${title}`,
      html: emailHtml,
      env,
    });
  } catch (err) {
    console.error('Failed to dispatch completion email to client:', err);
  }
}

async function notifyStaffAssignment({
  staffEmail,
  staffName,
  ticketNo,
  jobId,
  title,
  unit,
  clientName,
  actorName,
  actorRole,
  startDate,
  deadline,
  comment,
  origin,
  env,
}: {
  staffEmail: string;
  staffName: string;
  ticketNo: string;
  jobId?: number;
  title: string;
  unit: string;
  clientName: string;
  actorName: string;
  actorRole?: string;
  startDate?: string;
  deadline?: string;
  comment?: string;
  origin: string;
  env?: MailerEnv;
}) {
  if (!staffEmail) return;

  const isManager = actorRole === 'manager' || actorRole === 'admin';
  const isUnitHead = actorRole === 'unit_head';
  const assignText = isManager
    ? `You have been assigned to handle a new job request by Manager <strong>${actorName}</strong>.`
    : isUnitHead
    ? `You have been assigned to handle a new job request by Head of Unit <strong>${actorName}</strong>.`
    : `You have been assigned to handle a new job invited by <strong>${actorName}</strong>.`;

  const instructionLabel = isManager
    ? 'Manager Instructions:'
    : isUnitHead
    ? 'Head of Unit Instructions:'
    : 'Instructions / Notes:';

  const detailUrl = jobId ? `${origin}/portal/job-requests/${jobId}` : `${origin}/portal/job-requests`;

  const emailHtml = `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"><title>New Task Assignment</title></head>
    <body style="margin:0; padding:0; background-color:#f8fafc; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;">
      <!-- Hidden Preheader -->
      <div style="display:none; max-height:0px; overflow:hidden;">
        You have been assigned a new project task: #${ticketNo} (${title}).
      </div>
      <div style="max-width: 580px; margin: 20px auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 20px; background-color: #ffffff;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
          <tr>
            <td bgcolor="#059669" style="background-color: #059669; background-image: linear-gradient(135deg, #059669, #10b981); padding: 28px; text-align: center; border-radius: 16px;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 900; letter-spacing: -0.5px;">NEW JOB ASSIGNED</h1>
              <p style="color: #d1fae5; margin: 6px 0 0 0; font-size: 12px; font-weight: 600;">Unit: ${unit}</p>
            </td>
          </tr>
        </table>
        <div style="padding: 24px 8px; text-align: left; color: #1e293b;">
          <p style="font-size: 14px; color: #475569;">Hello <strong>${staffName}</strong>,</p>
          <p style="font-size: 14px; color: #475569; line-height: 1.6;">${assignText}</p>
          
          <div style="background-color: #ecfdf5; border-left: 4px solid #10b981; padding: 16px; border-radius: 12px; margin: 20px 0;">
            <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Ticket Number:</strong> <span style="color: #059669; font-weight: 800;">#${ticketNo}</span></p>
            <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Project Title:</strong> ${title}</p>
            <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Client:</strong> ${clientName}</p>
            ${startDate ? `<p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Start Date:</strong> ${startDate}</p>` : ''}
            ${deadline ? `<p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Deadline:</strong> <span style="color: #dc2626; font-weight: 700;">${deadline}</span></p>` : ''}
            ${comment ? `<p style="margin: 6px 0 0 0; font-size: 13px; color: #047857;"><strong>${instructionLabel}</strong> ${comment}</p>` : ''}
          </div>

          <div style="text-align: center; margin: 28px 0;">
            <a href="${detailUrl}" style="background-color: #059669; color: #ffffff; padding: 14px 28px; text-decoration: none; font-weight: 800; font-size: 14px; border-radius: 12px; display: inline-block; box-shadow: 0 4px 12px rgba(5,150,105,0.25);">
              ${jobId ? 'Open Ticket Details' : 'Open Staff Dashboard'} &rarr;
            </a>
          </div>
          <hr style="border: 0; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
          <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">Official System Notification — CCI Request Portal</p>
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    await sendGmail({
      to: staffEmail,
      subject: `[NEW ASSIGNMENT] #${ticketNo} - ${title}`,
      html: emailHtml,
      env,
    });
  } catch (err) {
    console.error('Failed to dispatch staff assignment email:', err);
  }
}

type Env = {
  Bindings: {
    DB: D1Database;
    R2: R2Bucket;
    RESEND_API_KEY?: string;
    EMAIL_FROM?: string;
    EMAIL_REPLY_TO?: string;
  };
  Variables: {
    user: AuthUser;
  };
};

export const jobRequestsRouter = new Hono<Env>();

jobRequestsRouter.use('*', async (c, next) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;
  if (!token) return c.json({ error: 'Unauthorized' }, 401);

  const payload = await verifyToken(token);
  if (!payload) return c.json({ error: 'Session expired' }, 401);

  const freshUser = await c.env.DB
    .prepare(`
      SELECT u.id, u.name, u.email, u.role, u.unit_id,
             COALESCE(u.department_id, un.department_id, d.id) as department_id,
             u.is_unit_head,
             COALESCE(un.name, u.unit) as unit,
             d.id as managed_department_id,
             COALESCE(dept.name, d.name, un.name) as department_name
      FROM users u 
      LEFT JOIN units un ON (u.unit_id = un.id OR u.unit = un.name) 
      LEFT JOIN departments d ON d.manager_id = u.id
      LEFT JOIN departments dept ON (u.department_id = dept.id OR un.department_id = dept.id)
      WHERE u.id = ?
    `)
    .bind(payload.id)
    .first<any>();

  if (freshUser) {
    const today = new Date().toISOString().split('T')[0];
    const delegation = await c.env.DB
      .prepare(
        `SELECT d.*, m.unit_id as manager_unit_id, m.department_id as manager_department_id, COALESCE(un.name, m.unit) as manager_unit
         FROM delegations d
         JOIN users m ON d.manager_id = m.id
         LEFT JOIN units un ON (m.unit_id = un.id OR m.unit = un.name)
         WHERE d.delegate_id = ? AND d.status = 'active' AND d.start_date <= ? AND d.end_date >= ?
         LIMIT 1`
      )
      .bind(freshUser.id, today, today)
      .first<any>();

    let managedUnits: string[] = [];
    let managedUnitIds: number[] = [];
    try {
      const headUnits = await c.env.DB
        .prepare('SELECT id, name FROM units WHERE head_id = ?')
        .bind(freshUser.id)
        .all<any>();
      if (headUnits && headUnits.results) {
        managedUnits = headUnits.results.map((u: any) => u.name);
        managedUnitIds = headUnits.results.map((u: any) => u.id);
      }
      if (freshUser.is_unit_head && freshUser.unit && !managedUnits.includes(freshUser.unit)) {
        managedUnits.push(freshUser.unit);
      }
      if (freshUser.is_unit_head && freshUser.unit_id && !managedUnitIds.includes(freshUser.unit_id)) {
        managedUnitIds.push(freshUser.unit_id);
      }
    } catch (err) {
      console.error('Error fetching managed units in jobRequests middleware:', err);
    }

    c.set('user', {
      ...freshUser,
      is_unit_head: Boolean(freshUser.is_unit_head || managedUnits.length > 0),
      managed_units: managedUnits,
      managed_unit_ids: managedUnitIds,
      department_id: freshUser.department_id || (delegation ? delegation.manager_department_id : null),
      is_acting_manager: !!delegation,
      acting_manager_unit_id: delegation ? delegation.manager_unit_id : null,
      acting_manager_unit: delegation ? delegation.manager_unit : null,
      acting_manager_department_id: delegation ? delegation.manager_department_id : null,
    });
  } else {
    c.set('user', payload);
  }

  await next();
});

// Helper to find job request by ID or ticket_no
async function findJobRequest(db: D1Database, param: string) {
  const numId = parseInt(param, 10);
  const sql = `
    SELECT j.*,
           COALESCE(j.department_id, un.department_id, d.id) as department_id,
           COALESCE(un.name, j.unit) as unit,
           d.name as department_name,
           (
             SELECT un_req.department_id 
             FROM units un_req 
             WHERE un_req.id = JSON_EXTRACT(j.additional_data, '$.requester_unit_id') 
                OR LOWER(TRIM(un_req.name)) = LOWER(TRIM(JSON_EXTRACT(j.additional_data, '$.requester_unit')))
             LIMIT 1
           ) as origin_department_id,
           (
             SELECT d_req.name 
             FROM departments d_req 
             JOIN units un_req ON un_req.department_id = d_req.id 
             WHERE un_req.id = JSON_EXTRACT(j.additional_data, '$.requester_unit_id') 
                OR LOWER(TRIM(un_req.name)) = LOWER(TRIM(JSON_EXTRACT(j.additional_data, '$.requester_unit')))
             LIMIT 1
           ) as origin_department_name
    FROM job_requests j
    LEFT JOIN units un ON (j.unit_id = un.id OR j.unit = un.name)
    LEFT JOIN departments d ON (j.department_id = d.id OR un.department_id = d.id)
    WHERE j.id = ? OR j.ticket_no = ?
  `;
  if (!isNaN(numId)) {
    const req = await db.prepare(sql).bind(numId, param).first<any>();
    if (req) return req;
  }
  return await db.prepare(sql).bind(param, param).first<any>();
}

// GET /api/job-requests - List all job requests (Filtered by user role & unit)
jobRequestsRouter.get('/', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const search = c.req.query('search');
  const workspaceUnit = c.req.query('workspace_unit');

  let query = `
    SELECT j.*, 
           COALESCE(j.department_id, un.department_id, d.id) as department_id,
           COALESCE(un.name, j.unit) as unit,
           d.name as department_name,
           (SELECT GROUP_CONCAT(name, ', ') FROM users WHERE INSTR(',' || j.assigned_staff_ids || ',', ',' || id || ',') > 0) as assigned_staff_name
    FROM job_requests j
    LEFT JOIN units un ON (j.unit_id = un.id OR j.unit = un.name)
    LEFT JOIN departments d ON (j.department_id = d.id OR un.department_id = d.id)
    WHERE 1=1
  `;
  const params: any[] = [];

  // Role Scoping
  const managerUnit = (user as any)?.acting_manager_unit || user?.unit;
  const managerDeptId = (user as any)?.managed_department_id || (user as any)?.department_id || (user as any)?.acting_manager_department_id;

  if (user && user.role === 'staff') {
    if (user.is_unit_head) {
      query += ` AND (
        INSTR(',' || j.assigned_staff_ids || ',', ',' || ? || ',') > 0
        OR j.unit_id = ?
        OR j.unit = ?
        OR un.name = ?
        OR j.unit_id IN (SELECT id FROM units WHERE head_id = ?)
        OR j.unit IN (SELECT name FROM units WHERE head_id = ?)
        OR j.client_email = ?
        OR JSON_EXTRACT(j.additional_data, '$.requester_id') = ?
        OR INSTR(JSON_EXTRACT(j.additional_data, '$.target_units'), ?) > 0
        OR EXISTS (
          SELECT 1 FROM units u_target 
          WHERE u_target.head_id = ? 
            AND INSTR(JSON_EXTRACT(j.additional_data, '$.target_units'), u_target.name) > 0
        )
        OR INSTR(JSON_EXTRACT(j.additional_data, '$.assistance_requests'), ?) > 0
        OR EXISTS (
          SELECT 1 FROM units u_ast 
          WHERE u_ast.head_id = ? 
            AND INSTR(JSON_EXTRACT(j.additional_data, '$.assistance_requests'), u_ast.name) > 0
        )
        OR EXISTS (
          SELECT 1 FROM users u_sub 
          WHERE INSTR(',' || j.assigned_staff_ids || ',', ',' || u_sub.id || ',') > 0 
            AND (u_sub.unit_id IN (SELECT id FROM units WHERE head_id = ?) OR u_sub.unit = ? OR u_sub.unit IN (SELECT name FROM units WHERE head_id = ?))
        )
      )`;
      params.push(
        String(user.id),
        user.unit_id || 0,
        user.unit || '',
        user.unit || '',
        user.id,
        user.id,
        user.email,
        user.id,
        user.unit || '',
        user.id,
        user.unit || '',
        user.id,
        user.id,
        user.unit || '',
        user.id
      );
    } else {
      // Regular staff scoping
      const isSocMedUnit = (u?: string | null) => {
        if (!u) return false;
        const s = u.toLowerCase().trim();
        return s === 'social media' || s === 'socmed' || s.includes('social') || s.includes('socmed');
      };

      const userIsSocMed = isSocMedUnit(user.unit);
      const isAuthorizedWorkspace = Boolean(
        workspaceUnit && (
          userIsSocMed ||
          (user.unit && user.unit.toLowerCase().trim() === workspaceUnit.toLowerCase().trim()) ||
          (isSocMedUnit(user.unit) && isSocMedUnit(workspaceUnit))
        )
      );

      if (workspaceUnit && isAuthorizedWorkspace) {
        // Staff viewing their shared unit workspace / whiteboard (e.g. Jana viewing Social Media Workspace)
        const wClean = (workspaceUnit || user.unit || 'Social Media').trim();
        const isSoc = isSocMedUnit(wClean);

        if (isSoc) {
          query += ` AND (
            LOWER(TRIM(j.unit)) IN ('social media', 'socmed')
            OR LOWER(TRIM(un.name)) IN ('social media', 'socmed')
            OR j.unit_id IN (SELECT id FROM units WHERE LOWER(TRIM(name)) IN ('social media', 'socmed'))
            OR INSTR(LOWER(JSON_EXTRACT(j.additional_data, '$.target_units')), 'social') > 0
            OR INSTR(LOWER(JSON_EXTRACT(j.additional_data, '$.target_units')), 'socmed') > 0
            OR INSTR(LOWER(JSON_EXTRACT(j.additional_data, '$.assistance_requests')), 'social') > 0
            OR INSTR(LOWER(JSON_EXTRACT(j.additional_data, '$.assistance_requests')), 'socmed') > 0
            OR INSTR(LOWER(JSON_EXTRACT(j.additional_data, '$.requester_unit')), 'social') > 0
            OR INSTR(LOWER(JSON_EXTRACT(j.additional_data, '$.requester_unit')), 'socmed') > 0
            OR INSTR(',' || j.assigned_staff_ids || ',', ',' || ? || ',') > 0
            OR EXISTS (
              SELECT 1 FROM users u_sub 
              WHERE INSTR(',' || j.assigned_staff_ids || ',', ',' || u_sub.id || ',') > 0 
                AND (LOWER(TRIM(u_sub.unit)) IN ('social media', 'socmed') OR u_sub.unit_id IN (SELECT id FROM units WHERE LOWER(TRIM(name)) IN ('social media', 'socmed')))
            )
          )`;
          params.push(String(user.id));
        } else {
          query += ` AND (
            LOWER(TRIM(j.unit)) = LOWER(TRIM(?))
            OR LOWER(TRIM(un.name)) = LOWER(TRIM(?))
            OR j.unit_id IN (SELECT id FROM units WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)))
            OR INSTR(LOWER(JSON_EXTRACT(j.additional_data, '$.target_units')), LOWER(?)) > 0
            OR INSTR(LOWER(JSON_EXTRACT(j.additional_data, '$.assistance_requests')), LOWER(?)) > 0
            OR INSTR(LOWER(JSON_EXTRACT(j.additional_data, '$.requester_unit')), LOWER(?)) > 0
            OR INSTR(',' || j.assigned_staff_ids || ',', ',' || ? || ',') > 0
            OR EXISTS (
              SELECT 1 FROM users u_sub 
              WHERE INSTR(',' || j.assigned_staff_ids || ',', ',' || u_sub.id || ',') > 0 
                AND (LOWER(TRIM(u_sub.unit)) = LOWER(TRIM(?)) OR u_sub.unit_id IN (SELECT id FROM units WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))))
            )
          )`;
          params.push(
            wClean,
            wClean,
            wClean,
            wClean,
            wClean,
            wClean,
            String(user.id),
            wClean,
            wClean
          );
        }
      } else {
        // Regular staff default scoping for standard job lists
        query += ` AND INSTR(',' || j.assigned_staff_ids || ',', ',' || ? || ',') > 0 
                   AND (j.status != 'manager_approval' OR j.ticket_no LIKE 'IU%' OR j.ticket_no LIKE 'MU%' OR JSON_EXTRACT(j.additional_data, '$.is_inter_unit') = 1 OR JSON_EXTRACT(j.additional_data, '$.is_inter_unit') = true OR JSON_EXTRACT(j.additional_data, '$.is_multi_unit') = 1 OR JSON_EXTRACT(j.additional_data, '$.is_multi_unit') = true)`;
        params.push(String(user.id));
      }

      // Universal guard for regular staff (non-unit heads):
      // Never show requests that are still in manager_approval / unit head review
      // UNLESS the regular staff is already explicitly assigned in assigned_staff_ids
      query += ` AND (
        j.status != 'manager_approval'
        OR (
          j.assigned_staff_ids IS NOT NULL 
          AND INSTR(',' || j.assigned_staff_ids || ',', ',' || ? || ',') > 0
        )
      )`;
      params.push(String(user.id));
    }
  } else if (user && user.role === 'client') {
    query += ` AND j.client_email = ?`;
    params.push(user.email);
  } else if (user && (user.role === 'manager' || (user as any)?.is_acting_manager)) {
    if (managerDeptId) {
      query += ` AND (
        j.department_id = ?
        OR un.department_id = ?
        OR j.unit_id IN (SELECT id FROM units WHERE department_id = ?)
        OR j.unit = ?
        OR j.unit_id IN (SELECT id FROM units WHERE name = ?)
        OR JSON_EXTRACT(j.additional_data, '$.requester_unit_id') IN (SELECT id FROM units WHERE department_id = ?)
        OR JSON_EXTRACT(j.additional_data, '$.requester_unit') IN (SELECT name FROM units WHERE department_id = ?)
        OR JSON_EXTRACT(j.additional_data, '$.requester_id') IN (SELECT id FROM users WHERE department_id = ?)
        OR JSON_EXTRACT(j.additional_data, '$.origin_staff_id') IN (SELECT id FROM users WHERE department_id = ?)
        OR EXISTS (
          SELECT 1 FROM units u_m_dept 
          WHERE u_m_dept.department_id = ? 
            AND (
              INSTR(j.unit, u_m_dept.name) > 0
              OR INSTR(JSON_EXTRACT(j.additional_data, '$.target_units'), u_m_dept.name) > 0
              OR INSTR(JSON_EXTRACT(j.additional_data, '$.target_unit_ids'), CAST(u_m_dept.id AS TEXT)) > 0
              OR INSTR(JSON_EXTRACT(j.additional_data, '$.assistance_requests'), u_m_dept.name) > 0
            )
        )
        OR EXISTS (
          SELECT 1 FROM users u 
          WHERE INSTR(',' || j.assigned_staff_ids || ',', ',' || u.id || ',') > 0 
            AND (u.department_id = ? OR u.unit_id IN (SELECT id FROM units WHERE department_id = ?))
        )
      )`;
      params.push(
        managerDeptId, managerDeptId, managerDeptId, managerUnit || '', managerUnit || '',
        managerDeptId, managerDeptId, managerDeptId, managerDeptId, managerDeptId,
        managerDeptId, managerDeptId
      );
    } else if (managerUnit) {
      query += ` AND (
        j.unit = ? 
        OR j.unit_id IN (SELECT id FROM units WHERE name = ?)
        OR JSON_EXTRACT(j.additional_data, '$.requester_unit') = ?
        OR JSON_EXTRACT(j.additional_data, '$.requester_unit_id') IN (SELECT id FROM units WHERE name = ?)
        OR INSTR(JSON_EXTRACT(j.additional_data, '$.assistance_requests'), ?) > 0
        OR EXISTS (
          SELECT 1 FROM users u 
          WHERE INSTR(',' || j.assigned_staff_ids || ',', ',' || u.id || ',') > 0 
            AND (u.unit = ? OR u.unit_id IN (SELECT id FROM units WHERE name = ?))
        )
      )`;
      params.push(
        managerUnit, managerUnit,
        managerUnit, managerUnit,
        managerUnit,
        managerUnit, managerUnit
      );
    }
  }

  if (search) {
    query += ` AND (
      j.ticket_no LIKE ? 
      OR j.title LIKE ? 
      OR j.client_name LIKE ? 
      OR j.client_email LIKE ?
      OR EXISTS (
        SELECT 1 FROM users u 
        WHERE u.name LIKE ? 
          AND INSTR(',' || j.assigned_staff_ids || ',', ',' || u.id || ',') > 0
      )
    )`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }

  query += ` ORDER BY j.created_at DESC`;

  const { results } = await db.prepare(query).bind(...params).all();

  // Attach completion stats for assigned staff / tasks
  const enriched = await Promise.all(
    (results || []).map(async (row: any) => {
      let assigned_staff: any[] = [];
      let completedStaffCount = 0;
      let totalStaffCount = 0;

      if (row.assigned_staff_ids) {
        const staffIds = row.assigned_staff_ids.split(',').map((id: string) => id.trim()).filter(Boolean);
        totalStaffCount = staffIds.length;
        if (staffIds.length > 0) {
          const placeholders = staffIds.map(() => '?').join(',');
          const { results: staffUsers } = await db.prepare(`
            SELECT id, name, unit, avatar_url FROM users WHERE id IN (${placeholders})
          `).bind(...staffIds).all();

          const { results: doneLogs } = await db.prepare(`
            SELECT DISTINCT actor_id FROM workflow_logs 
            WHERE job_request_id = ? AND action = 'STAFF_DONE'
          `).bind(row.id).all();
          const doneStaffSet = new Set((doneLogs || []).map((l: any) => Number(l.actor_id)));

          assigned_staff = (staffUsers || []).map((u: any) => ({
            id: u.id,
            name: u.name,
            unit: u.unit,
            avatar_url: u.avatar_url || null,
            is_done: doneStaffSet.has(Number(u.id))
          }));

          completedStaffCount = staffIds.filter((id: string) => doneStaffSet.has(Number(id))).length;
        }
      }

      return {
        ...row,
        assigned_staff,
        total_staff: totalStaffCount,
        completed_staff: completedStaffCount,
        additional_data: row.additional_data ? JSON.parse(row.additional_data) : null,
      };
    })
  );

  return c.json(enriched);
});

// GET /api/job-requests/staff/my-tasks - List tasks assigned to the current logged-in user
jobRequestsRouter.get('/staff/my-tasks', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');

  const { results: rawTasks } = await db.prepare(`
    SELECT t.*, j.ticket_no, j.title as job_title, j.unit as job_unit, j.status as job_status,
           j.assigned_staff_ids, j.additional_data, b.name as assigned_by_name
    FROM job_tasks t
    JOIN job_requests j ON t.job_request_id = j.id
    JOIN users b ON t.assigned_by_user_id = b.id
    WHERE t.assigned_to_user_id = ?
    ORDER BY t.created_at DESC
  `).bind(user.id).all();

  if (!rawTasks || rawTasks.length === 0) {
    return c.json([]);
  }

  // Calculate project-level group collaboration status and completion percentage
  const jobIds = Array.from(new Set(rawTasks.map((t: any) => t.job_request_id)));
  const progressMap: Record<number, { is_group: boolean; total_staff: number; completed_staff: number; percent: number }> = {};

  for (const jId of jobIds) {
    const taskSample = rawTasks.find((t: any) => t.job_request_id === jId);
    let addData: any = {};
    if (taskSample?.additional_data) {
      try {
        addData = typeof taskSample.additional_data === 'object' ? taskSample.additional_data : JSON.parse(taskSample.additional_data);
      } catch {}
    }

    const assignedStaffIds = taskSample?.assigned_staff_ids
      ? String(taskSample.assigned_staff_ids).split(',').map((id: string) => Number(id.trim())).filter((n: number) => !isNaN(n) && n > 0)
      : [];

    const isInterUnit = Boolean(
      taskSample?.ticket_no?.startsWith('IU') ||
      addData.is_inter_unit ||
      addData.request_type === 'inter_unit'
    );
    const isMultiUnit = Boolean(
      taskSample?.ticket_no?.startsWith('MU') ||
      addData.is_multi_unit ||
      addData.request_type === 'multi_unit'
    );
    const isGroup = isInterUnit || isMultiUnit || assignedStaffIds.length > 1;

    // Get staff who performed STAFF_DONE
    const { results: doneLogs } = await db.prepare(`
      SELECT DISTINCT actor_id FROM workflow_logs 
      WHERE job_request_id = ? AND action = 'STAFF_DONE'
    `).bind(jId).all();

    const doneActorIds = new Set((doneLogs || []).map((l: any) => Number(l.actor_id)));
    const totalStaff = Math.max(assignedStaffIds.length, 1);
    const completedStaff = assignedStaffIds.filter((id: number) => doneActorIds.has(id)).length;

    let percent = 0;
    if (taskSample?.job_status === 'completed') {
      percent = 100;
    } else if (totalStaff > 0) {
      percent = Math.round((completedStaff / totalStaff) * 100);
    }

    const isUserDone = doneActorIds.has(Number(user.id)) || taskSample?.job_status === 'completed';

    progressMap[jId] = {
      is_group: isGroup,
      total_staff: totalStaff,
      completed_staff: completedStaff,
      percent: percent,
      is_user_done: isUserDone,
    };
  }

  const enrichedTasks = await Promise.all(
    rawTasks.map(async (t: any) => {
      const prog = progressMap[t.job_request_id] || {
        is_group: false,
        total_staff: 1,
        completed_staff: 0,
        percent: 0,
        is_user_done: false,
      };

      // Auto-heal: If task is marked 'completed' in DB but the assigned staff NEVER marked their part as completed
      // (and the overall job is not completed), revert job_tasks status to 'in_progress' so state is strictly consistent.
      if (!prog.is_user_done && t.status === 'completed' && t.job_status !== 'completed') {
        await db.prepare("UPDATE job_tasks SET status = 'in_progress', completed_at = NULL WHERE id = ?").bind(t.id).run();
        t.status = 'in_progress';
      }

      const effectiveStatus = prog.is_user_done ? 'completed' : (t.status === 'completed' ? 'in_progress' : t.status);

      return {
        ...t,
        status: effectiveStatus,
        is_user_done: prog.is_user_done,
        is_group: prog.is_group,
        total_staff: prog.total_staff,
        completed_staff: prog.completed_staff,
        progress_percent: prog.percent,
      };
    })
  );

  return c.json(enrichedTasks);
});

// PUT /api/job-requests/tasks/:taskId/status - Update sub-task status
jobRequestsRouter.put('/tasks/:taskId/status', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const taskId = c.req.param('taskId');
  const { status } = await c.req.json();

  if (!['pending', 'in_progress', 'completed'].includes(status)) {
    return c.json({ error: 'Invalid status.' }, 400);
  }

  const completedAt = status === 'completed' ? new Date().toISOString() : null;

  await db.prepare(`
    UPDATE job_tasks SET status = ?, completed_at = ? WHERE id = ?
  `).bind(status, completedAt, taskId).run();

  const task = await db.prepare('SELECT job_request_id, title FROM job_tasks WHERE id = ?').bind(taskId).first<any>();

  if (task) {
    await db.prepare(`
      INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment)
      VALUES (?, 'TASK_STATUS_UPDATED', ?, ?, ?)
    `).bind(task.job_request_id, user.id, user.name, `Updated task "${task.title}" status to ${status}`).run();
  }

  return c.json({ success: true, message: 'Task status updated.' });
});

// Preset Management Endpoints (Get, Delete/Hide, Add)
// Preset Management Endpoints (User-Scoped per Staff/Manager/Admin)
jobRequestsRouter.get('/presets', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const userId = user.id;

  try {
    const hiddenClientsRow = await db.prepare("SELECT value FROM system_settings WHERE key = ?").bind(`preset_hidden_clients_${userId}`).first<{ value: string }>();
    const hiddenProjectsRow = await db.prepare("SELECT value FROM system_settings WHERE key = ?").bind(`preset_hidden_projects_${userId}`).first<{ value: string }>();
    const customClientsRow = await db.prepare("SELECT value FROM system_settings WHERE key = ?").bind(`preset_custom_clients_${userId}`).first<{ value: string }>();
    const customProjectsRow = await db.prepare("SELECT value FROM system_settings WHERE key = ?").bind(`preset_custom_projects_${userId}`).first<{ value: string }>();

    const parseArray = (val?: string): string[] => {
      if (!val) return [];
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) return parsed.filter((item) => typeof item === 'string');
        if (typeof parsed === 'string') return [parsed];
      } catch (e) {}
      return [];
    };

    const hiddenClients = parseArray(hiddenClientsRow?.value);
    const hiddenProjects = parseArray(hiddenProjectsRow?.value);
    const customClients = parseArray(customClientsRow?.value);
    const customProjects = parseArray(customProjectsRow?.value);

    // Only return user's own custom items (do NOT auto-populate system/job_requests data)
    const clients = Array.from(new Set(customClients)).filter((c) => !hiddenClients.includes(c));
    const projects = Array.from(new Set(customProjects)).filter((p) => !hiddenProjects.includes(p));

    return c.json({ clients, projects });
  } catch (err: any) {
    console.error('Error fetching presets:', err);
    return c.json({ clients: [], projects: [] });
  }
});

jobRequestsRouter.post('/presets/delete', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const userId = user.id;
  const { type, value } = await c.req.json();

  if (!type || !value) {
    return c.json({ error: 'Type and value are required.' }, 400);
  }

  const keyName = type === 'client' ? `preset_hidden_clients_${userId}` : `preset_hidden_projects_${userId}`;
  const customKeyName = type === 'client' ? `preset_custom_clients_${userId}` : `preset_custom_projects_${userId}`;

  const parseArray = (val?: string): string[] => {
    if (!val) return [];
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.filter((item) => typeof item === 'string');
      if (typeof parsed === 'string') return [parsed];
    } catch (e) {}
    return [];
  };

  try {
    const existingHidden = await db.prepare('SELECT value FROM system_settings WHERE key = ?').bind(keyName).first<{ value: string }>();
    let hiddenList: string[] = parseArray(existingHidden?.value);
    if (!hiddenList.includes(value)) {
      hiddenList.push(value);
      await db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)').bind(keyName, JSON.stringify(hiddenList)).run();
    }

    const existingCustom = await db.prepare('SELECT value FROM system_settings WHERE key = ?').bind(customKeyName).first<{ value: string }>();
    if (existingCustom?.value) {
      let customList: string[] = parseArray(existingCustom?.value);
      customList = customList.filter((v) => v !== value);
      await db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)').bind(customKeyName, JSON.stringify(customList)).run();
    }

    return c.json({ success: true, message: `Preset ${type} "${value}" deleted for user.` });
  } catch (err: any) {
    console.error('Error deleting preset:', err);
    return c.json({ error: 'Failed to delete preset: ' + err.message }, 500);
  }
});

jobRequestsRouter.post('/presets/add', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const userId = user.id;
  const { type, value } = await c.req.json();

  if (!type || !value || !value.trim()) {
    return c.json({ error: 'Type and value are required.' }, 400);
  }

  const cleanVal = value.trim();
  const keyName = type === 'client' ? `preset_custom_clients_${userId}` : `preset_custom_projects_${userId}`;
  const hiddenKeyName = type === 'client' ? `preset_hidden_clients_${userId}` : `preset_hidden_projects_${userId}`;

  const parseArray = (val?: string): string[] => {
    if (!val) return [];
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.filter((item) => typeof item === 'string');
      if (typeof parsed === 'string') return [parsed];
    } catch (e) {}
    return [];
  };

  try {
    const existingCustom = await db.prepare('SELECT value FROM system_settings WHERE key = ?').bind(keyName).first<{ value: string }>();
    let customList: string[] = parseArray(existingCustom?.value);
    if (!customList.includes(cleanVal)) {
      customList.push(cleanVal);
      await db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)').bind(keyName, JSON.stringify(customList)).run();
    }

    const existingHidden = await db.prepare('SELECT value FROM system_settings WHERE key = ?').bind(hiddenKeyName).first<{ value: string }>();
    if (existingHidden?.value) {
      let hiddenList: string[] = parseArray(existingHidden?.value);
      hiddenList = hiddenList.filter((v) => v !== cleanVal);
      await db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)').bind(hiddenKeyName, JSON.stringify(hiddenList)).run();
    }

    return c.json({ success: true, message: `Preset ${type} "${cleanVal}" added for user.` });
  } catch (err: any) {
    console.error('Error adding preset:', err);
    return c.json({ error: 'Failed to add preset: ' + err.message }, 500);
  }
});

// ==========================================
// UNIT WORKSPACE KANBAN BOARD & COLUMNS APIS
// ==========================================

// Helper to read enabled kanban units from system_settings
const getEnabledKanbanUnits = async (db: D1Database): Promise<string[]> => {
  try {
    const row = await db.prepare("SELECT value FROM system_settings WHERE key = 'kanban_enabled_units'").first<{ value: string }>();
    if (row && row.value) {
      const parsed = JSON.parse(row.value);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return ['Social Media'];
};

const isKanbanUnitName = (u?: string | null, enabledList: string[] = ['Social Media']) => {
  if (!u) return false;
  const s = u.toLowerCase().trim();
  if (s === 'social media' || s === 'socmed' || s.includes('social') || s.includes('socmed')) {
    return true;
  }
  return enabledList.some((item) => item && item.toLowerCase().trim() === s);
};

// GET /api/job-requests/mihub-config-status - Safe MI-HUB integration status for Corporate Event sync UI
jobRequestsRouter.get('/mihub-config-status', async (c) => {
  const db = c.env.DB;
  const settings = await getMiHubSettings(db);
  const check = isMiHubConfigured(settings);
  return c.json({
    enabled: settings.enabled,
    configured: check.ready,
    mode: settings.mode,
    reason: check.reason || null,
    form_url: settings.formUrl,
  });
});

// GET /api/job-requests/kanban-enabled-units - Get list of units that have Kanban enabled (Accessible by all logged-in users)
jobRequestsRouter.get('/kanban-enabled-units', async (c) => {
  const db = c.env.DB;
  const enabledUnits = await getEnabledKanbanUnits(db);
  return c.json({ success: true, enabled_units: enabledUnits });
});

// PUT /api/job-requests/kanban-enabled-units - Update enabled Kanban units (Admin & Director only)
jobRequestsRouter.put('/kanban-enabled-units', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  if (user?.role !== 'admin' && user?.role !== 'director') {
    return c.json({ error: 'Permission denied: Only Admin or Director can configure Kanban unit settings.' }, 403);
  }

  const { enabled_units } = await c.req.json().catch(() => ({}));
  if (!Array.isArray(enabled_units)) {
    return c.json({ error: 'enabled_units must be an array of unit names.' }, 400);
  }

  // Ensure Social Media is always preserved if not explicitly excluded
  const cleanList = Array.from(new Set(enabled_units.filter(Boolean)));
  await db.prepare("INSERT OR REPLACE INTO system_settings (key, value) VALUES ('kanban_enabled_units', ?)")
    .bind(JSON.stringify(cleanList))
    .run();

  return c.json({ success: true, enabled_units: cleanList });
});

// GET /api/job-requests/kanban-columns/:unitName - Get customized Kanban columns for a unit
jobRequestsRouter.get('/kanban-columns/:unitName', async (c) => {
  const db = c.env.DB;
  const unitName = c.req.param('unitName');
  const cleanKey = `kanban_cols_${unitName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  const orderKey = `kanban_order_${unitName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;

  let columns = [
    { id: 'planning', label: 'Planning / Idea', color: 'slate' },
    { id: 'drafting', label: 'Drafting & Design', color: 'indigo' },
    { id: 'review', label: 'Review & Approval', color: 'amber' },
    { id: 'scheduled', label: 'Scheduled', color: 'blue' },
    { id: 'published', label: 'Published / Done', color: 'emerald' },
  ];

  try {
    const row = await db.prepare('SELECT value FROM system_settings WHERE key = ?').bind(cleanKey).first<{ value: string }>();
    if (row && row.value) {
      const parsed = JSON.parse(row.value);
      if (Array.isArray(parsed) && parsed.length > 0) {
        columns = parsed;
      }
    }
  } catch (e) {
    console.error('Error reading kanban columns:', e);
  }

  let stageOrders: Record<string, number[]> = {};
  try {
    const orderRow = await db.prepare('SELECT value FROM system_settings WHERE key = ?').bind(orderKey).first<{ value: string }>();
    if (orderRow && orderRow.value) {
      stageOrders = JSON.parse(orderRow.value);
    }
  } catch (e) {
    console.error('Error reading kanban stage orders:', e);
  }

  return c.json({ success: true, columns, stage_orders: stageOrders });
});

// PUT /api/job-requests/kanban-order/:unitName - Update vertical card orders and stage for whiteboard
jobRequestsRouter.put('/kanban-order/:unitName', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const unitName = c.req.param('unitName');
  const { stage_orders, job_id, stage_id, stage_label } = await c.req.json();

  const enabledUnits = await getEnabledKanbanUnits(db);
  const isEnabledUnit = isKanbanUnitName(unitName, enabledUnits);
  const isUserStaffOfEnabledUnit = isKanbanUnitName(user?.unit, enabledUnits) || (user?.role === 'staff' && isEnabledUnit);
  const isSuperAdmin = user?.role === 'admin' || user?.role === 'director';
  const isHeadOfThisUnit = Boolean(
    user?.is_unit_head && (
      (user?.unit && user.unit.toLowerCase().trim() === unitName.toLowerCase().trim()) ||
      ((user as any)?.managed_units && (user as any).managed_units.some((u: string) => u.toLowerCase().trim() === unitName.toLowerCase().trim()))
    )
  );

  if (!isSuperAdmin && !isHeadOfThisUnit && !isUserStaffOfEnabledUnit) {
    return c.json({ error: 'Permission denied: Cannot reorder whiteboard cards.' }, 403);
  }

  const cleanKey = `kanban_order_${unitName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  if (stage_orders && typeof stage_orders === 'object') {
    await db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)')
      .bind(cleanKey, JSON.stringify(stage_orders))
      .run();
  }

  if (job_id && stage_id) {
    const req = await db.prepare('SELECT * FROM job_requests WHERE id = ?').bind(job_id).first<any>();
    if (req) {
      let addData: any = {};
      try {
        addData = req.additional_data ? JSON.parse(req.additional_data) : {};
      } catch {}
      addData.kanban_stage = stage_id || stage_label;
      addData.kanban_stage_label = stage_label;
      addData.kanban_updated_at = new Date().toISOString();
      addData.kanban_updated_by = user.name || user.email;

      await db.prepare('UPDATE job_requests SET additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .bind(JSON.stringify(addData), job_id)
        .run();

      await db.prepare(`
        INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment)
        VALUES (?, 'KANBAN_STAGE_MOVED', ?, ?, ?)
      `).bind(job_id, user.id, user.name, `Reordered task on whiteboard: stage ${stage_label || stage_id}`).run();
    }
  }

  return c.json({ success: true, stage_orders });
});

// PUT /api/job-requests/kanban-columns/:unitName - Update customized Kanban columns (Head Unit, Manager, Admin, Director only)
jobRequestsRouter.put('/kanban-columns/:unitName', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const unitName = c.req.param('unitName');
  const { columns } = await c.req.json();

  if (!Array.isArray(columns) || columns.length === 0) {
    return c.json({ error: 'Columns must be a non-empty array.' }, 400);
  }

  const isHeadOfThisUnit = Boolean(
    user?.is_unit_head && (
      (user?.unit && user.unit.toLowerCase().trim() === unitName.toLowerCase().trim()) ||
      ((user as any)?.managed_units && (user as any).managed_units.some((u: string) => u.toLowerCase().trim() === unitName.toLowerCase().trim()))
    )
  );
  // Manager and Director can ONLY VIEW. Strictly only Head Unit of this unit (or Admin) can configure columns.
  const isSuperAdmin = user?.role === 'admin';

  if (!isHeadOfThisUnit && !isSuperAdmin) {
    return c.json({ error: 'Permission denied: Only the Head Unit can add, edit, or delete columns.' }, 403);
  }

  const cleanKey = `kanban_cols_${unitName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  await db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)').bind(cleanKey, JSON.stringify(columns)).run();

  return c.json({ success: true, message: 'Kanban columns saved successfully.', columns });
});

// PUT /api/job-requests/:id/kanban-stage - Update stage for a job card on Kanban (Head Unit and Admin only)
jobRequestsRouter.put('/:id/kanban-stage', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const id = c.req.param('id');
  const { stage_id, stage_label, stage_orders, unit_name } = await c.req.json();

  const req = await db.prepare('SELECT * FROM job_requests WHERE id = ?').bind(id).first<any>();
  if (!req) {
    return c.json({ error: 'Job request not found.' }, 404);
  }

  // Permission: Admin, Head Unit of this job's unit, or Staff of enabled unit
  const isSuperAdmin = user?.role === 'admin' || user?.role === 'director';
  const reqUnit = req.unit || '';
  const isHeadOfThisUnit = Boolean(
    user?.is_unit_head && (
      (user?.unit && user.unit.toLowerCase().trim() === reqUnit.toLowerCase().trim()) ||
      ((user as any)?.managed_units && (user as any).managed_units.some((u: string) => u.toLowerCase().trim() === reqUnit.toLowerCase().trim())) ||
      ((user as any)?.managed_unit_ids && req.unit_id && (user as any).managed_unit_ids.includes(req.unit_id))
    )
  );

  const enabledUnits = await getEnabledKanbanUnits(db);
  const isKanbanJob = isKanbanUnitName(reqUnit, enabledUnits) || 
    (req.target_units && isKanbanUnitName(req.target_units, enabledUnits)) ||
    (req.additional_data && (
      req.additional_data.includes('SocMed') || 
      req.additional_data.includes('Social Media') ||
      req.additional_data.toLowerCase().includes('social')
    ));

  const isKanbanStaff = isKanbanUnitName(user?.unit, enabledUnits) || (user?.role === 'staff' && isKanbanJob);

  const canMoveCard = Boolean(isSuperAdmin || isHeadOfThisUnit || (isKanbanJob && isKanbanStaff));

  if (!canMoveCard) {
    return c.json({ error: 'Permission denied: Only the Head Unit or unit staff has permission to move workflow cards.' }, 403);
  }

  let addData: any = {};
  try {
    addData = req.additional_data ? JSON.parse(req.additional_data) : {};
  } catch {}

  addData.kanban_stage = stage_id || stage_label;
  addData.kanban_stage_label = stage_label;
  addData.kanban_updated_at = new Date().toISOString();
  addData.kanban_updated_by = user.name || user.email;

  // IMPORTANT: Kanban is purely a whiteboard. DO NOT change job status.
  // User must manually go into the system to update and complete the project.
  await db.prepare('UPDATE job_requests SET additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .bind(JSON.stringify(addData), id)
    .run();

  if (stage_orders && typeof stage_orders === 'object') {
    const targetUnitName = unit_name || reqUnit;
    const cleanKey = `kanban_order_${targetUnitName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
    await db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)')
      .bind(cleanKey, JSON.stringify(stage_orders))
      .run();
  }

  // Log workflow action
  await db.prepare(`
    INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment)
    VALUES (?, 'KANBAN_STAGE_MOVED', ?, ?, ?)
  `).bind(id, user.id, user.name, `Moved task on whiteboard to stage: ${stage_label || stage_id}`).run();

  return c.json({ success: true, stage: stage_id, status: req.status });
});

// Weekly Automated Reports Endpoint for Staff & Managers
jobRequestsRouter.get('/reports/weekly', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');

  const startDate = c.req.query('start_date');
  const endDate = c.req.query('end_date');
  const unitFilter = c.req.query('unit');
  const staffIdFilter = c.req.query('staff_id');
  const statusFilter = c.req.query('status');

  try {
    // 1. Fetch relevant staff users (Exclude System Admin / admin role since admin does not execute tasks)
    let staffQuery = "SELECT id, name, email, avatar_url, role, unit FROM users WHERE role IN ('staff', 'manager') AND role != 'admin' AND id != 1 AND LOWER(name) NOT LIKE '%admin%'";
    const staffParams: any[] = [];

    if (user.role === 'staff' && !user.is_acting_manager) {
      // Staff only sees themselves
      staffQuery += ' AND id = ?';
      staffParams.push(user.id);
    } else if (user.role === 'manager') {
      const managerDeptId = (user as any)?.managed_department_id || (user as any)?.department_id || (user as any)?.acting_manager_department_id;
      // Manager ONLY sees staff in their department/unit (or themselves)
      if (staffIdFilter && staffIdFilter !== 'all') {
        staffQuery += ' AND id = ?';
        staffParams.push(staffIdFilter);
      } else if (unitFilter && unitFilter !== 'all') {
        staffQuery += ' AND (unit = ? OR unit_id IN (SELECT id FROM units WHERE name = ?))';
        staffParams.push(unitFilter, unitFilter);
      } else if (managerDeptId) {
        staffQuery += ` AND (
          unit_id IN (SELECT id FROM units WHERE department_id = ?)
          OR unit IN (SELECT name FROM units WHERE department_id = ?)
          OR id = ?
        )`;
        staffParams.push(managerDeptId, managerDeptId, user.id);
      } else if (user.unit) {
        staffQuery += ' AND (unit = ? OR id = ?)';
        staffParams.push(user.unit, user.id);
      }
    } else {
      // Admin role
      if (staffIdFilter && staffIdFilter !== 'all') {
        staffQuery += ' AND id = ?';
        staffParams.push(staffIdFilter);
      } else if (unitFilter && unitFilter !== 'all') {
        staffQuery += ' AND unit = ?';
        staffParams.push(unitFilter);
      }
    }

    staffQuery += ' ORDER BY name ASC';
    const { results: staffList } = await db.prepare(staffQuery).bind(...staffParams).all<{
      id: number;
      name: string;
      email: string;
      role: string;
      unit: string;
    }>();

    // 2. Query all job_requests
    const { results: allJobs } = await db.prepare('SELECT r.* FROM job_requests r ORDER BY r.created_at DESC').all<{
      id: number;
      ticket_no: string;
      title: string;
      client_name: string;
      client_email: string;
      status: string;
      current_step_name: string;
      execution_date: string;
      start_date: string;
      deadline: string;
      created_at: string;
      updated_at: string;
      assigned_staff_ids: string;
      additional_data: string;
      work_details: string;
    }>();

    // Helper to format any date string into YYYY-MM-DD
    const normalizeDateStr = (raw?: string): string | null => {
      if (!raw || !raw.trim()) return null;
      const str = raw.trim();
      try {
        const d = new Date(str);
        if (!isNaN(d.getTime())) {
          return d.toISOString().split('T')[0];
        }
      } catch (e) {}

      const sub = str.substring(0, 10);
      if (sub.includes('-')) return sub;
      if (sub.includes('/')) {
        const parts = sub.split('/');
        if (parts.length === 3) {
          const yr = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
          return `${yr}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      }
      return null;
    };

    // 3. Map entries per staff member
    const reportsByStaff = (staffList || []).map((staff) => {
      const staffIdNum = Number(staff.id);
      const staffEmailLower = (staff.email || '').toLowerCase().trim();

      const staffJobs = (allJobs || []).filter((job) => {
        let belongsToStaff = false;

        // Check if assigned_staff_ids includes staff.id
        if (job.assigned_staff_ids) {
          const ids = job.assigned_staff_ids.split(',').map((id) => Number(id.trim())).filter((n) => !isNaN(n));
          if (ids.includes(staffIdNum)) {
            belongsToStaff = true;
          }
        }


        // Check if staff has a specific task in additional_data.staff_tasks
        if (!belongsToStaff && job.additional_data) {
          try {
            const extra = JSON.parse(job.additional_data);
            if (extra.staff_tasks && (extra.staff_tasks[staffIdNum] || extra.staff_tasks[String(staffIdNum)])) {
              belongsToStaff = true;
            }
          } catch (e) {}
        }

        if (!belongsToStaff) return false;

        // Filter by Status if specified
        if (statusFilter && statusFilter !== 'all') {
          if (statusFilter === 'completed' && job.status !== 'completed') return false;
          if (statusFilter === 'staff_processing' && job.status === 'completed') return false;
        }

        // Weekly Date Range Overlap Filter [startDate, endDate]
        if (startDate && endDate) {
          const rawStart = job.execution_date || job.start_date || job.created_at;
          const rawEnd = job.deadline || (job.status === 'completed' ? job.updated_at : null) || rawStart;

          const jobStart = normalizeDateStr(rawStart);
          const jobEnd = normalizeDateStr(rawEnd);

          const minDate = jobStart && jobEnd ? (jobStart < jobEnd ? jobStart : jobEnd) : (jobStart || jobEnd);
          const maxDate = jobStart && jobEnd ? (jobStart > jobEnd ? jobStart : jobEnd) : (jobStart || jobEnd);

          if (minDate && maxDate) {
            // Check if [minDate, maxDate] overlaps with [startDate, endDate]
            return minDate <= endDate && maxDate >= startDate;
          }

          if (jobStart) {
            return jobStart >= startDate && jobStart <= endDate;
          }

          // Default fallback to true if date parsing fails so job is not silently lost
          return true;
        }

        return true;
      });

      const formattedEntries = staffJobs.map((job) => {
        let extraProject = '';
        let extraWorkDetails = '';
        let staffTask = '';

        if (job.additional_data) {
          try {
            const extra = JSON.parse(job.additional_data);
            if (extra.project) extraProject = extra.project;
            if (extra.work_details) extraWorkDetails = extra.work_details;
            if (extra.staff_tasks && extra.staff_tasks[staff.id]) {
              staffTask = extra.staff_tasks[staff.id];
            }
          } catch (e) {}
        }
        if (!extraWorkDetails && job.work_details) extraWorkDetails = job.work_details;

        const projectName = extraProject || job.title;
        // Priority for task text: individual staff task > extra work details > job title
        const taskText = staffTask || extraWorkDetails || job.title;

        // Start Date formatting (e.g. 21/07/26 or YYYY-MM-DD)
        const rawDate = job.execution_date || job.start_date || (job.created_at ? job.created_at.substring(0, 10) : '');
        let formattedStartDate = rawDate;
        if (rawDate && rawDate.includes('-')) {
          const parts = rawDate.substring(0, 10).split('-');
          if (parts.length === 3) {
            formattedStartDate = `${parts[2]}/${parts[1]}/${parts[0].substring(2)}`;
          }
        }

        return {
          id: job.id,
          ticket_no: job.ticket_no,
          staff_name: staff.name,
          client: job.client_name || 'Corporate Comm',
          project: projectName,
          task: taskText,
          title: taskText,
          start_date: formattedStartDate,
          status: job.status === 'completed' ? 'Completed' : 'Staff Processing',
          raw_status: job.status,
        };
      });

      return {
        staff_id: staff.id,
        staff_name: staff.name,
        staff_email: staff.email,
        staff_avatar_url: staff.avatar_url,
        staff_unit: staff.unit,
        entries: formattedEntries,
        total_count: formattedEntries.length,
        completed_count: formattedEntries.filter((e) => e.status === 'Completed').length,
        in_progress_count: formattedEntries.filter((e) => e.status !== 'Completed').length,
      };
    });

    return c.json({
      start_date: startDate,
      end_date: endDate,
      reports: reportsByStaff,
    });
  } catch (err: any) {
    console.error('Error generating weekly report:', err);
    return c.json({ error: 'Failed to generate weekly report: ' + err.message }, 500);
  }
});

// POST /api/job-requests/create-internal - Manager/Admin direct job creation
jobRequestsRouter.post('/create-internal', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');

  if (!['admin', 'manager'].includes(user.role) && !user.is_acting_manager) {
    return c.json({ error: 'Unauthorized. Only Managers or Admins can create internal jobs.' }, 403);
  }

  try {
    const {
      title,
      description,
      client_name,
      client_email,
      client_company,
      client_sector,
      client_division,
      client_department,
      applicant_organization,
      project_name,
      project_id,
      work_nature,
      status,
      unit,
      assigned_staff_ids,
      start_date,
      deadline,
    } = await c.req.json();

    if (!title || !String(title).trim()) {
      return c.json({ error: 'Work title is required.' }, 400);
    }

    const todayStr = new Date().toISOString().split('T')[0];
    if (deadline && String(deadline).trim() < todayStr) {
      return c.json({ error: 'Dateline / Deadline cannot be in the past.' }, 400);
    }
    if (start_date && deadline && String(deadline).trim() < String(start_date).trim()) {
      return c.json({ error: 'Dateline / Deadline cannot be earlier than execution date.' }, 400);
    }

    const isOperational = work_nature === 'operational' || work_nature === 'operational_duty';
    const finalStatus = status === 'completed' ? 'completed' : 'staff_processing';
    const stepName = finalStatus === 'completed' ? 'Completed' : 'Staff Processing';

    const userDeptId = (user as any).managed_department_id || (user as any).department_id || (user as any).acting_manager_department_id || null;

    // Resolve selected assignees
    const rawSelectedIds: number[] = isOperational
      ? [Number(user.id)]
      : (Array.isArray(assigned_staff_ids) && assigned_staff_ids.length > 0
          ? Array.from(new Set(assigned_staff_ids.map((id: any) => Number(id)).filter(Boolean)))
          : [Number(user.id)]);

    // Find units led by selected Head Units (for Creative Output)
    let matchedHeadUnits: Array<{ id: number; name: string; department_id: number | null; head_id: number }> = [];
    if (!isOperational && rawSelectedIds.length > 0) {
      const ph = rawSelectedIds.map(() => '?').join(',');
      const { results: headUnitRows } = await db
        .prepare(`SELECT id, name, department_id, head_id FROM units WHERE head_id IN (${ph}) AND name NOT IN ('Administrator', 'Admin') ORDER BY id ASC`)
        .bind(...rawSelectedIds)
        .all<{ id: number; name: string; department_id: number | null; head_id: number }>();
      matchedHeadUnits = headUnitRows || [];
    }

    const isMultiUnitInternal = !isOperational && matchedHeadUnits.length > 1;
    const numbers = Math.floor(100000 + Math.random() * 900000).toString();
    const ticketNo = (isMultiUnitInternal ? 'MU' : 'INT') + numbers;

    let targetUnit = '';
    let unitId: number | null = null;
    let departmentId: number | null = userDeptId ? Number(userDeptId) : null;

    if (isMultiUnitInternal) {
      targetUnit = matchedHeadUnits.map((u) => u.name).join(', ');
      unitId = matchedHeadUnits[0].id;
      departmentId = departmentId || matchedHeadUnits[0].department_id || null;
    } else if (!isOperational && matchedHeadUnits.length === 1) {
      targetUnit = matchedHeadUnits[0].name;
      unitId = matchedHeadUnits[0].id;
      departmentId = departmentId || matchedHeadUnits[0].department_id || null;
    } else {
      // Operational duty or Manager-only task
      let fallbackUnitName = unit || (user as any).acting_manager_unit || user.unit || '';
      if (!fallbackUnitName && departmentId) {
        const deptFirstUnit = await db
          .prepare(`SELECT id, name FROM units WHERE department_id = ? AND name NOT IN ('Administrator', 'Admin') ORDER BY id ASC LIMIT 1`)
          .bind(departmentId)
          .first<{ id: number; name: string }>();
        if (deptFirstUnit) {
          fallbackUnitName = deptFirstUnit.name;
          unitId = deptFirstUnit.id;
        }
      }
      targetUnit = fallbackUnitName || 'Management';
      if (!unitId && targetUnit) {
        const unitRow = await db
          .prepare('SELECT id, department_id FROM units WHERE name = ?')
          .bind(targetUnit)
          .first<{ id: number; department_id: number | null }>();
        unitId = unitRow?.id || null;
        departmentId = departmentId || unitRow?.department_id || null;
      }
    }

    const assignedStr = rawSelectedIds.join(',');

    // Organization & Client Name resolution
    const resolvedCompany = isOperational ? null : (client_company || applicant_organization?.company || null);
    const resolvedSector = isOperational ? null : (client_sector || applicant_organization?.sector || null);
    const resolvedDivision = isOperational ? null : (client_division || applicant_organization?.division || null);
    const resolvedDept = isOperational ? null : (client_department || applicant_organization?.department || null);

    const derivedOrgClient = resolvedDept
      ? (resolvedCompany ? `${resolvedDept} (${resolvedCompany})` : resolvedDept)
      : (resolvedCompany || '');

    const finalClientName = isOperational
      ? `Operational Duty (${user.name})`
      : (client_name?.trim() || derivedOrgClient || `Management Directive (${user.name})`);

    const fullDescription = `${description || ''}${!isOperational && project_name?.trim() ? `\n\n[PROJECT: ${project_name.trim()}]` : ''}`.trim();

    // Save custom presets for Manager (Client Name & Project)
    if (!isOperational && client_name && client_name.trim()) {
      try {
        const cVal = client_name.trim();
        const customClientsRow = await db.prepare('SELECT value FROM system_settings WHERE key = ?').bind(`preset_custom_clients_${user.id}`).first<{ value: string }>();
        let list: string[] = [];
        if (customClientsRow?.value) {
          try { list = JSON.parse(customClientsRow.value); } catch {}
        }
        if (!list.includes(cVal)) {
          list.push(cVal);
          await db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)').bind(`preset_custom_clients_${user.id}`, JSON.stringify(list)).run();
        }
      } catch (e) {
        console.error('Error updating manager custom clients preset:', e);
      }
    }

    if (!isOperational && project_name && project_name.trim()) {
      try {
        const pVal = project_name.trim();
        const customProjectsRow = await db.prepare('SELECT value FROM system_settings WHERE key = ?').bind(`preset_custom_projects_${user.id}`).first<{ value: string }>();
        let list: string[] = [];
        if (customProjectsRow?.value) {
          try { list = JSON.parse(customProjectsRow.value); } catch {}
        }
        if (!list.includes(pVal)) {
          list.push(pVal);
          await db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)').bind(`preset_custom_projects_${user.id}`, JSON.stringify(list)).run();
        }
      } catch (e) {
        console.error('Error updating manager custom projects preset:', e);
      }
    }

    // Build structured additional_data
    const additionalDataObj: any = {
      is_internal_job: true,
      created_by_id: user.id,
      created_by_name: user.name,
      work_nature: isOperational ? 'operational_duty' : 'deliverable',
    };
    if (isOperational) {
      additionalDataObj.is_operational_duty = true;
    }
    if (resolvedCompany || resolvedDept) {
      additionalDataObj.client_company = resolvedCompany;
      additionalDataObj.client_sector = resolvedSector;
      additionalDataObj.client_division = resolvedDivision;
      additionalDataObj.client_department = resolvedDept;
      additionalDataObj.applicant_organization = {
        company: resolvedCompany,
        sector: resolvedSector,
        division: resolvedDivision,
        department: resolvedDept,
      };
    }

    if (isMultiUnitInternal) {
      const nowIso = new Date().toISOString();
      const unitAssignments: Record<string, any> = {};
      matchedHeadUnits.forEach((u) => {
        unitAssignments[u.name] = {
          status: 'accepted',
          manager_approved: true,
          approved_by: user.name,
          approved_at: nowIso,
          assigned_staff_ids: [u.head_id],
          unit_id: u.id,
        };
      });
      additionalDataObj.is_multi_unit = true;
      additionalDataObj.target_units = matchedHeadUnits.map((u) => u.name);
      additionalDataObj.target_unit_ids = matchedHeadUnits.map((u) => u.id);
      additionalDataObj.unit_assignments = unitAssignments;
    }

    const res = await db
      .prepare(
        `INSERT INTO job_requests (ticket_no, client_name, client_email, title, description, unit, unit_id, department_id, status, current_step_name, assigned_staff_ids, start_date, deadline, project_id, additional_data, created_at, updated_at) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
      )
      .bind(
        ticketNo,
        finalClientName,
        client_email?.trim() || user.email || 'internal@cdi.app',
        String(title).trim(),
        fullDescription,
        targetUnit,
        unitId,
        departmentId,
        finalStatus,
        stepName,
        assignedStr,
        start_date || todayStr,
        deadline || start_date || todayStr,
        !isOperational && project_id ? Number(project_id) : null,
        JSON.stringify(additionalDataObj)
      )
      .run();

    const requestId = res.meta.last_row_id as number;

    let staffNamesStr = user.name;
    let staffUsersToNotify: Array<{ id: number; name: string; email: string; unit?: string }> = [];
    if (rawSelectedIds.length > 0) {
      const placeholders = rawSelectedIds.map(() => '?').join(',');
      const { results: staffUsers } = await db
        .prepare(`SELECT id, name, email, unit FROM users WHERE id IN (${placeholders})`)
        .bind(...rawSelectedIds)
        .all<{ id: number; name: string; email: string; unit?: string }>();
      if (staffUsers && staffUsers.length > 0) {
        staffNamesStr = staffUsers.map((u) => u.name).join(', ');
        staffUsersToNotify = staffUsers.filter((u) => Number(u.id) !== Number(user.id) && Boolean(u.email));
      }
    }

    await db
      .prepare(
        `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
         VALUES (?, 'INTERNAL_CREATE', ?, ?, 'Management Directive', ?, ?)`
      )
      .bind(
        requestId,
        user.id,
        user.name,
        stepName,
        isOperational
          ? `Recorded operational / official duty "${String(title).trim()}"`
          : `Created internal job "${String(title).trim()}" for ${targetUnit}. Assigned: ${staffNamesStr}`
      )
      .run();

    // Send email notification to assigned Head Units / Staff (excluding creator)
    if (staffUsersToNotify.length > 0 && finalStatus !== 'completed') {
      const origin = new URL(c.req.url).origin;
      const actorRoleLabel = user.is_unit_head && user.role !== 'manager' && user.role !== 'admin' ? 'unit_head' : user.role;
      for (const sUser of staffUsersToNotify) {
        try {
          await notifyStaffAssignment({
            staffEmail: sUser.email,
            staffName: sUser.name,
            ticketNo,
            jobId: requestId,
            title: String(title).trim(),
            unit: sUser.unit || targetUnit,
            clientName: finalClientName,
            actorName: user.name,
            actorRole: actorRoleLabel,
            startDate: start_date || todayStr,
            deadline: deadline || start_date || todayStr,
            comment: description?.trim() || 'You have been assigned to this Internal Job Request.',
            origin,
            env: c.env as unknown as MailerEnv,
          });
        } catch (emailErr) {
          console.error('Failed to send internal job assignment email to', sUser.email, emailErr);
        }
      }
    }

    if (finalStatus === 'completed') {
      await db
        .prepare(
          `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
           VALUES (?, 'STAFF_DONE', ?, ?, 'Staff Processing', 'Completed', 'Completed internal job record')`
        )
        .bind(requestId, user.id, user.name)
        .run();
    }

    return c.json({
      success: true,
      message: 'Internal job created successfully.',
      ticket_no: ticketNo,
      id: requestId,
    });
  } catch (err: any) {
    console.error('Error in /create-internal handler:', err);
    return c.json({ error: err?.message || 'Failed to create internal job.' }, 500);
  }
});

// POST /api/job-requests/self-initiated - Self-Initiated Staff Task Logging
jobRequestsRouter.post('/self-initiated', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');

  try {
    const {
      title,
      description,
      client_name,
      client_company,
      client_sector,
      client_division,
      client_department,
      applicant_organization,
      project_name,
      status,
      start_date,
      deadline,
      project_id,
      custom_fields_data,
      assigned_staff_ids,
      assigned_staff_id,
    } = await c.req.json();

    if (!title || !title.trim()) {
      return c.json({ error: 'Work title is required.' }, 400);
    }

    let targetUnit = user.acting_manager_unit || user.unit;
    if (!targetUnit && Array.isArray(assigned_staff_ids) && assigned_staff_ids.length > 0) {
      const firstStaffRow = await db.prepare('SELECT unit FROM users WHERE id = ?').bind(Number(assigned_staff_ids[0])).first<{ unit: string }>();
      if (firstStaffRow?.unit) {
        targetUnit = firstStaffRow.unit;
      }
    }
    if (!targetUnit) {
      const managedUnits: string[] = (user as any).managed_units || [];
      targetUnit = managedUnits[0] || 'Graphic';
    }

    const numbers = Math.floor(100000 + Math.random() * 900000).toString();
    const ticketNo = 'SELF' + numbers;

    const unitRow = await db
      .prepare('SELECT id, department_id FROM units WHERE name = ?')
      .bind(targetUnit)
      .first<{ id: number; department_id: number | null }>();
    const unitId = unitRow?.id || null;
    const departmentId = unitRow?.department_id || null;

    const finalStatus = status === 'completed' ? 'completed' : 'staff_processing';
    const stepName = finalStatus === 'completed' ? 'Completed' : 'Staff Processing';
    let assignedStr = user.id.toString();
    if (user.is_unit_head || ['admin', 'manager'].includes(user.role) || user.is_acting_manager) {
      if (Array.isArray(assigned_staff_ids) && assigned_staff_ids.length > 0) {
        assignedStr = assigned_staff_ids.map((id: any) => String(id).trim()).filter(Boolean).join(',');
      } else if (assigned_staff_id) {
        assignedStr = assigned_staff_id.toString();
      }
    }

    const resolvedCompany = client_company || applicant_organization?.company || null;
    const resolvedSector = client_sector || applicant_organization?.sector || null;
    const resolvedDivision = client_division || applicant_organization?.division || null;
    const resolvedDept = client_department || applicant_organization?.department || null;

    const derivedOrgClient = resolvedDept
      ? (resolvedCompany ? `${resolvedDept} (${resolvedCompany})` : resolvedDept)
      : (resolvedCompany || '');

    const isMultipleOrOther = assignedStr !== user.id.toString();
    const clientNameVal = client_name?.trim() || derivedOrgClient || (isMultipleOrOther ? `Direct Unit Task (${user.name})` : `Self-Initiated (${user.name})`);
    const fullDescription = `${description || ''}${project_name ? `\n\n[PROJECT: ${project_name}]` : ''}`.trim();

    // Save typed client_name & project_name to user's custom presets if provided
    if (client_name && client_name.trim()) {
      try {
        const cVal = client_name.trim();
        const customClientsRow = await db.prepare("SELECT value FROM system_settings WHERE key = ?").bind(`preset_custom_clients_${user.id}`).first<{ value: string }>();
        let list: string[] = [];
        if (customClientsRow?.value) {
          try { list = JSON.parse(customClientsRow.value); } catch (e) {}
        }
        if (!list.includes(cVal)) {
          list.push(cVal);
          await db.prepare(`
            INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)
          `).bind(`preset_custom_clients_${user.id}`, JSON.stringify(list)).run();
        }
      } catch (e) {
        console.error('Error updating custom clients preset:', e);
      }
    }

    if (project_name && project_name.trim()) {
      try {
        const pVal = project_name.trim();
        const customProjectsRow = await db.prepare("SELECT value FROM system_settings WHERE key = ?").bind(`preset_custom_projects_${user.id}`).first<{ value: string }>();
        let list: string[] = [];
        if (customProjectsRow?.value) {
          try { list = JSON.parse(customProjectsRow.value); } catch (e) {}
        }
        if (!list.includes(pVal)) {
          list.push(pVal);
          await db.prepare(`
            INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)
          `).bind(`preset_custom_projects_${user.id}`, JSON.stringify(list)).run();
        }
      } catch (e) {
        console.error('Error updating custom projects preset:', e);
      }
    }

    let additionalDataObj: any = {
      is_direct_task: true,
      created_by_id: user.id,
      created_by_name: user.name,
    };
    if (custom_fields_data && typeof custom_fields_data === 'object' && Object.keys(custom_fields_data).length > 0) {
      additionalDataObj = {
        ...additionalDataObj,
        ...custom_fields_data,
        custom_fields: custom_fields_data,
      };
    }
    if (resolvedCompany || resolvedDept) {
      additionalDataObj.client_company = resolvedCompany;
      additionalDataObj.client_sector = resolvedSector;
      additionalDataObj.client_division = resolvedDivision;
      additionalDataObj.client_department = resolvedDept;
      additionalDataObj.applicant_organization = {
        company: resolvedCompany,
        sector: resolvedSector,
        division: resolvedDivision,
        department: resolvedDept,
      };
    }
    const additionalDataStr = JSON.stringify(additionalDataObj);

    const res = await db
      .prepare(
        `INSERT INTO job_requests (ticket_no, client_name, client_email, title, description, unit, unit_id, department_id, status, current_step_name, assigned_staff_ids, start_date, deadline, project_id, additional_data, created_at, updated_at) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
      )
      .bind(
        ticketNo,
        clientNameVal,
        user.email || 'staff@cdi.app',
        title.trim(),
        fullDescription,
        targetUnit,
        unitId,
        departmentId,
        finalStatus,
        stepName,
        assignedStr,
        start_date || new Date().toISOString().split('T')[0],
        deadline || null,
        project_id ? Number(project_id) : null,
        additionalDataStr
      )
      .run();

    const requestId = res.meta.last_row_id as number;

    await db
      .prepare(
        `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
         VALUES (?, 'SELF_TASK_CREATED', ?, ?, 'Staff Initiative', ?, ?)`
      )
      .bind(requestId, user.id, user.name, stepName, `Self-initiated task created for client "${clientNameVal}"`).run();

    // Notify any other assigned colleagues (excluding creator) when status is active
    if (finalStatus !== 'completed' && assignedStr) {
      try {
        const otherStaffIds = assignedStr
          .split(',')
          .map((id: string) => Number(id.trim()))
          .filter((n: number) => !isNaN(n) && n > 0 && n !== Number(user.id));

        if (otherStaffIds.length > 0) {
          const placeholders = otherStaffIds.map(() => '?').join(',');
          const { results: otherUsers } = await db
            .prepare(`SELECT id, name, email, unit FROM users WHERE id IN (${placeholders})`)
            .bind(...otherStaffIds)
            .all<{ id: number; name: string; email: string; unit?: string }>();

          const origin = new URL(c.req.url).origin;
          const actorRoleLabel = user.is_unit_head && user.role !== 'manager' && user.role !== 'admin' ? 'unit_head' : user.role;
          for (const sUser of otherUsers || []) {
            if (!sUser.email) continue;
            await notifyStaffAssignment({
              staffEmail: sUser.email,
              staffName: sUser.name,
              ticketNo,
              jobId: requestId,
              title: title.trim(),
              unit: sUser.unit || targetUnit,
              clientName: clientNameVal,
              actorName: user.name,
              actorRole: actorRoleLabel,
              startDate: start_date || new Date().toISOString().split('T')[0],
              deadline: deadline || undefined,
              comment: description?.trim() || 'You have been assigned to this task.',
              origin,
              env: c.env as unknown as MailerEnv,
            });
          }
        }
      } catch (emailErr) {
        console.error('Failed to send direct task assignment email:', emailErr);
      }
    }

    if (finalStatus === 'completed') {
      const staffIdList = assignedStr.split(',').map((id: string) => Number(id.trim())).filter(Boolean);
      for (const targetStaffId of staffIdList) {
        try {
          await db
            .prepare(
              `INSERT INTO staff_reports (job_request_id, staff_id, report_text)
               VALUES (?, ?, ?)`
            )
            .bind(requestId, targetStaffId, `Direct task "${title.trim()}" completed. ${description || ''}`).run();
        } catch (e) {
          console.error('Error inserting staff_reports:', e);
        }
      }

      await db
        .prepare(
          `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
           VALUES (?, 'STAFF_DONE', ?, ?, 'Staff Processing', 'Completed', 'Completed self-initiated task')`
        )
        .bind(requestId, user.id, user.name).run();
    }

    return c.json({
      success: true,
      message: 'Self-initiated task recorded successfully.',
      request_id: requestId,
      ticket_no: ticketNo,
    });
  } catch (err: any) {
    console.error('Error in /self-initiated handler:', err);
    return c.json({ error: err.message || 'Failed to record self-initiated task.' }, 500);
  }
});

// POST /api/job-requests/inter-unit - Unit Head direct Inter-Unit Job Request
jobRequestsRouter.post('/inter-unit', async (c) => {
  try {
    const db = c.env.DB;
    const user = c.get('user');

    if (!user.is_unit_head && !['admin', 'manager'].includes(user.role) && !user.is_acting_manager) {
      return c.json({ error: 'Unauthorized. Only Unit Heads, Managers, or Admins can submit Inter-Unit requests.' }, 403);
    }

    const {
      title,
      description,
      client_name,
      client_company,
      client_sector,
      client_division,
      client_department,
      applicant_organization,
      target_unit,
      target_units,
      priority,
      start_date,
      deadline,
      origin_staff_id,
      parent_job_id,
      parent_ticket_no,
      project_id,
    } = await c.req.json();

    if (!title || !title.trim()) {
      return c.json({ error: 'Title is required.' }, 400);
    }

    const todayStr = new Date().toISOString().split('T')[0];
    if (deadline && String(deadline).trim() < todayStr) {
      return c.json({ error: 'Target deadline cannot be in the past.' }, 400);
    }
    if (start_date && deadline && String(deadline).trim() < String(start_date).trim()) {
      return c.json({ error: 'Target deadline cannot be earlier than start date.' }, 400);
    }

    const requestedUnitsList: string[] = Array.isArray(target_units) && target_units.length > 0
      ? target_units.map((u: string) => u.trim()).filter(Boolean)
      : (target_unit && target_unit.trim() ? [target_unit.trim()] : []);

    if (requestedUnitsList.length === 0) {
      return c.json({ error: 'At least one target unit is required.' }, 400);
    }

    // Lookup all target units and their designated heads
    const targetUnitRows: any[] = [];
    const unitAssignments: { [unitName: string]: { unit_id: number; head_id: number | null; head_name: string | null; status: string; assigned_staff_ids: number[] } } = {};

    for (const uName of requestedUnitsList) {
      const uRow = await db
        .prepare(`
          SELECT u.id, u.department_id, u.name, u.head_id, h.name as head_name, h.email as head_email
          FROM units u
          LEFT JOIN users h ON h.id = u.head_id
          WHERE u.name = ? OR CAST(u.id AS TEXT) = ?
        `)
        .bind(uName, uName)
        .first<any>();

      if (uRow) {
        targetUnitRows.push(uRow);
        unitAssignments[uRow.name] = {
          unit_id: uRow.id,
          head_id: uRow.head_id || null,
          head_name: uRow.head_name || null,
          status: 'pending',
          assigned_staff_ids: [],
        };
      }
    }

    if (targetUnitRows.length === 0) {
      return c.json({ error: 'None of the selected target units were found.' }, 400);
    }

    // Primary unit row for base table columns
    const primaryUnitRow = targetUnitRows[0];
    const targetUnitNames = targetUnitRows.map(u => u.name);
    const targetUnitIds = targetUnitRows.map(u => u.id);

    // Validate origin staff (Mandatory: originating department/unit assigned staff)
    if (!origin_staff_id) {
      return c.json({ error: 'Assigned staff from your department/unit is mandatory.' }, 400);
    }

    const originStaffRow = await db
      .prepare('SELECT id, name, email, unit, unit_id FROM users WHERE id = ?')
      .bind(Number(origin_staff_id))
      .first<{ id: number; name: string; email?: string; unit: string; unit_id: number }>();

    if (!originStaffRow) {
      return c.json({ error: 'Selected assigned staff member from your department/unit was not found.' }, 400);
    }

    const originStaffName = originStaffRow.name;
    const originStaffUnit = originStaffRow.unit || '';
    const originStaffUnitId = originStaffRow.unit_id || null;
    const initialAssignedStaffIds = String(originStaffRow.id);

    const requesterUnitName = user.unit || originStaffUnit || (user.role === 'manager' ? (user.department_name || 'Design Department') : 'Origin Unit');
    const requesterUnitIdVal = user.unit_id || originStaffUnitId || null;

    // Register originating unit in unitAssignments as accepted with assigned origin staff
    if (requesterUnitName) {
      unitAssignments[requesterUnitName] = {
        unit_id: requesterUnitIdVal || 0,
        head_id: user.id,
        head_name: user.name,
        status: 'accepted',
        routing_target: 'head_unit',
        manager_approved: true,
        assigned_staff_ids: [originStaffRow.id],
      };
    }

    const staffTasks: { [userId: number]: string } = {};
    staffTasks[originStaffRow.id] = title.trim();

    const numbers = Math.floor(100000 + Math.random() * 900000).toString();
    const ticketNo = 'IU' + numbers;

    const resolvedCompany = client_company || applicant_organization?.company || null;
    const resolvedSector = client_sector || applicant_organization?.sector || null;
    const resolvedDivision = client_division || applicant_organization?.division || null;
    const resolvedDept = client_department || applicant_organization?.department || null;

    if (client_name && client_name.trim()) {
      try {
        const cVal = client_name.trim();
        const customClientsRow = await db.prepare('SELECT value FROM system_settings WHERE key = ?').bind(`preset_custom_clients_${user.id}`).first<{ value: string }>();
        let list: string[] = [];
        if (customClientsRow?.value) {
          try { list = JSON.parse(customClientsRow.value); } catch {}
        }
        if (!list.includes(cVal)) {
          list.push(cVal);
          await db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)').bind(`preset_custom_clients_${user.id}`, JSON.stringify(list)).run();
        }
      } catch (e) {
        console.error('Error updating inter-unit custom clients preset:', e);
      }
    }

    const additionalDataObj: any = {
      is_inter_unit: true,
      request_type: 'inter_unit',
      target_units: targetUnitNames,
      target_unit_ids: targetUnitIds,
      unit_assignments: unitAssignments,
      requester_id: user.id,
      requester_name: user.name,
      requester_role: user.role,
      requester_unit: requesterUnitName,
      requester_unit_id: requesterUnitIdVal,
      origin_staff_id: originStaffRow.id,
      origin_staff_name: originStaffName,
      origin_staff_unit: originStaffUnit || requesterUnitName,
      staff_tasks: staffTasks,
      priority: priority || 'normal',
      parent_job_id: parent_job_id || null,
      parent_ticket_no: parent_ticket_no || null,
    };

    if (resolvedCompany || resolvedDept) {
      additionalDataObj.client_company = resolvedCompany;
      additionalDataObj.client_sector = resolvedSector;
      additionalDataObj.client_division = resolvedDivision;
      additionalDataObj.client_department = resolvedDept;
      additionalDataObj.applicant_organization = {
        company: resolvedCompany,
        sector: resolvedSector,
        division: resolvedDivision,
        department: resolvedDept,
      };
    }

    const additionalData = JSON.stringify(additionalDataObj);

    const clientRoleDisplay = user.role === 'manager' ? 'Manager' : user.role === 'admin' ? 'Admin' : 'Unit Head';
    const derivedOrgClient = resolvedDept
      ? (resolvedCompany ? `${resolvedDept} (${resolvedCompany})` : resolvedDept)
      : (resolvedCompany || '');
    const clientName = client_name?.trim() || derivedOrgClient || `${user.name} (${user.unit || clientRoleDisplay})`;

    const res = await db
      .prepare(
        `INSERT INTO job_requests (
          ticket_no, client_name, client_email, title, description,
          unit, unit_id, department_id, status, current_step_name,
          assigned_staff_ids, start_date, deadline, project_id, additional_data, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manager_approval', 'Unit Head Review & Acceptance', ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
      )
      .bind(
        ticketNo,
        clientName,
        user.email,
        title.trim(),
        description || '',
        primaryUnitRow.name,
        primaryUnitRow.id,
        primaryUnitRow.department_id || null,
        initialAssignedStaffIds,
        start_date || new Date().toISOString().split('T')[0],
        deadline || null,
        project_id ? Number(project_id) : null,
        additionalData
      )
      .run();

    const requestId = res.meta.last_row_id as number;

    // Create initial task in job_tasks table for assigned origin staff
    await db
      .prepare(
        `INSERT INTO job_tasks (job_request_id, title, assigned_to_user_id, assigned_by_user_id, status)
         VALUES (?, ?, ?, ?, 'pending')`
      )
      .bind(requestId, title.trim(), originStaffRow.id, user.id)
      .run();

    const origin = new URL(c.req.url).origin;

    // 1. Notify origin staff by email (skip if creator assigned themselves)
    if (originStaffRow.email && Number(originStaffRow.id) !== Number(user.id)) {
      try {
        await notifyStaffAssignment({
          staffEmail: originStaffRow.email,
          staffName: originStaffRow.name,
          ticketNo,
          jobId: requestId,
          title: title.trim(),
          unit: requesterUnitName,
          clientName,
          actorName: user.name,
          actorRole: user.is_unit_head && user.role !== 'manager' && user.role !== 'admin' ? 'unit_head' : user.role,
          startDate: start_date || new Date().toISOString().split('T')[0],
          deadline: deadline || undefined,
          comment: `You have been assigned as the originating department specialist for this Inter-Unit collaboration.`,
          origin,
          env: c.env as unknown as MailerEnv,
        });
      } catch (emailErr) {
        console.error('Failed to dispatch origin staff notification email:', emailErr);
      }
    }

    // 2. Notify Target Unit Head(s) by email (deduplicated by email)
    try {
      const targetHeadsByEmail = new Map<string, { name: string; email: string; units: string[] }>();
      for (const uRow of targetUnitRows) {
        if (!uRow.head_email) continue;
        const emailKey = String(uRow.head_email).toLowerCase().trim();
        if (!targetHeadsByEmail.has(emailKey)) {
          targetHeadsByEmail.set(emailKey, {
            name: uRow.head_name || 'Unit Head',
            email: uRow.head_email,
            units: [uRow.name],
          });
        } else {
          const entry = targetHeadsByEmail.get(emailKey)!;
          if (!entry.units.includes(uRow.name)) entry.units.push(uRow.name);
        }
      }

      const detailUrl = `${origin}/portal/job-requests/${requestId}`;
      for (const head of targetHeadsByEmail.values()) {
        const unitsLabel = head.units.join(', ');
        const htmlBody = `
          <!DOCTYPE html>
          <html>
          <head><meta charset="utf-8"><title>Inter-Unit Job Request</title></head>
          <body style="margin:0; padding:0; background-color:#f8fafc; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;">
            <div style="display:none; max-height:0px; overflow:hidden;">
              New Inter-Unit Job Request #${ticketNo} from ${user.name} for ${unitsLabel}.
            </div>
            <div style="max-width: 580px; margin: 20px auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 20px; background-color: #ffffff;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
                <tr>
                  <td bgcolor="#4338ca" style="background-color: #4338ca; background-image: linear-gradient(135deg, #3730a3, #4f46e5); padding: 28px; text-align: center; border-radius: 16px;">
                    <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 900; letter-spacing: -0.5px;">INTER-UNIT JOB REQUEST</h1>
                    <p style="color: #e0e7ff; margin: 6px 0 0 0; font-size: 12px; font-weight: 600;">Target Unit: ${unitsLabel}</p>
                  </td>
                </tr>
              </table>
              <div style="padding: 24px 8px; text-align: left; color: #1e293b;">
                <p style="font-size: 14px; color: #475569;">Hello <strong>${head.name}</strong>,</p>
                <p style="font-size: 14px; color: #475569; line-height: 1.6;">
                  <strong>${user.name}</strong> (${requesterUnitName}) has submitted an Inter-Unit collaboration request for <strong>${unitsLabel}</strong>. Please review and assign your team member(s).
                </p>
                <div style="background-color: #eef2ff; border-left: 4px solid #4f46e5; padding: 16px; border-radius: 12px; margin: 20px 0;">
                  <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Ticket Number:</strong> <span style="color: #4338ca; font-weight: 800;">#${ticketNo}</span></p>
                  <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Project Title:</strong> ${title.trim()}</p>
                  <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Origin Specialist:</strong> ${originStaffName} (${requesterUnitName})</p>
                  <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Target Unit(s):</strong> ${unitsLabel}</p>
                  ${deadline ? `<p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Target Deadline:</strong> <span style="color: #dc2626; font-weight: 700;">${deadline}</span></p>` : ''}
                  ${description?.trim() ? `<p style="margin: 6px 0 0 0; font-size: 13px; color: #312e81;"><strong>Requirements:</strong> ${description.trim()}</p>` : ''}
                </div>
                <div style="text-align: center; margin: 28px 0;">
                  <a href="${detailUrl}" style="background-color: #4f46e5; color: #ffffff; padding: 14px 28px; text-decoration: none; font-weight: 800; font-size: 14px; border-radius: 12px; display: inline-block;">
                    Review &amp; Assign Staff &rarr;
                  </a>
                </div>
                <hr style="border: 0; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
                <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">Official System Notification — CCI Request Portal</p>
              </div>
            </div>
          </body>
          </html>
        `;

        await sendGmail({
          to: head.email,
          subject: `[INTER-UNIT REQUEST] #${ticketNo} - ${title.trim()} (${unitsLabel})`,
          html: htmlBody,
          env: c.env as unknown as MailerEnv,
        });
      }
    } catch (headEmailErr) {
      console.error('Failed to dispatch Inter-Unit Target Unit Head email:', headEmailErr);
    }

    await db
      .prepare(
        `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
         VALUES (?, 'INTER_UNIT_REQUEST', ?, ?, 'Direct Request', 'Unit Head Review & Acceptance', ?)`
      )
      .bind(
        requestId,
        user.id,
        user.name,
        `Submitted Inter-Unit Job Request from ${user.unit || 'Unit Head'} to ${targetUnitNames.join(', ')}. Assigned Origin Specialist: ${originStaffName}. Priority: ${(priority || 'normal').toUpperCase()}`
      )
      .run();

    return c.json({
      success: true,
      message: 'Inter-Unit request submitted successfully.',
      ticket_no: ticketNo,
      id: requestId,
    });
  } catch (err: any) {
    console.error('Error in /inter-unit:', err);
    return c.json({ error: 'Failed to create inter-unit request: ' + (err?.message || String(err)) }, 500);
  }
});

// GET /api/job-requests/:id - Single job request detail
jobRequestsRouter.get('/:id', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');

  const request = await findJobRequest(db, idParam);
  if (!request) {
    return c.json({ error: 'Job request not found' }, 404);
  }

  const realId = request.id;

  // Strict Department & Unit Isolation Check (Admin & Director have global oversight; Managers are scoped to their department's units; Staff/Unit Heads to their own unit(s))
  if (user && !['admin', 'director', 'client'].includes(user.role)) {
    const isManagerScope = user.role === 'manager' || Boolean(user.is_acting_manager);

    const isAssigned = Boolean(
      request.assigned_staff_ids &&
        request.assigned_staff_ids
          .split(',')
          .map((sid: string) => Number(sid.trim()))
          .includes(Number(user.id))
    );

    if (!isManagerScope && !user.is_unit_head && request.status === 'manager_approval' && !isAssigned) {
      return c.json(
        { error: 'Access denied. This request is currently under review and staff has not been assigned yet.' },
        403
      );
    }

    // Collect all units & departments this user belongs to, heads, or manages
    const userUnitNames = new Set<string>();
    const userUnitIds = new Set<number>();
    const userDeptIds = new Set<number>();

    if (user.unit) userUnitNames.add(String(user.unit).toLowerCase().trim());
    if ((user as any).acting_manager_unit) {
      userUnitNames.add(String((user as any).acting_manager_unit).toLowerCase().trim());
    }
    if ((user as any).unit_id) userUnitIds.add(Number((user as any).unit_id));
    if ((user as any).department_id) userDeptIds.add(Number((user as any).department_id));

    let isUnitHeadScope = Boolean(user.is_unit_head);

    try {
      // Headed units (supports multi-unit heads like Graphic + Web)
      const { results: headedRows } = await db
        .prepare('SELECT id, name, department_id FROM units WHERE head_id = ?')
        .bind(user.id)
        .all<{ id: number; name: string; department_id: number | null }>();
      if ((headedRows || []).length > 0) {
        isUnitHeadScope = true;
      }
      (headedRows || []).forEach((u) => {
        if (u.id) userUnitIds.add(Number(u.id));
        if (u.name) userUnitNames.add(String(u.name).toLowerCase().trim());
      });

      // For Department Managers & Acting Managers: include all units under their managed department(s)
      if (isManagerScope) {
        const { results: managedDepts } = await db
          .prepare('SELECT id FROM departments WHERE manager_id = ?')
          .bind(user.id)
          .all<{ id: number }>();
        (managedDepts || []).forEach((d) => {
          if (d.id) userDeptIds.add(Number(d.id));
        });

        // Also check active delegations if acting manager
        if (user.is_acting_manager) {
          const { results: delegRows } = await db
            .prepare(`
              SELECT d.unit_id, m.department_id as mgr_dept_id
              FROM delegations d
              LEFT JOIN users m ON d.manager_id = m.id
              WHERE d.delegate_id = ? AND d.status = 'active'
            `)
            .bind(user.id)
            .all<{ unit_id: number | null; mgr_dept_id: number | null }>();
          (delegRows || []).forEach((dr) => {
            if (dr.unit_id) userUnitIds.add(Number(dr.unit_id));
            if (dr.mgr_dept_id) userDeptIds.add(Number(dr.mgr_dept_id));
          });
        }

        if (userDeptIds.size > 0) {
          const deptList = Array.from(userDeptIds);
          const { results: deptUnits } = await db
            .prepare(`SELECT id, name FROM units WHERE department_id IN (${deptList.map(() => '?').join(',')})`)
            .bind(...deptList)
            .all<{ id: number; name: string }>();
          (deptUnits || []).forEach((u) => {
            if (u.id) userUnitIds.add(Number(u.id));
            if (u.name) userUnitNames.add(String(u.name).toLowerCase().trim());
          });
        }
      }
    } catch {
      // Ignore lookup fallback
    }

    const matchesUserScope = (uName?: string | null, uId?: number | null, dId?: number | null) => {
      if (isManagerScope && dId && userDeptIds.has(Number(dId))) return true;
      if (uId && userUnitIds.has(Number(uId))) return true;
      if (uName && userUnitNames.has(String(uName).toLowerCase().trim())) return true;
      return false;
    };

    // Parse additional_data to check multi-unit / inter-unit / cross-unit assistance involvement
    let parsedAddData: any = {};
    try {
      if (typeof request.additional_data === 'string' && request.additional_data.trim()) {
        parsedAddData = JSON.parse(request.additional_data);
      } else if (request.additional_data && typeof request.additional_data === 'object') {
        parsedAddData = request.additional_data;
      }
    } catch {
      parsedAddData = {};
    }

    let isRelatedUnit = matchesUserScope(request.unit, request.unit_id, request.department_id);

    // Check Inter-Unit origin unit
    if (!isRelatedUnit && parsedAddData?.requester_unit) {
      if (matchesUserScope(parsedAddData.requester_unit, parsedAddData.requester_unit_id, parsedAddData.origin_department_id)) {
        isRelatedUnit = true;
      }
    }

    // Check Multi-Unit / Inter-Unit unit_assignments
    if (!isRelatedUnit && parsedAddData?.unit_assignments && typeof parsedAddData.unit_assignments === 'object') {
      for (const [k, v] of Object.entries<any>(parsedAddData.unit_assignments)) {
        if (matchesUserScope(k, v?.unit_id, v?.department_id) || matchesUserScope(v?.unit_name, v?.unit_id, v?.department_id)) {
          isRelatedUnit = true;
          break;
        }
        if (Array.isArray(v?.assigned_staff_ids) && v.assigned_staff_ids.map(Number).includes(Number(user.id))) {
          isRelatedUnit = true;
          break;
        }
      }
    }

    // Check Cross-Unit Assistance requests
    if (!isRelatedUnit && Array.isArray(parsedAddData?.assistance_requests)) {
      for (const ar of parsedAddData.assistance_requests) {
        if (
          Number(ar?.requester_id) === Number(user.id) ||
          Number(ar?.assigned_staff_id) === Number(user.id) ||
          matchesUserScope(ar?.target_unit, ar?.target_unit_id, null)
        ) {
          isRelatedUnit = true;
          break;
        }
      }
    }

    // Check Multi-Unit comma-separated unit names
    if (!isRelatedUnit && request.unit && String(request.unit).includes(',')) {
      const parts = String(request.unit).split(',').map((p: string) => p.trim());
      if (parts.some((p: string) => matchesUserScope(p, null, null))) {
        isRelatedUnit = true;
      }
    }

    // For regular staff (not Manager/Acting Manager and not Unit Head): must be explicitly assigned (Rule 4)
    if (!isManagerScope && !isUnitHeadScope) {
      let isExplicitlyAssigned = isAssigned;
      if (!isExplicitlyAssigned && parsedAddData?.unit_assignments && typeof parsedAddData.unit_assignments === 'object') {
        for (const v of Object.values<any>(parsedAddData.unit_assignments)) {
          if (Array.isArray(v?.assigned_staff_ids) && v.assigned_staff_ids.map(Number).includes(Number(user.id))) {
            isExplicitlyAssigned = true;
            break;
          }
        }
      }
      if (!isExplicitlyAssigned && Array.isArray(parsedAddData?.assistance_requests)) {
        for (const ar of parsedAddData.assistance_requests) {
          if (Number(ar?.requester_id) === Number(user.id) || Number(ar?.assigned_staff_id) === Number(user.id)) {
            isExplicitlyAssigned = true;
            break;
          }
        }
      }

      if (!isExplicitlyAssigned) {
        return c.json(
          {
            error: isRelatedUnit
              ? 'Access Restricted: You are not assigned to this ticket.'
              : 'Access Restricted: This ticket belongs to another unit and you are not assigned to it.',
            code: 'STAFF_NOT_ASSIGNED',
          },
          403
        );
      }
    }

    if (!isAssigned && !isRelatedUnit) {
      return c.json(
        {
          error: isManagerScope
            ? 'Access Restricted: This ticket belongs to another department and your units are not involved.'
            : 'Access Restricted: This ticket belongs to another unit and is not assigned to your team.',
          code: 'UNIT_ACCESS_RESTRICTED',
        },
        403
      );
    }
  }

  // Get assigned staff details
  let staffDetails: any[] = [];
  if (request.assigned_staff_ids) {
    const staffIds = request.assigned_staff_ids.split(',');
    const placeholders = staffIds.map(() => '?').join(',');
    const { results } = await db.prepare(`SELECT id, name, email, avatar_url, role, unit FROM users WHERE id IN (${placeholders})`).bind(...staffIds).all();

    const { results: doneLogs } = await db.prepare(`
      SELECT DISTINCT actor_id FROM workflow_logs 
      WHERE job_request_id = ? AND action = 'STAFF_DONE'
    `).bind(realId).all();

    const doneStaffSet = new Set((doneLogs || []).map((l: any) => Number(l.actor_id)));

    staffDetails = (results || []).map((s: any) => ({
      ...s,
      is_done: doneStaffSet.has(Number(s.id)),
    }));
  }

  // Get sub-tasks list
  const { results: tasks } = await db.prepare(`
    SELECT t.*, u.name as assigned_to_name, b.name as assigned_by_name
    FROM job_tasks t
    JOIN users u ON t.assigned_to_user_id = u.id
    JOIN users b ON t.assigned_by_user_id = b.id
    WHERE t.job_request_id = ?
    ORDER BY t.created_at ASC
  `).bind(realId).all();

  // Get history
  const { results: history } = await db.prepare(
    'SELECT * FROM workflow_logs WHERE job_request_id = ? ORDER BY created_at DESC'
  ).bind(realId).all();

  // Get staff progress reports
  const { results: reports } = await db.prepare(`
    SELECT r.*, u.name as staff_name 
    FROM staff_reports r
    JOIN users u ON r.staff_id = u.id
    WHERE r.job_request_id = ?
    ORDER BY r.created_at DESC
  `).bind(realId).all();

  const canAct = WorkflowEngine.canUserPerformAction(request, user);

  // Look up Target Unit Head(s) and Department Manager(s) (supports both single and multi-unit jobs)
  let targetUnitHead: { id: number; name: string; email: string; unit: string } | null = null;
  const targetUnitHeads: { id: number; name: string; email: string; unit: string }[] = [];
  const targetManagers: { id: number; name: string; email: string; unit: string; department_name: string }[] = [];

  let addDataObj: any = null;
  if (request.additional_data) {
    try {
      addDataObj = JSON.parse(request.additional_data);
    } catch (e) {}
  }

  const multiUnits: string[] = Array.isArray(addDataObj?.target_units) && addDataObj.target_units.length > 0
    ? addDataObj.target_units
    : (request.unit ? [request.unit] : []);

  for (const uName of multiUnits) {
    const headRow = await db.prepare(`
      SELECT u.id, u.name, u.email, COALESCE(un.name, u.unit) as unit
      FROM users u
      LEFT JOIN units un ON un.head_id = u.id
      WHERE (
        LOWER(TRIM(un.name)) = LOWER(TRIM(?))
        OR (
          u.is_unit_head = 1 AND LOWER(TRIM(u.unit)) = LOWER(TRIM(?))
        )
      )
      LIMIT 1
    `).bind(uName, uName).first<{ id: number; name: string; email: string; unit: string }>();

    if (headRow && !targetUnitHeads.some(h => h.id === headRow.id && h.unit.toLowerCase().trim() === headRow.unit.toLowerCase().trim())) {
      targetUnitHeads.push(headRow);
      if (!targetUnitHead) targetUnitHead = headRow;
    }

    const mgrRow = await db.prepare(`
      SELECT m.id, m.name, m.email, un.name as unit, d.name as department_name
      FROM units un
      JOIN departments d ON un.department_id = d.id
      JOIN users m ON d.manager_id = m.id
      WHERE LOWER(TRIM(un.name)) = LOWER(TRIM(?))
      LIMIT 1
    `).bind(uName).first<{ id: number; name: string; email: string; unit: string; department_name: string }>();

    if (mgrRow && !targetManagers.some(m => m.id === mgrRow.id && m.unit.toLowerCase().trim() === mgrRow.unit.toLowerCase().trim())) {
      targetManagers.push(mgrRow);
    }
  }

  return c.json({
    request: {
      ...request,
      additional_data: addDataObj,
    },
    targetUnitHead,
    targetUnitHeads,
    targetManagers,
    staffDetails,
    tasks: tasks || [],
    history: history || [],
    reports: reports || [],
    canAct,
  });
});

// POST /api/job-requests/:id/tasks - Create sub-task assigned to designer/staff
jobRequestsRouter.post('/:id/tasks', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');
  const { title, description, assigned_to_user_id, due_date } = await c.req.json();

  if (!title || !assigned_to_user_id) {
    return c.json({ error: 'Title and assigned staff member are required.' }, 400);
  }

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  await db.prepare(`
    INSERT INTO job_tasks (job_request_id, title, description, assigned_to_user_id, assigned_by_user_id, status, due_date)
    VALUES (?, ?, ?, ?, ?, 'pending', ?)
  `).bind(request.id, title, description || null, assigned_to_user_id, user.id, due_date || null).run();

  // Log action
  await db.prepare(`
    INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment)
    VALUES (?, 'TASK_CREATED', ?, ?, ?)
  `).bind(request.id, user.id, user.name, `Created sub-task: "${title}"`).run();

  return c.json({ success: true, message: 'Sub-task created successfully.' });
});

// POST /api/job-requests/:id/approve - Manager / Unit Head approve
jobRequestsRouter.post('/:id/approve', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');
  const { comment, start_date, deadline, staff_ids, staff_tasks } = await c.req.json();

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  const isInterUnit = Boolean(
    request.ticket_no?.startsWith('IU') ||
    request.request_type === 'inter_unit' ||
    (request.additional_data && (typeof request.additional_data === 'object' ? request.additional_data.is_inter_unit : String(request.additional_data).includes('is_inter_unit')))
  );

  const isMultiUnit = Boolean(
    request.ticket_no?.startsWith('MU') ||
    (request.additional_data && (typeof request.additional_data === 'object' ? request.additional_data.is_multi_unit : String(request.additional_data).includes('is_multi_unit')))
  );

  const userManagedUnits: string[] = (user as any).managed_units || (user.unit ? [user.unit] : []);
  const userManagedUnitIds: number[] = (user as any).managed_unit_ids || (user.unit_id ? [user.unit_id] : []);
  const managerDeptId = (user as any).managed_department_id || user.department_id || (user as any).acting_manager_department_id;

  let additionalDataObj: any = {};
  if (request.additional_data) {
    try {
      additionalDataObj = typeof request.additional_data === 'object' ? request.additional_data : JSON.parse(request.additional_data);
    } catch (e) {}
  }

  const targetUnits: string[] = Array.isArray(additionalDataObj?.target_units) ? additionalDataObj.target_units : (request.unit ? [request.unit] : []);
  const targetUnitIds: number[] = Array.isArray(additionalDataObj?.target_unit_ids) ? additionalDataObj.target_unit_ids : (request.unit_id ? [Number(request.unit_id)] : []);

  const isUnitHeadForRequest = Boolean(user.is_unit_head) && user.role !== 'manager' && (
    (request.unit_id && userManagedUnitIds.includes(Number(request.unit_id))) ||
    (request.unit && userManagedUnits.some((u: string) => u.toLowerCase().trim() === request.unit.toLowerCase().trim())) ||
    (request.unit_id && user.unit_id && String(user.unit_id) === String(request.unit_id)) ||
    (request.unit && user.unit && user.unit.toLowerCase().trim() === request.unit.toLowerCase().trim()) ||
    userManagedUnitIds.some(mId => targetUnitIds.includes(mId)) ||
    userManagedUnits.some(mUnit => targetUnits.some(tUnit => tUnit.toLowerCase().trim() === mUnit.toLowerCase().trim())) ||
    (user.unit && targetUnits.some(tUnit => tUnit.toLowerCase().trim() === user.unit.toLowerCase().trim()))
  );

  const isManagerActor = user.role === 'manager' || Boolean((user as any).is_acting_manager);
  const isAdminActor = user.role === 'admin' || user.role === 'director';

  const fromStep = request.current_step_name || 'Manager Review';

  // -------------------------------------------------------------
  // BRANCH 1: ACTOR IS MANAGER OR ADMIN (High-level Approval)
  // Manager approves feasibility, dates, instructions. Does NOT pick staff.
  // -------------------------------------------------------------
  if (isManagerActor || isAdminActor) {
    if (!isAdminActor && isManagerActor) {
      const unitsNeedingApproval = Object.values(additionalDataObj.unit_assignments || {}).filter((uMeta: any) => {
        return (uMeta.routing_target || 'manager') === 'manager' && !uMeta.manager_approved;
      });
      if (unitsNeedingApproval.length === 0 && (additionalDataObj.routing_target === 'head_unit' || request.current_step_name === 'Unit Head Review')) {
        return c.json({ error: 'Permohonan ini telah diserahkan terus kepada Ketua Unit (Bypass Manager). Semakan Pengurus tidak diperlukan.' }, 400);
      }
    }
    if (start_date || deadline) {
      await db.prepare(
        'UPDATE job_requests SET start_date = COALESCE(?, start_date), deadline = COALESCE(?, deadline), updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).bind(start_date || null, deadline || null, request.id).run();
    }

    // Query units belonging to this manager's department
    let managerDeptUnits: string[] = [];
    if (managerDeptId && !isAdminActor) {
      const { results: mUnits } = await db.prepare('SELECT name FROM units WHERE department_id = ?').bind(managerDeptId).all<{ name: string }>();
      managerDeptUnits = (mUnits || []).map(u => u.name.toLowerCase().trim());
    }

    const newlyApprovedUnits: Array<{ unitName: string; serviceName: string }> = [];

    if (additionalDataObj.unit_assignments) {
      for (const [uName, uMeta] of Object.entries(additionalDataObj.unit_assignments as any)) {
        const targetUnit = (uMeta as any)?.unit_name || uName;
        const uClean = targetUnit.toLowerCase().trim();
        const belongsToManager = isAdminActor || managerDeptUnits.includes(uClean) || managerDeptUnits.some(m => uClean.startsWith(m) || uName.toLowerCase().trim().startsWith(m));
        const rTarget = (uMeta as any)?.routing_target || 'manager';
        if (belongsToManager && rTarget === 'manager') {
          const wasAlreadyApproved = Boolean((uMeta as any).manager_approved);
          (uMeta as any).manager_approved = true;
          (uMeta as any).manager_id = user.id;
          (uMeta as any).manager_name = user.name;
          (uMeta as any).manager_comment = comment || '';
          if ((uMeta as any).status !== 'accepted') {
            (uMeta as any).status = 'awaiting_head_assignment';
          }
          if (!wasAlreadyApproved) {
            newlyApprovedUnits.push({
              unitName: targetUnit,
              serviceName: (uMeta as any)?.service_name || (uMeta as any)?.display_label || uName,
            });
          }
        }
      }

      // Check if all units have been manager approved (or bypassed manager)
      const allManagerApproved = Object.values(additionalDataObj.unit_assignments as any).every(
        (uMeta: any) => uMeta?.manager_approved === true || uMeta?.routing_target === 'head_unit' || uMeta?.routing_target === 'staff' || uMeta?.status === 'accepted'
      );

      const allAccepted = Object.values(additionalDataObj.unit_assignments as any).every(
        (uMeta: any) => uMeta?.status === 'accepted' || (Array.isArray(uMeta?.assigned_staff_ids) && uMeta.assigned_staff_ids.length > 0)
      );

      const finalStatus = allAccepted ? 'staff_processing' : 'manager_approval';
      const finalStepName = allAccepted
        ? 'Staff Processing & Design'
        : allManagerApproved
        ? 'Unit Head Review & Staff Assignment'
        : 'Pending Secondary Manager Approval';

      await db.prepare(
        'UPDATE job_requests SET status = ?, current_step_name = ?, additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).bind(finalStatus, finalStepName, JSON.stringify(additionalDataObj), request.id).run();
    } else {
      // Single unit without unit_assignments
      newlyApprovedUnits.push({
        unitName: request.unit || 'General',
        serviceName: additionalDataObj?.service_name || request.service_type || request.unit || 'Job Request',
      });
      await db.prepare(
        'UPDATE job_requests SET status = "manager_approval", current_step_name = "Unit Head Review & Staff Assignment", updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).bind(request.id).run();
    }

    await db.prepare(
      `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
       VALUES (?, 'APPROVE', ?, ?, ?, ?, ?)`
    ).bind(
      request.id,
      user.id,
      user.name,
      fromStep,
      'Unit Head Review & Staff Assignment',
      comment || `Approved by Manager (${user.name}). Forwarded to Unit Head for staff assignment.`
    ).run();

    // Send email notification to the Unit Head(s) of the newly approved unit(s)
    const notifiedUnitHeads: Array<{ name: string; email: string; units: string[] }> = [];
    try {
      const emailSetting = await db
        .prepare("SELECT value FROM system_settings WHERE key = 'email_notifications_enabled'")
        .first<{ value: string }>();
      const isEmailEnabled = !emailSetting || emailSetting.value !== 'false';

      if (isEmailEnabled && newlyApprovedUnits.length > 0) {
        const recipientsByEmail = new Map<string, { name: string; email: string; items: Array<{ unitName: string; serviceName: string }> }>();

        for (const item of newlyApprovedUnits) {
          const headRow = await db.prepare(`
            SELECT u.id, u.name, u.email, COALESCE(un.name, u.unit) as unit
            FROM users u
            LEFT JOIN units un ON un.head_id = u.id
            WHERE (
              LOWER(TRIM(un.name)) = LOWER(TRIM(?))
              OR (
                u.is_unit_head = 1 AND LOWER(TRIM(u.unit)) = LOWER(TRIM(?))
              )
            )
            LIMIT 1
          `).bind(item.unitName, item.unitName).first<{ id: number; name: string; email: string; unit: string }>();

          if (headRow?.email) {
            const emailKey = headRow.email.toLowerCase().trim();
            if (!recipientsByEmail.has(emailKey)) {
              recipientsByEmail.set(emailKey, { name: headRow.name, email: headRow.email, items: [] });
            }
            const entry = recipientsByEmail.get(emailKey)!;
            if (!entry.items.some(i => i.unitName === item.unitName && i.serviceName === item.serviceName)) {
              entry.items.push(item);
            }
          }
        }

        const origin = new URL(c.req.url).origin;
        const jobUrl = `${origin}/portal/job-requests/${request.id}`;
        const effectiveStart = start_date || request.start_date || 'Not Set';
        const effectiveDeadline = deadline || request.deadline || 'Not Set';

        for (const recipient of recipientsByEmail.values()) {
          const unitSummaryHtml = recipient.items
            .map(i => i.serviceName && i.serviceName.toLowerCase() !== i.unitName.toLowerCase()
              ? `<strong>${i.serviceName}</strong> (Unit: ${i.unitName})`
              : `<strong>${i.unitName}</strong>`)
            .join('<br/>');

          const htmlBody = `
            <!DOCTYPE html>
            <html>
            <head><meta charset="utf-8"><title>Manager Approved - Assign Staff Team</title></head>
            <body style="margin:0; padding:0; background-color:#f8fafc; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;">
              <div style="display:none; max-height:0px; overflow:hidden;">
                Job request #${request.ticket_no} has been approved by ${user.name} and is ready for staff assignment.
              </div>
              <div style="max-width: 580px; margin: 20px auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 20px; background-color: #ffffff;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
                  <tr>
                    <td bgcolor="#059669" style="background-color: #059669; background-image: linear-gradient(135deg, #059669, #10b981); padding: 28px; text-align: center; border-radius: 16px;">
                      <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 900; letter-spacing: -0.5px;">APPROVED — ASSIGN STAFF TEAM</h1>
                      <p style="color: #d1fae5; margin: 6px 0 0 0; font-size: 12px; font-weight: 600;">CCI Request Portal &bull; Action Required by Head of Unit</p>
                    </td>
                  </tr>
                </table>
                <div style="padding: 24px 8px; text-align: left; color: #1e293b;">
                  <p style="font-size: 14px; color: #475569;">Hello <strong>${recipient.name}</strong>,</p>
                  <p style="font-size: 14px; color: #475569; line-height: 1.6;">
                    A job request has been approved by Manager <strong>${user.name}</strong> and forwarded to you for staff team assignment.
                  </p>

                  <div style="background-color: #f0fdf4; border-left: 4px solid #10b981; padding: 16px; border-radius: 12px; margin: 20px 0;">
                    <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Ticket Number:</strong> <span style="color: #059669; font-weight: 800;">#${request.ticket_no}</span></p>
                    <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Project Title:</strong> ${request.title}</p>
                    <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Client:</strong> ${request.client_name || 'N/A'} (${request.client_email || '-'})</p>
                    <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Approved Scope / Unit:</strong><br/>${unitSummaryHtml}</p>
                    <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Timeline:</strong> Start ${effectiveStart} &rarr; Deadline ${effectiveDeadline}</p>
                    ${comment ? `<p style="margin: 8px 0 0 0; font-size: 13px; color: #065f46;"><strong>Manager Note:</strong> ${comment}</p>` : ''}
                  </div>

                  <div style="text-align: center; margin: 28px 0;">
                    <a href="${jobUrl}" style="background-color: #059669; color: #ffffff; padding: 14px 28px; text-decoration: none; font-weight: 800; font-size: 14px; border-radius: 12px; display: inline-block;">
                      Review &amp; Assign Staff Team &rarr;
                    </a>
                  </div>
                </div>
              </div>
            </body>
            </html>
          `;

          await sendGmail({
            to: recipient.email,
            subject: `[APPROVED - ASSIGN STAFF] #${request.ticket_no} - ${request.title}`,
            html: htmlBody,
            env: c.env as unknown as MailerEnv,
          });

          notifiedUnitHeads.push({
            name: recipient.name,
            email: recipient.email,
            units: recipient.items.map(i => i.unitName),
          });
        }
      }
    } catch (emailErr) {
      console.error('Failed to send Unit Head notification email after Manager approval:', emailErr);
    }

    return c.json({
      success: true,
      message: 'Request approved by Manager and forwarded to Unit Head.',
      notifiedUnitHeads,
    });
  }

  // -------------------------------------------------------------
  // BRANCH 2: ACTOR IS UNIT HEAD (Review & Assign Staff Team)
  // -------------------------------------------------------------
  if (isUnitHeadForRequest) {
    // Check if manager approval was required and whether it was given
    if (additionalDataObj.unit_assignments) {
      let currentUnitMeta: any = null;
      for (const [uName, uMeta] of Object.entries(additionalDataObj.unit_assignments as any)) {
        const targetUnit = (uMeta as any)?.unit_name || uName;
        const matchesUnit = userManagedUnits.some(mu => {
          const m = mu.toLowerCase().trim();
          return m === targetUnit.toLowerCase().trim() || m === uName.toLowerCase().trim() || uName.toLowerCase().trim().startsWith(m);
        }) || (user.unit && (user.unit.toLowerCase().trim() === targetUnit.toLowerCase().trim() || uName.toLowerCase().trim().startsWith(user.unit.toLowerCase().trim())));

        if (matchesUnit) {
          // If this track was directly routed to staff (e.g. Web Development), it does not need Unit Head assignment
          if ((uMeta as any).routing_target === 'staff') continue;

          if ((uMeta as any).status === 'awaiting_head_assignment' || (uMeta as any).status !== 'accepted') {
            currentUnitMeta = uMeta;
            break;
          }
          if (!currentUnitMeta) {
            currentUnitMeta = uMeta;
          }
        }
      }

      if (currentUnitMeta && currentUnitMeta.routing_target === 'manager' && !currentUnitMeta.manager_approved) {
        return c.json({ error: 'Permohonan ini masih memerlukan semakan dan kelulusan Pengurus sebelum penugasan staf.' }, 403);
      }

      // Mark unit as accepted
      if (currentUnitMeta) {
        currentUnitMeta.status = 'accepted';
        currentUnitMeta.head_id = user.id;
        currentUnitMeta.head_name = user.name;
        if (Array.isArray(staff_ids) && staff_ids.length > 0) {
          const placeholders = staff_ids.map(() => '?').join(',');
          const sRows = await db.prepare(`SELECT id, name, unit, unit_id FROM users WHERE id IN (${placeholders})`).bind(...staff_ids).all<any>();
          // Strict unit boundary check: Only accept staff whose unit matches this target unit or is managed by this Unit Head
          const targetUnitName = (currentUnitMeta.unit_name || '').toLowerCase().trim();
          const validStaffRows = (sRows?.results || []).filter((r: any) => {
            const rUnit = (r.unit || '').toLowerCase().trim();
            return rUnit === targetUnitName || userManagedUnits.some((mu: string) => mu.toLowerCase().trim() === rUnit);
          });
          currentUnitMeta.assigned_staff_ids = validStaffRows.map((r: any) => r.id);
          currentUnitMeta.assigned_staff_names = validStaffRows.map((r: any) => r.name);

          if (staff_tasks && typeof staff_tasks === 'object') {
            additionalDataObj.staff_tasks = {
              ...(additionalDataObj.staff_tasks || {}),
              ...staff_tasks,
            };
          }

          // Create individual tasks in job_tasks for any assigned staff who don't have one yet
          for (const sid of (currentUnitMeta.assigned_staff_ids || [])) {
            const taskTitle = staff_tasks?.[sid] || (currentUnitMeta.service_name ? `${currentUnitMeta.service_name} task` : 'Assigned Unit Task');
            const existingTask = await db.prepare(
              'SELECT id FROM job_tasks WHERE job_request_id = ? AND assigned_to_user_id = ?'
            ).bind(request.id, sid).first<{ id: number }>();
            if (!existingTask) {
              await db.prepare(
                'INSERT INTO job_tasks (job_request_id, title, assigned_to_user_id, assigned_by_user_id, status) VALUES (?, ?, ?, ?, "pending")'
              ).bind(request.id, taskTitle, sid, user.id).run();
            } else if (staff_tasks?.[sid]) {
              await db.prepare(
                'UPDATE job_tasks SET title = ? WHERE id = ?'
              ).bind(taskTitle, existingTask.id).run();
            }
          }
        }
      }

      // Check if all units accepted
      const allAccepted = Object.values(additionalDataObj.unit_assignments as any).every(
        (uMeta: any) => uMeta?.status === 'accepted' || (Array.isArray(uMeta?.assigned_staff_ids) && uMeta.assigned_staff_ids.length > 0)
      );

      const finalStatus = allAccepted ? 'staff_processing' : request.status;
      const finalStepName = allAccepted ? 'Staff Processing & Design' : request.current_step_name;

      // Accurately compute master assigned_staff_ids across all units in Multi-Unit
      let combinedAssigned: number[] = [];
      const allAssignedSet = new Set<number>();
      Object.values(additionalDataObj.unit_assignments as any).forEach((uMeta: any) => {
        if (Array.isArray(uMeta?.assigned_staff_ids)) {
          uMeta.assigned_staff_ids.forEach((id: any) => {
            const num = Number(id);
            if (!isNaN(num) && num > 0) allAssignedSet.add(num);
          });
        }
      });
      combinedAssigned = Array.from(allAssignedSet);

      await db.prepare(
        'UPDATE job_requests SET status = ?, current_step_name = ?, assigned_staff_ids = ?, additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).bind(
        finalStatus,
        finalStepName,
        combinedAssigned.length > 0 ? combinedAssigned.join(',') : request.assigned_staff_ids,
        JSON.stringify(additionalDataObj),
        request.id
      ).run();
    } else {
      await db.prepare(
        'UPDATE job_requests SET status = "staff_processing", current_step_name = "Staff Processing & Design", updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).bind(request.id).run();
    }

    if (start_date || deadline) {
      await db.prepare(
        'UPDATE job_requests SET start_date = COALESCE(?, start_date), deadline = COALESCE(?, deadline), updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).bind(start_date || null, deadline || null, request.id).run();
    }

    await db.prepare(
      `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
       VALUES (?, 'APPROVE', ?, ?, ?, ?, ?)`
    ).bind(
      request.id,
      user.id,
      user.name,
      fromStep,
      'Staff Processing & Design',
      comment || `Staff team assigned by Unit Head (${user.name}).`
    ).run();

    // Send email notification to assigned staff members
    const notifiedStaff: Array<{ id: number; name: string; email: string }> = [];
    try {
      const assignedIdsToNotify: number[] = Array.isArray(staff_ids)
        ? Array.from(new Set(staff_ids.map((sid: any) => Number(sid)).filter((n: number) => !isNaN(n) && n > 0)))
        : [];

      if (assignedIdsToNotify.length > 0) {
        const placeholders = assignedIdsToNotify.map(() => '?').join(',');
        const { results: assignedUsers } = await db
          .prepare(`SELECT id, name, email, unit FROM users WHERE id IN (${placeholders})`)
          .bind(...assignedIdsToNotify)
          .all<{ id: number; name: string; email: string; unit: string }>();

        const origin = new URL(c.req.url).origin;
        const effectiveStart = start_date || request.start_date || undefined;
        const effectiveDeadline = deadline || request.deadline || undefined;

        for (const sUser of assignedUsers || []) {
          if (!sUser.email) continue;
          const sTask = staff_tasks && staff_tasks[sUser.id] ? String(staff_tasks[sUser.id]).trim() : '';
          const noteText = [comment, sTask ? `Task: ${sTask}` : ''].filter(Boolean).join(' • ');

          await notifyStaffAssignment({
            staffEmail: sUser.email,
            staffName: sUser.name,
            ticketNo: request.ticket_no,
            jobId: request.id,
            title: request.title,
            unit: sUser.unit || request.unit || 'Unit',
            clientName: request.client_name,
            actorName: user.name,
            actorRole: 'unit_head',
            startDate: effectiveStart,
            deadline: effectiveDeadline,
            comment: noteText || 'You have been assigned to handle this project.',
            origin,
            env: c.env as unknown as MailerEnv,
          });
          notifiedStaff.push({ id: sUser.id, name: sUser.name, email: sUser.email });
        }
      }
    } catch (emailErr) {
      console.error('Failed to send assigned staff notification emails:', emailErr);
    }

    return c.json({ success: true, message: 'Team successfully assigned by Unit Head.', notifiedStaff });
  }

  return c.json({ error: 'Unauthorized to approve this request.' }, 403);
});

// POST /api/job-requests/:id/reject - Manager / Unit Head reject
jobRequestsRouter.post('/:id/reject', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');
  const { comment } = await c.req.json();

  if (!comment) return c.json({ error: 'Rejection reason is required.' }, 400);

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  const isInterUnit = Boolean(
    request.ticket_no?.startsWith('IU') ||
    request.request_type === 'inter_unit' ||
    (request.additional_data && (typeof request.additional_data === 'object' ? request.additional_data.is_inter_unit : String(request.additional_data).includes('is_inter_unit')))
  );

  const isMultiUnit = Boolean(
    request.ticket_no?.startsWith('MU') ||
    (request.additional_data && (typeof request.additional_data === 'object' ? request.additional_data.is_multi_unit : String(request.additional_data).includes('is_multi_unit')))
  );

  const userManagedUnits: string[] = (user as any).managed_units || (user.unit ? [user.unit] : []);
  const userManagedUnitIds: number[] = (user as any).managed_unit_ids || (user.unit_id ? [user.unit_id] : []);

  let additionalDataObj: any = {};
  if (request.additional_data) {
    try {
      additionalDataObj = typeof request.additional_data === 'object' ? request.additional_data : JSON.parse(request.additional_data);
    } catch (e) {}
  }

  const targetUnits: string[] = Array.isArray(additionalDataObj?.target_units) ? additionalDataObj.target_units : (request.unit ? [request.unit] : []);
  const targetUnitIds: number[] = Array.isArray(additionalDataObj?.target_unit_ids) ? additionalDataObj.target_unit_ids : (request.unit_id ? [Number(request.unit_id)] : []);

  const isUnitHeadForRequest = Boolean(user.is_unit_head) && user.role !== 'manager' && (
    (request.unit_id && userManagedUnitIds.includes(Number(request.unit_id))) ||
    (request.unit && userManagedUnits.some((u: string) => u.toLowerCase().trim() === request.unit.toLowerCase().trim())) ||
    (request.unit_id && user.unit_id && String(user.unit_id) === String(request.unit_id)) ||
    (request.unit && user.unit && user.unit.toLowerCase().trim() === request.unit.toLowerCase().trim()) ||
    userManagedUnitIds.some(mId => targetUnitIds.includes(mId)) ||
    userManagedUnits.some(mUnit => targetUnits.some(tUnit => tUnit.toLowerCase().trim() === mUnit.toLowerCase().trim())) ||
    (user.unit && targetUnits.some(tUnit => tUnit.toLowerCase().trim() === user.unit.toLowerCase().trim()))
  );

  const isTargetUnitHead = isInterUnit && isUnitHeadForRequest;
  const isCustomServiceHeadUnit = isUnitHeadForRequest && (
    additionalDataObj?.routing_target === 'head_unit' ||
    request.current_step_name === 'Unit Head Review'
  );

  const isDirectToHeadUnit = Boolean(
    additionalDataObj?.routing_target === 'head_unit' ||
    request.current_step_name === 'Unit Head Review'
  );

  if (isInterUnit) {
    if (user.role !== 'admin' && !user.is_acting_manager && !isTargetUnitHead) {
      return c.json({ error: 'Unauthorized. Inter-unit collaborations must be reviewed and rejected by the Target Unit Head.' }, 403);
    }
  } else if (isDirectToHeadUnit) {
    if (user.role !== 'admin' && !isCustomServiceHeadUnit) {
      return c.json({ error: 'Unauthorized. This request is routed directly to the Unit Head for review and staff assignment.' }, 403);
    }
  } else if (!['admin', 'manager'].includes(user.role) && !user.is_acting_manager) {
    return c.json({ error: 'Unauthorized to reject this request.' }, 403);
  }

  const fromStep = request.current_step_name || 'Manager Review';

  if (isMultiUnit && additionalDataObj.unit_assignments) {
    let managerDeptUnits: string[] = [];
    if (user.role !== 'admin' && user.role !== 'director') {
      const managerDeptId = (user as any).managed_department_id || user.department_id || (user as any).acting_manager_department_id;
      if (managerDeptId) {
        const { results: mUnits } = await db.prepare('SELECT name FROM units WHERE department_id = ?').bind(managerDeptId).all<{ name: string }>();
        managerDeptUnits = (mUnits || []).map(u => u.name.toLowerCase().trim());
      }
    }

    let hasOtherActiveUnits = false;
    let anyUnitUpdated = false;

    for (const [uName, uMeta] of Object.entries(additionalDataObj.unit_assignments as any)) {
      const targetUnit = (uMeta as any)?.unit_name || uName;
      const uClean = targetUnit.toLowerCase().trim();
      const belongsToManager = user.role === 'admin' || user.role === 'director' || managerDeptUnits.includes(uClean) || managerDeptUnits.some(m => uClean.startsWith(m) || uName.toLowerCase().trim().startsWith(m));

      if (belongsToManager && (uMeta as any).status !== 'accepted') {
        (uMeta as any).status = 'rejected';
        (uMeta as any).rejected_by = user.name;
        (uMeta as any).rejected_reason = comment;
        anyUnitUpdated = true;
      } else if ((uMeta as any).status === 'accepted' || (uMeta as any).routing_target === 'staff') {
        hasOtherActiveUnits = true;
      }
    }

    if (anyUnitUpdated && hasOtherActiveUnits) {
      await db.prepare(
        'UPDATE job_requests SET status = "staff_processing", current_step_name = "Staff Processing & Design", additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).bind(JSON.stringify(additionalDataObj), request.id).run();

      await db.prepare(
        `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
         VALUES (?, 'REJECT_PART', ?, ?, ?, 'Staff Processing & Design', ?)`
      ).bind(request.id, user.id, user.name, fromStep, `Scope rejected by Manager (${user.name}): ${comment}. Other active services remain in progress.`).run();

      return c.json({ success: true, message: 'Scope rejected. Other active services remain in progress.' });
    }
  }

  const newStatus = 'rejected';
  const newStepName = 'Rejected';

  await db.prepare(
    'UPDATE job_requests SET status = ?, current_step_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
  ).bind(newStatus, newStepName, request.id).run();

  const rejecterTitle = isTargetUnitHead ? 'Unit Head' : 'Manager';
  await db.prepare(
    `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
     VALUES (?, 'REJECT', ?, ?, ?, ?, ?)`
  ).bind(request.id, user.id, user.name, fromStep, newStepName, comment || `Rejected by ${rejecterTitle}`).run();

  // Dispatch Cancellation Notification Email to Client (with reason)
  const origin = c.req.header('origin') || 'https://cdi-app.amanmana.workers.dev';
  await notifyClientCancellation({
    clientEmail: request.client_email,
    clientName: request.client_name,
    ticketNo: request.ticket_no,
    title: request.title,
    managerName: user.name,
    managerUnit: user.unit,
    reason: comment,
    origin,
    env: c.env,
  });

  return c.json({ success: true, message: 'Request has been rejected.' });
});

// POST /api/job-requests/:id/complete - Complete job request
jobRequestsRouter.post('/:id/complete', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');
  const { comment } = await c.req.json();

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  // Check if Multi-Unit
  const addData = typeof request.additional_data === 'string'
    ? JSON.parse(request.additional_data || '{}')
    : (request.additional_data || {});
  const isMultiUnit = request.ticket_no?.startsWith('MU') ||
    addData?.is_multi_unit ||
    (Array.isArray(addData?.target_units) && addData.target_units.length > 1);

  // Safeguard: In Multi-Unit jobs, only Admin and Director can manually force-complete the whole project
  if (isMultiUnit && user.role !== 'admin' && user.role !== 'director') {
    return c.json({
      error: 'Hanya Pentadbir (Admin) atau Pengarah sahaja yang dibenarkan untuk memaksa (force complete) penutupan keseluruhan projek Multi-Unit. Bagi unit anda, staf perlu menandakan bahagian mereka sebagai selesai.'
    }, 403);
  }

  const newStatus = 'completed';
  const newStepName = 'Completed';
  const fromStep = request.current_step_name || 'Staff Processing';

  await db.prepare(
    'UPDATE job_requests SET status = ?, current_step_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
  ).bind(newStatus, newStepName, request.id).run();

  // Mark all pending sub-tasks as completed
  await db.prepare(
    `UPDATE job_tasks SET status = 'completed' WHERE job_request_id = ? AND status != 'completed'`
  ).bind(request.id).run();

  await db.prepare(
    `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
     VALUES (?, 'COMPLETE', ?, ?, ?, ?, ?)`
  ).bind(request.id, user.id, user.name, fromStep, newStepName, comment || (isMultiUnit ? 'Multi-Unit project force completed by Admin' : 'Project completed')).run();

  if (request.status !== 'completed' && request.client_email) {
    const origin = c.req.header('origin') || 'https://ccirequest.com';
    await notifyClientCompletion({
      clientEmail: request.client_email,
      clientName: request.client_name,
      ticketNo: request.ticket_no,
      title: request.title,
      unit: request.unit,
      completedBy: user.name,
      notes: comment || undefined,
      origin,
      env: c.env,
    });
  }

  return c.json({ success: true, message: 'Project marked as completed.' });
});

// POST /api/job-requests/:id/change-status - Manager & Admin status change (Pending/On Hold, Cancelled, Resume, Complete, Reopen)
jobRequestsRouter.post('/:id/change-status', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');
  const { new_status, reason } = await c.req.json();

  const isManagerOrAdmin = user.role === 'admin' || user.role === 'manager' || user.is_acting_manager || user.role === 'director';
  if (!isManagerOrAdmin) {
    return c.json({ error: 'Only Admins and Managers are authorized to change the project status.' }, 403);
  }

  const allowed = ['staff_processing', 'on_hold', 'cancelled', 'completed'];
  if (!allowed.includes(new_status)) {
    return c.json({ error: 'The requested status is invalid.' }, 400);
  }

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Project request not found.' }, 404);

  const addData = typeof request.additional_data === 'string'
    ? JSON.parse(request.additional_data || '{}')
    : (request.additional_data || {});
  const isMultiUnit = request.ticket_no?.startsWith('MU') ||
    addData?.is_multi_unit ||
    (Array.isArray(addData?.target_units) && addData.target_units.length > 1);

  // Safeguard: In Multi-Unit jobs, only Admin and Director can manually force-complete the whole project
  if (new_status === 'completed' && isMultiUnit && user.role !== 'admin' && user.role !== 'director') {
    return c.json({
      error: 'Hanya Pentadbir (Admin) atau Pengarah sahaja yang dibenarkan untuk memaksa (force complete) penutupan keseluruhan projek Multi-Unit.'
    }, 403);
  }

  // Safeguard: Reopening a completed project is strictly restricted to Admin and Director
  if (request.status === 'completed' && new_status === 'staff_processing' && user.role !== 'admin' && user.role !== 'director') {
    return c.json({
      error: 'Hanya Pentadbir (Admin) atau Pengarah sahaja yang dibenarkan untuk membuka semula projek yang telah selesai.'
    }, 403);
  }

  let stepName = request.current_step_name || 'Staff Processing';
  if (new_status === 'on_hold') stepName = 'Pending / On Hold';
  if (new_status === 'cancelled') stepName = 'Cancelled';
  if (new_status === 'completed') stepName = 'Completed';
  if (new_status === 'staff_processing') stepName = 'Staff Processing';

  await db.prepare(
    'UPDATE job_requests SET status = ?, current_step_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
  ).bind(new_status, stepName, request.id).run();

  let actionName = new_status === 'on_hold' ? 'STATUS_PENDING' : new_status === 'cancelled' ? 'STATUS_CANCELLED' : new_status === 'completed' ? 'COMPLETE' : 'STATUS_RESUMED';
  if (request.status === 'completed' && new_status === 'staff_processing') {
    actionName = 'PROJECT_REOPENED';
  }

  await db.prepare(
    `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(request.id, actionName, user.id, user.name, request.current_step_name || 'In Progress', stepName, reason || (actionName === 'PROJECT_REOPENED' ? 'Project reopened by Admin' : `Status changed to ${stepName}`)).run();

  const origin = c.req.header('origin') || 'https://cdi-app.amanmana.workers.dev';

  if (new_status === 'cancelled') {
    await notifyClientCancellation({
      clientEmail: request.client_email,
      clientName: request.client_name,
      ticketNo: request.ticket_no,
      title: request.title,
      managerName: user.name,
      managerUnit: user.unit,
      reason: reason || 'Project cancelled by Manager',
      origin,
      env: c.env,
    });
  } else if (new_status === 'on_hold') {
    await notifyClientOnHold({
      clientEmail: request.client_email,
      clientName: request.client_name,
      ticketNo: request.ticket_no,
      title: request.title,
      managerName: user.name,
      managerUnit: user.unit,
      reason: reason || 'Project temporarily placed on hold by Manager',
      origin,
      env: c.env,
    });
  } else if (new_status === 'completed' && request.status !== 'completed' && request.client_email) {
    await notifyClientCompletion({
      clientEmail: request.client_email,
      clientName: request.client_name,
      ticketNo: request.ticket_no,
      title: request.title,
      unit: request.unit,
      completedBy: user.name,
      notes: reason || undefined,
      origin,
      env: c.env,
    });
  }

  return c.json({ success: true, message: `Project status successfully updated to ${stepName}.` });
});

// POST /api/job-requests/:id/update-team - Update assigned staff team
jobRequestsRouter.post('/:id/update-team', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');
  const { staff_ids, staff_tasks } = await c.req.json();

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  const previousStaffIds = request.assigned_staff_ids
    ? request.assigned_staff_ids.split(',').map((s: string) => Number(s.trim())).filter((n: number) => !isNaN(n))
    : [];

  const isInterUnit = Boolean(
    request.ticket_no?.startsWith('IU') ||
    request.request_type === 'inter_unit' ||
    (request.additional_data && (typeof request.additional_data === 'object' ? request.additional_data.is_inter_unit : String(request.additional_data).includes('is_inter_unit')))
  );

  const isMultiUnit = Boolean(
    request.ticket_no?.startsWith('MU') ||
    (request.additional_data && (typeof request.additional_data === 'object' ? request.additional_data.is_multi_unit : String(request.additional_data).includes('is_multi_unit')))
  );

  const userManagedUnits: string[] = (user as any).managed_units || (user.unit ? [user.unit] : []);
  const userManagedUnitIds: number[] = (user as any).managed_unit_ids || (user.unit_id ? [user.unit_id] : []);

  let additionalDataObj: any = {};
  if (request.additional_data) {
    try {
      additionalDataObj = JSON.parse(request.additional_data);
    } catch (e) {}
  }

  const targetUnits: string[] = Array.isArray(additionalDataObj?.target_units) ? additionalDataObj.target_units : (request.unit ? [request.unit] : []);
  const targetUnitIds: number[] = Array.isArray(additionalDataObj?.target_unit_ids) ? additionalDataObj.target_unit_ids : (request.unit_id ? [Number(request.unit_id)] : []);

  const isUnitHeadForRequest = Boolean(user.is_unit_head) && user.role !== 'manager' && (
    (request.unit_id && userManagedUnitIds.includes(Number(request.unit_id))) ||
    (request.unit && userManagedUnits.some((u: string) => u.toLowerCase().trim() === request.unit.toLowerCase().trim())) ||
    (request.unit_id && user.unit_id && String(user.unit_id) === String(request.unit_id)) ||
    (request.unit && user.unit && user.unit.toLowerCase().trim() === request.unit.toLowerCase().trim()) ||
    userManagedUnitIds.some(mId => targetUnitIds.includes(mId)) ||
    userManagedUnits.some(mUnit => targetUnits.some(tUnit => tUnit.toLowerCase().trim() === mUnit.toLowerCase().trim())) ||
    (user.unit && targetUnits.some(tUnit => tUnit.toLowerCase().trim() === user.unit.toLowerCase().trim()))
  );

  const isTargetUnitHead = (isInterUnit || isMultiUnit) && isUnitHeadForRequest;
  const isCustomServiceHeadUnit = isUnitHeadForRequest && (
    additionalDataObj.routing_target === 'head_unit' ||
    request.current_step_name === 'Unit Head Review'
  );

  const isDirectToHeadUnit = Boolean(
    additionalDataObj.routing_target === 'head_unit' ||
    request.current_step_name === 'Unit Head Review'
  );

  if (request.status === 'manager_approval' || request.status === 'pending') {
    if (isInterUnit) {
      if (user.role !== 'admin' && !user.is_acting_manager && !isTargetUnitHead) {
        return c.json({ error: 'Unauthorized to assign team to this inter-unit request. Only the Target Unit Head may assign staff.' }, 403);
      }
    } else if (isDirectToHeadUnit) {
      if (user.role !== 'admin' && !isCustomServiceHeadUnit) {
        return c.json({ error: 'Unauthorized. This request is routed directly to the Unit Head for staff assignment.' }, 403);
      }
    } else if (!['admin', 'manager'].includes(user.role) && !user.is_acting_manager && (!isMultiUnit || !isTargetUnitHead)) {
      return c.json({ error: 'Unauthorized to approve and assign team to this request.' }, 403);
    }
  }

  // Update unit_assignments for the acting unit head
  if ((isInterUnit || isMultiUnit) && additionalDataObj.unit_assignments) {
    let staffUnitMap: Record<number, string> = {};
    if (Array.isArray(staff_ids) && staff_ids.length > 0) {
      const placeholders = staff_ids.map(() => '?').join(',');
      const { results: staffRows } = await db.prepare(
        `SELECT id, unit FROM users WHERE id IN (${placeholders})`
      ).bind(...staff_ids).all<{ id: number; unit: string }>();
      (staffRows || []).forEach(r => {
        if (r.unit) staffUnitMap[r.id] = r.unit.toLowerCase().trim();
      });
    }

    for (const [uName, uMeta] of Object.entries(additionalDataObj.unit_assignments as any)) {
      const baseUnit = ((uMeta as any)?.unit_name || uName.split(' — ')[0]).toLowerCase().trim();
      const isCurrentHeadUnit =
        userManagedUnits.some(mu => mu.toLowerCase().trim() === baseUnit || mu.toLowerCase().trim() === uName.toLowerCase().trim()) ||
        (user.unit && (user.unit.toLowerCase().trim() === baseUnit || user.unit.toLowerCase().trim() === uName.toLowerCase().trim()));

      // If this track was directly routed to staff (e.g. Web Development), do not overwrite its assigned_staff_ids or status
      if ((uMeta as any)?.routing_target === 'staff') {
        continue;
      }

      if (isCurrentHeadUnit) {
        (uMeta as any).status = 'accepted';
        (uMeta as any).head_id = user.id;
        (uMeta as any).head_name = user.name;
      }

      if (Array.isArray(staff_ids)) {
        // Collect staff IDs already assigned to direct-to-staff tracks so they are not cross-assigned
        const directStaffIds = new Set<number>();
        for (const [otherKey, otherMeta] of Object.entries(additionalDataObj.unit_assignments as any)) {
          if (otherKey !== uName && (otherMeta as any)?.routing_target === 'staff' && Array.isArray((otherMeta as any)?.assigned_staff_ids)) {
            (otherMeta as any).assigned_staff_ids.forEach((sid: number) => directStaffIds.add(sid));
          }
        }

        const matchingStaffForThisUnit = staff_ids.filter((sid: number) => {
          if (directStaffIds.has(sid)) return false;
          const u = staffUnitMap[sid];
          return u && (u === baseUnit || u === uName.toLowerCase().trim());
        });
        const isAdminActor = user.role === 'admin' || user.role === 'director';
        if (isAdminActor || isCurrentHeadUnit || matchingStaffForThisUnit.length > 0) {
          (uMeta as any).assigned_staff_ids = matchingStaffForThisUnit;
          if (matchingStaffForThisUnit.length > 0) {
            const placeholders = matchingStaffForThisUnit.map(() => '?').join(',');
            const sRows = await db.prepare(
              `SELECT id, name FROM users WHERE id IN (${placeholders})`
            ).bind(...matchingStaffForThisUnit).all<any>();
            if (sRows?.results) {
              (uMeta as any).assigned_staff_names = sRows.results.map((r: any) => r.name);
            }
          } else {
            (uMeta as any).assigned_staff_names = [];
            if ((uMeta as any).status === 'accepted') {
              (uMeta as any).status = 'awaiting_head_assignment';
            }
          }
        }
      }
    }

    // If the acting user is the requester unit head (e.g. Azni from Social Media), update origin_staff
    const isRequesterHead =
      (additionalDataObj.requester_id && Number(user.id) === Number(additionalDataObj.requester_id)) ||
      (additionalDataObj.requester_unit && (
        userManagedUnits.some(mu => mu.toLowerCase().trim() === additionalDataObj.requester_unit.toLowerCase().trim()) ||
        (user.unit && user.unit.toLowerCase().trim() === additionalDataObj.requester_unit.toLowerCase().trim())
      ));

    if (isRequesterHead && Array.isArray(staff_ids)) {
      const originStaffId = staff_ids.find((sid: number) => {
        const u = staffUnitMap[sid];
        return u && additionalDataObj.requester_unit && u === additionalDataObj.requester_unit.toLowerCase().trim();
      });
      if (originStaffId) {
        additionalDataObj.origin_staff_id = originStaffId;
      }
    }
  }

  // Combine staff_ids with any staff assigned to direct-to-staff tracks in unit_assignments
  const allAssignedIds = new Set<number>();
  if (Array.isArray(staff_ids)) {
    staff_ids.forEach(id => {
      const n = Number(id);
      if (!isNaN(n) && n > 0) allAssignedIds.add(n);
    });
  }
  if (additionalDataObj?.unit_assignments) {
    for (const [_, trackMeta] of Object.entries(additionalDataObj.unit_assignments as any)) {
      if (Array.isArray(trackMeta?.assigned_staff_ids)) {
        trackMeta.assigned_staff_ids.forEach((id: any) => {
          const n = Number(id);
          if (!isNaN(n) && n > 0) allAssignedIds.add(n);
        });
      }
    }
  }
  const assignedStr = Array.from(allAssignedIds).join(',');

  // Merge staff_tasks into additional_data and prune tasks for removed staff
  if (staff_tasks && typeof staff_tasks === 'object') {
    additionalDataObj.staff_tasks = {
      ...(additionalDataObj.staff_tasks || {}),
      ...staff_tasks,
    };
  }
  const removedStaffIds = previousStaffIds.filter((pid: number) => !allAssignedIds.has(pid));
  if (additionalDataObj.staff_tasks && typeof additionalDataObj.staff_tasks === 'object') {
    for (const rid of removedStaffIds) {
      delete additionalDataObj.staff_tasks[rid];
      delete additionalDataObj.staff_tasks[String(rid)];
    }
  }

  // If this is an Inter-Unit job and handoff is not yet initialized, set initial turn to the Origin Staff (e.g. Azuin)
  if (isInterUnit && !additionalDataObj.handoff) {
    const originStaffId = additionalDataObj.origin_staff_id || additionalDataObj.requester_id;
    const originStaffName = additionalDataObj.origin_staff_name || additionalDataObj.requester_name;
    const originStaffUnit = additionalDataObj.requester_unit || '';

    if (originStaffId) {
      additionalDataObj.handoff = {
        current_holder_id: originStaffId,
        current_holder_name: originStaffName,
        current_holder_unit: originStaffUnit,
        last_action: 'INITIAL_DRAFTING',
        last_actor_id: originStaffId,
        last_actor_name: originStaffName,
        last_actor_unit: originStaffUnit,
        last_note: 'Initial drafting phase by origin unit staff.',
        last_draft_url: '',
        last_updated_at: new Date().toISOString(),
      };
    }
  }

  const additionalDataStr = JSON.stringify(additionalDataObj);

  // Automatically set status to staff_processing when staff is assigned
  let newStatus = request.status;
  let newStepName = request.current_step_name;

  if (isMultiUnit && additionalDataObj.unit_assignments) {
    const allManagerApproved = Object.values(additionalDataObj.unit_assignments as any).every(
      (uMeta: any) => uMeta?.manager_approved === true || uMeta?.routing_target === 'head_unit' || uMeta?.routing_target === 'staff' || uMeta?.status === 'accepted'
    );
    const allAccepted = Object.values(additionalDataObj.unit_assignments as any).every(
      (uMeta: any) => uMeta?.status === 'accepted' || (Array.isArray(uMeta?.assigned_staff_ids) && uMeta.assigned_staff_ids.length > 0)
    );

    if (allAccepted) {
      newStatus = 'staff_processing';
      newStepName = 'Staff Processing';
    } else if (allManagerApproved) {
      newStatus = 'manager_approval';
      newStepName = 'Unit Head Review & Staff Assignment';
    } else {
      newStatus = 'manager_approval';
      newStepName = 'Pending Secondary Manager Approval';
    }
  } else {
    if ((request.status === 'manager_approval' || request.status === 'pending') && Array.isArray(staff_ids) && staff_ids.length > 0) {
      newStatus = 'staff_processing';
      newStepName = 'Staff Processing';
    }
  }

  await db.prepare(`
    UPDATE job_requests SET assigned_staff_ids = ?, status = ?, current_step_name = ?, additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).bind(assignedStr, newStatus, newStepName, additionalDataStr, request.id).run();

  // Remove non-completed tasks (pending & in_progress) for staff members who were unassigned from the team
  for (const rid of removedStaffIds) {
    await db.prepare(
      `DELETE FROM job_tasks WHERE job_request_id = ? AND assigned_to_user_id = ? AND status != 'completed'`
    ).bind(request.id, rid).run();
  }

  // Ensure every assigned staff member has an individual task row in job_tasks
  for (const aid of allAssignedIds) {
    const existingTask = await db.prepare(
      `SELECT id FROM job_tasks WHERE job_request_id = ? AND assigned_to_user_id = ? LIMIT 1`
    ).bind(request.id, aid).first<{ id: number }>();

    let taskTitle = staff_tasks?.[aid] ? String(staff_tasks[aid]).trim() : '';
    if (!taskTitle && additionalDataObj?.unit_assignments) {
      for (const [_, uMeta] of Object.entries(additionalDataObj.unit_assignments as any)) {
        if (Array.isArray(uMeta?.assigned_staff_ids) && uMeta.assigned_staff_ids.includes(aid)) {
          taskTitle = uMeta.service_name ? `${uMeta.service_name} task` : 'Assigned Unit Task';
          break;
        }
      }
    }
    if (!taskTitle) taskTitle = 'Assigned Unit Task';

    if (!existingTask) {
      await db.prepare(
        `INSERT INTO job_tasks (job_request_id, title, assigned_to_user_id, assigned_by_user_id, status) VALUES (?, ?, ?, ?, 'pending')`
      ).bind(request.id, taskTitle, aid, user.id).run();
    } else if (staff_tasks?.[aid] && typeof staff_tasks[aid] === 'string' && staff_tasks[aid].trim()) {
      await db.prepare(
        `UPDATE job_tasks SET title = ? WHERE id = ?`
      ).bind(staff_tasks[aid].trim(), existingTask.id).run();
    }
  }

  let staffDetailsParts: string[] = [];
  if (Array.isArray(staff_ids) && staff_ids.length > 0) {
    const placeholders = staff_ids.map(() => '?').join(',');
    const { results: staffUsers } = await db.prepare(`
      SELECT id, name, email FROM users WHERE id IN (${placeholders})
    `).bind(...staff_ids).all<{ id: number; name: string; email: string }>();
    if (staffUsers && staffUsers.length > 0) {
      staffDetailsParts = staffUsers.map((u: any) => {
        const taskText = staff_tasks && staff_tasks[u.id] ? String(staff_tasks[u.id]).trim() : (additionalDataObj.staff_tasks?.[u.id] || '');
        return taskText ? `${u.name} (Task: "${taskText}")` : u.name;
      });

      const origin = new URL(c.req.url).origin;
      for (const sUser of staffUsers) {
        // Send email ONLY to newly assigned staff members (skip staff members who were already assigned previously)
        if (!previousStaffIds.includes(sUser.id)) {
          const sTask = staff_tasks && staff_tasks[sUser.id] ? String(staff_tasks[sUser.id]).trim() : (additionalDataObj.staff_tasks?.[sUser.id] || '');
          await notifyStaffAssignment({
            staffEmail: sUser.email,
            staffName: sUser.name,
            ticketNo: request.ticket_no,
            jobId: request.id,
            title: request.title,
            unit: request.unit,
            clientName: request.client_name,
            actorName: user.name,
            actorRole: user.is_unit_head && user.role !== 'manager' ? 'unit_head' : user.role,
            startDate: request.start_date,
            deadline: request.deadline,
            comment: sTask || 'You have been assigned to handle this project.',
            origin,
            env: c.env as unknown as MailerEnv,
          });
        }
      }
    }
  }

  const logComment = staffDetailsParts.length > 0
    ? `Updated team assignment to: ${staffDetailsParts.join(', ')}`
    : 'Updated team assignment: None';

  await db.prepare(`
    INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment, created_at)
    VALUES (?, 'UPDATE_TEAM', ?, ?, ?, datetime('now', '+8 hours'))
  `).bind(request.id, user.id, user.name, logComment).run();

  return c.json({ success: true, message: 'Assigned staff updated.' });
});

// POST /api/job-requests/:id/request-assistance - Staff requests assistance from another unit
jobRequestsRouter.post('/:id/request-assistance', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');
  const { target_unit, suggested_staff_id, task_description, notes } = await c.req.json();

  if (!target_unit || !task_description) {
    return c.json({ error: 'Target unit and task description are required.' }, 400);
  }

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  // Look up target unit and its head
  const targetUnitRow = await db.prepare(
    `SELECT u.id, u.name, u.head_id, h.name as head_name, h.email as head_email
     FROM units u
     LEFT JOIN users h ON u.head_id = h.id
     WHERE LOWER(TRIM(u.name)) = LOWER(TRIM(?))`
  ).bind(target_unit).first<any>();

  if (!targetUnitRow) {
    return c.json({ error: 'Target unit not found.' }, 404);
  }

  // Look up suggested staff name if provided
  let suggestedStaffName = null;
  if (suggested_staff_id) {
    const sStaff = await db.prepare('SELECT name FROM users WHERE id = ?').bind(Number(suggested_staff_id)).first<{ name: string }>();
    suggestedStaffName = sStaff?.name || null;
  }

  let addData: any = {};
  if (request.additional_data) {
    try {
      addData = typeof request.additional_data === 'object' ? request.additional_data : JSON.parse(request.additional_data);
    } catch (e) {}
  }

  if (!Array.isArray(addData.assistance_requests)) {
    addData.assistance_requests = [];
  }

  const userRoleOrUnit = user.unit || (
    user.role === 'manager' ? 'Manager' :
    user.role === 'admin' ? 'Admin' :
    user.role === 'head' ? 'Head Unit' :
    'Staff'
  );

  const newAssistanceReq = {
    id: 'ast_' + Date.now(),
    requester_id: user.id,
    requester_name: user.name,
    requester_unit: userRoleOrUnit,
    requester_role: user.role,
    target_unit: targetUnitRow.name,
    target_unit_id: targetUnitRow.id,
    head_id: targetUnitRow.head_id,
    head_name: targetUnitRow.head_name,
    suggested_staff_id: suggested_staff_id ? Number(suggested_staff_id) : null,
    suggested_staff_name: suggestedStaffName,
    task_description: task_description.trim(),
    notes: notes ? notes.trim() : '',
    status: 'pending', // pending, accepted, declined
    created_at: new Date().toISOString(),
  };

  addData.assistance_requests.push(newAssistanceReq);

  await db.prepare(
    `UPDATE job_requests SET additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
  ).bind(JSON.stringify(addData), request.id).run();

  const commentText = `${user.name} (${userRoleOrUnit}) requested assistance from Unit "${targetUnitRow.name}"${suggestedStaffName ? ` (Suggested staff: ${suggestedStaffName})` : ''} — Task: "${task_description.trim()}"`;

  await db.prepare(`
    INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment, created_at)
    VALUES (?, 'ASSISTANCE_REQUESTED', ?, ?, ?, datetime('now', '+8 hours'))
  `).bind(request.id, user.id, user.name, commentText).run();

  // Send email notification to target unit head if available
  if (targetUnitRow.head_email) {
    try {
      const origin = new URL(c.req.url).origin;
      const detailUrl = `${origin}/portal/job-requests/${request.id}`;
      await sendGmail({
        to: targetUnitRow.head_email,
        subject: `[ASSISTANCE REQUEST] #${request.ticket_no} - Support needed from ${targetUnitRow.name}`,
        env: c.env as unknown as MailerEnv,
        html: `
          <!DOCTYPE html>
          <html>
          <head><meta charset="utf-8"><title>Cross-Unit Assistance Request</title></head>
          <body style="margin:0; padding:0; background-color:#f8fafc; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;">
            <div style="display:none; max-height:0px; overflow:hidden;">
              ${user.name} requested assistance from ${targetUnitRow.name} for #${request.ticket_no}.
            </div>
            <div style="max-width: 580px; margin: 20px auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 20px; background-color: #ffffff;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
                <tr>
                  <td bgcolor="#4f46e5" style="background-color: #4f46e5; background-image: linear-gradient(135deg, #4338ca, #6366f1); padding: 28px; text-align: center; border-radius: 16px;">
                    <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 900; letter-spacing: -0.5px;">CROSS-UNIT ASSISTANCE REQUEST</h1>
                    <p style="color: #e0e7ff; margin: 6px 0 0 0; font-size: 12px; font-weight: 600;">Target Unit: ${targetUnitRow.name}</p>
                  </td>
                </tr>
              </table>
              <div style="padding: 24px 8px; text-align: left; color: #1e293b;">
                <p style="font-size: 14px; color: #475569;">Hello <strong>${targetUnitRow.head_name || 'Unit Head'}</strong>,</p>
                <p style="font-size: 14px; color: #475569; line-height: 1.6;">
                  <strong>${user.name}</strong> from <strong>${user.unit || 'Internal Team'}</strong> has requested collaboration/assistance from your unit (<strong>${targetUnitRow.name}</strong>) for project <strong>#${request.ticket_no} - ${request.title}</strong>.
                </p>
                <div style="background-color: #eef2ff; border-left: 4px solid #4f46e5; padding: 16px; border-radius: 12px; margin: 20px 0;">
                  <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Ticket Number:</strong> <span style="color: #4338ca; font-weight: 800;">#${request.ticket_no}</span></p>
                  <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Project Title:</strong> ${request.title}</p>
                  <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Scope / Task Needed:</strong> ${task_description.trim()}</p>
                  ${suggestedStaffName ? `<p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Suggested Staff:</strong> ${suggestedStaffName}</p>` : ''}
                  ${notes ? `<p style="margin: 0; font-size: 13px;"><strong>Additional Notes:</strong> ${notes.trim()}</p>` : ''}
                </div>
                <p style="font-size: 13px; color: #475569;">Please review and assign a staff member from your unit to assist on this project.</p>
                <div style="text-align: center; margin: 28px 0;">
                  <a href="${detailUrl}" style="background-color: #4f46e5; color: #ffffff; padding: 14px 28px; text-decoration: none; font-weight: 800; font-size: 14px; border-radius: 12px; display: inline-block;">
                    Review &amp; Assign Staff &rarr;
                  </a>
                </div>
                <hr style="border: 0; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
                <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">Official System Notification — CCI Request Portal</p>
              </div>
            </div>
          </body>
          </html>
        `,
      });
    } catch (e) {
      console.error('Failed to dispatch assistance request email:', e);
    }
  }

  return c.json({ success: true, message: 'Assistance request submitted successfully to Unit Head.', assistance_request: newAssistanceReq });
});

// POST /api/job-requests/:id/respond-assistance - Unit Head accepts or declines assistance request
jobRequestsRouter.post('/:id/respond-assistance', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');
  const { request_item_id, request_id, action, assigned_staff_id, task_description, decline_reason } = await c.req.json();
  const targetItemId = request_item_id || request_id;

  if (!targetItemId || !action || !['accept', 'decline'].includes(action)) {
    return c.json({ error: 'Invalid parameters.' }, 400);
  }

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  let addData: any = {};
  if (request.additional_data) {
    try {
      addData = typeof request.additional_data === 'object' ? request.additional_data : JSON.parse(request.additional_data);
    } catch (e) {}
  }

  const astList: any[] = Array.isArray(addData.assistance_requests) ? addData.assistance_requests : [];
  const astReq = astList.find((r: any) => r.id === targetItemId);

  if (!astReq) {
    return c.json({ error: 'Assistance request record not found.' }, 404);
  }

  // Authorization check: User must be unit head of target unit or admin
  // Managers and Directors are explicitly excluded to keep cross-unit assistance strictly between Unit Heads (Director has oversight/view only)
  if (user.role === 'manager' || user.is_acting_manager || user.role === 'director') {
    return c.json({ error: 'Unauthorized. Cross-unit assistance review is handled exclusively by the Head of ' + astReq.target_unit + '.' }, 403);
  }

  const userManagedUnits: string[] = (user as any).managed_units || (user.unit ? [user.unit] : []);
  const isTargetHead =
    (astReq.head_id && Number(user.id) === Number(astReq.head_id)) ||
    (Boolean(user.is_unit_head) && user.unit && user.unit.toLowerCase().trim() === astReq.target_unit?.toLowerCase().trim()) ||
    (Boolean(user.is_unit_head) && userManagedUnits.some(u => u.toLowerCase().trim() === astReq.target_unit?.toLowerCase().trim()));

  const isAuthorized = user.role === 'admin' || isTargetHead;

  if (!isAuthorized) {
    return c.json({ error: 'Unauthorized. Only the Head of ' + astReq.target_unit + ' or Admin can respond to this request.' }, 403);
  }

  if (action === 'accept') {
    if (!assigned_staff_id) {
      return c.json({ error: 'Please select a staff member to assign for this assistance.' }, 400);
    }

    const assignedStaff = await db.prepare(
      'SELECT id, name, email, unit FROM users WHERE id = ?'
    ).bind(Number(assigned_staff_id)).first<any>();

    if (!assignedStaff) {
      return c.json({ error: 'Assigned staff member not found.' }, 404);
    }

    astReq.status = 'accepted';
    astReq.assigned_staff_id = assignedStaff.id;
    astReq.assigned_staff_name = assignedStaff.name;
    astReq.assigned_by_id = user.id;
    astReq.assigned_by_name = user.name;
    astReq.accepted_at = new Date().toISOString();

    // Add this staff to assigned_staff_ids on the job request if not already present
    const currentStaffIds = request.assigned_staff_ids
      ? request.assigned_staff_ids.split(',').map((s: string) => Number(s.trim())).filter((n: number) => !isNaN(n))
      : [];

    if (!currentStaffIds.includes(assignedStaff.id)) {
      currentStaffIds.push(assignedStaff.id);
    }
    const updatedStaffIdsStr = currentStaffIds.join(',');

    // Store task in additional_data.staff_tasks
    if (!addData.staff_tasks) addData.staff_tasks = {};
    const taskText = task_description ? task_description.trim() : (astReq.task_description || 'Collaborative task assistance');
    addData.staff_tasks[assignedStaff.id] = taskText;

    // Initialize handoff if not yet set up
    if (!addData.handoff) {
      const originStaffId = currentStaffIds.find((id: number) => id !== assignedStaff.id) || user.id;
      const originUser = await db.prepare('SELECT name, unit FROM users WHERE id = ?').bind(originStaffId).first<any>();
      addData.handoff = {
        current_holder_id: originStaffId,
        current_holder_name: originUser?.name || 'Primary Staff',
        current_holder_unit: originUser?.unit || request.unit,
        last_action: 'COLLAB_STARTED',
        last_actor_id: user.id,
        last_actor_name: user.name,
        last_actor_unit: user.unit,
        last_note: `Collaboration initialized. ${user.name} assigned ${assignedStaff.name} (${assignedStaff.unit}) to assist.`,
        last_draft_url: '',
        last_updated_at: new Date().toISOString(),
      };
    }

    // Save updated job request
    await db.prepare(
      `UPDATE job_requests SET assigned_staff_ids = ?, additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).bind(updatedStaffIdsStr, JSON.stringify(addData), request.id).run();

    // Create a task row in job_tasks
    await db.prepare(
      `INSERT INTO job_tasks (job_request_id, title, assigned_to_user_id, assigned_by_user_id, status) VALUES (?, ?, ?, ?, 'pending')`
    ).bind(request.id, taskText, assignedStaff.id, user.id).run();

    // Workflow log
    const logComment = `${user.name} (Head of ${astReq.target_unit}) ACCEPTED assistance request and assigned ${assignedStaff.name} (${assignedStaff.unit}) — Task: "${taskText}"`;
    await db.prepare(`
      INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment, created_at)
      VALUES (?, 'ASSISTANCE_ACCEPTED', ?, ?, ?, datetime('now', '+8 hours'))
    `).bind(request.id, user.id, user.name, logComment).run();

    // Send notification email to assigned staff
    const origin = c.req.header('origin') || 'https://cdi-app.amanmana.workers.dev';
    try {
      await notifyStaffAssignment({
        staffEmail: assignedStaff.email,
        staffName: assignedStaff.name,
        ticketNo: request.ticket_no,
        title: request.title,
        unit: assignedStaff.unit || astReq.target_unit,
        clientName: request.client_name,
        actorName: user.name,
        actorRole: 'Head Unit',
        startDate: request.start_date,
        deadline: request.deadline,
        taskDescription: taskText,
        origin,
        env: c.env,
      });
    } catch (e) {
      console.error('Failed to notify assigned collaborator:', e);
    }

    return c.json({
      success: true,
      message: `Assistance accepted. ${assignedStaff.name} has been added to the project team.`,
      assigned_staff: assignedStaff,
    });
  } else {
    // Decline
    astReq.status = 'declined';
    astReq.declined_by_id = user.id;
    astReq.declined_by_name = user.name;
    astReq.decline_reason = decline_reason ? decline_reason.trim() : 'Unable to accommodate at this time';
    astReq.declined_at = new Date().toISOString();

    await db.prepare(
      `UPDATE job_requests SET additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).bind(JSON.stringify(addData), request.id).run();

    const logComment = `${user.name} (Head of ${astReq.target_unit}) DECLINED assistance request — Reason: "${astReq.decline_reason}"`;
    await db.prepare(`
      INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment, created_at)
      VALUES (?, 'ASSISTANCE_DECLINED', ?, ?, ?, datetime('now', '+8 hours'))
    `).bind(request.id, user.id, user.name, logComment).run();

    // Send email notification to requester (Rihan)
    try {
      const requesterUser = await db.prepare('SELECT email, name FROM users WHERE id = ?').bind(astReq.requester_id).first<{ email: string; name: string }>();
      if (requesterUser?.email) {
        const origin = c.req.header('origin') || 'https://cdi-app.amanmana.workers.dev';
        await sendGmail({
          to: requesterUser.email,
          subject: `[Assistance Declined] #${request.ticket_no} - Support request from ${astReq.target_unit}`,
          env: c.env,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 16px;">
              <h2 style="color: #e11d48; margin-top: 0;">Cross-Unit Assistance Declined</h2>
              <p>Hello <strong>${requesterUser.name}</strong>,</p>
              <p>Your cross-unit assistance request for <strong>#${request.ticket_no} - ${request.title}</strong> has been declined by <strong>${user.name}</strong> (Head of ${astReq.target_unit}).</p>
              <div style="background-color: #fff1f2; border-left: 4px solid #e11d48; padding: 12px 16px; margin: 16px 0; border-radius: 4px;">
                <p style="margin: 0 0 6px 0; color: #9f1239;"><strong>Reason for Decline:</strong></p>
                <p style="margin: 0; color: #4c0519; font-style: italic;">"${astReq.decline_reason}"</p>
              </div>
              <p style="color: #64748b; font-size: 13px;">You may review this project, discuss alternative arrangements with your unit head/manager, or request assistance from another unit if needed.</p>
              <a href="${origin}/portal/job-requests/${request.id}" style="display: inline-block; padding: 10px 20px; background-color: #475569; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: bold; margin-top: 10px;">View Project Ticket</a>
            </div>
          `,
        });
      }
    } catch (e) {
      console.error('Failed to dispatch assistance decline email:', e);
    }

    return c.json({ success: true, message: 'Assistance request declined.' });
  }
});

// POST /api/job-requests/:id/update-timeline - Update start and deadline dates
jobRequestsRouter.post('/:id/update-timeline', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');
  const { start_date, deadline, reason } = await c.req.json();

  const todayStr = new Date().toISOString().split('T')[0];
  if (deadline && String(deadline).trim() < todayStr) {
    return c.json({ error: 'Deadline cannot be earlier than today.' }, 400);
  }
  if (start_date && deadline && String(deadline).trim() < String(start_date).trim()) {
    return c.json({ error: 'Deadline cannot be earlier than start date.' }, 400);
  }

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  // Parse additional_data to inspect inter-unit requester origin
  let addData: any = {};
  if (request.additional_data) {
    try {
      addData = typeof request.additional_data === 'string' ? JSON.parse(request.additional_data) : request.additional_data;
    } catch {}
  }

  const isInterUnitJob = Boolean(addData.is_inter_unit || addData.requester_unit);
  const originDeptId = request.origin_department_id || (!isInterUnitJob ? request.department_id : null);
  const userDeptId = (user as any).managed_department_id || user.department_id || (user as any).acting_manager_department_id;
  const userManagedUnits: string[] = (user as any).managed_units || [];
  const userManagedUnitIds: number[] = (user as any).managed_unit_ids || [];

  const isSelfTask = Boolean(
    request.ticket_no?.startsWith('SELF') ||
    addData.is_direct_task ||
    addData.is_self_initiated ||
    (typeof request.client_name === 'string' && request.client_name.startsWith('Self-Initiated'))
  );

  const isUnitHeadForRequest = Boolean(user.is_unit_head) && (
    (request.unit_id && userManagedUnitIds.includes(Number(request.unit_id))) ||
    (request.unit && userManagedUnits.some((u: string) => u.toLowerCase().trim() === request.unit.toLowerCase().trim())) ||
    (request.unit_id && user.unit_id && String(user.unit_id) === String(request.unit_id)) ||
    (request.unit && user.unit && user.unit.toLowerCase().trim() === request.unit.toLowerCase().trim())
  );
  const isDeptManagerForRequest = (user.role === 'manager' || user.is_acting_manager) && Boolean(
    (request.department_id && userDeptId && String(request.department_id) === String(userDeptId)) ||
    (request.unit && userManagedUnits.some((u: string) => u.toLowerCase().trim() === request.unit.toLowerCase().trim()))
  );

  let canEditTimeline = false;
  if (isSelfTask) {
    // Opsyen B (Hybrid Creator Flexibility):
    // Admin, Director, Unit Head, Department Manager, or the actual Creator can edit timeline.
    // Staff assigned by a Head Unit / Manager (non-creator) remain Read-Only.
    let creatorId: number | null = addData.created_by_id ? Number(addData.created_by_id) : null;
    if (!creatorId) {
      const creatorLog = await db
        .prepare(`SELECT actor_id FROM workflow_logs WHERE job_request_id = ? AND action = 'SELF_TASK_CREATED' ORDER BY id ASC LIMIT 1`)
        .bind(request.id)
        .first<{ actor_id: number }>();
      if (creatorLog?.actor_id) {
        creatorId = Number(creatorLog.actor_id);
      }
    }
    const isCreator = Boolean(creatorId && Number(creatorId) === Number(user.id));
    canEditTimeline =
      user.role === 'admin' ||
      user.role === 'director' ||
      isUnitHeadForRequest ||
      isDeptManagerForRequest ||
      isCreator;
  } else if (user.role === 'admin' || user.role === 'director') {
    canEditTimeline = true;
  } else if (request.status === 'manager_approval') {
    // During review/approval stage, whoever has authority to review/assign can set the timeline
    canEditTimeline = WorkflowEngine.canUserPerformAction(request, user);
  } else if (isInterUnitJob) {
    const isOriginUnitHead = Boolean(user.is_unit_head) && (
      (addData.requester_unit && (
        userManagedUnits.some((u: string) => u.toLowerCase().trim() === addData.requester_unit.toLowerCase().trim()) ||
        (user.unit && user.unit.toLowerCase().trim() === addData.requester_unit.toLowerCase().trim())
      )) ||
      (addData.requester_id && Number(user.id) === Number(addData.requester_id))
    );
    const isOriginDeptManager = (user.role === 'manager' || user.is_acting_manager) && Boolean(originDeptId && userDeptId && String(originDeptId) === String(userDeptId));
    canEditTimeline = isOriginUnitHead || isOriginDeptManager;
  } else {
    canEditTimeline = isUnitHeadForRequest || isDeptManagerForRequest;
  }

  if (!canEditTimeline) {
    return c.json({ 
      error: 'Forbidden: Tarikh akhir (timeline) projek ini hanya boleh diubah oleh Ketua Unit, Pengurus, Pengarah, Pentadbir, atau pencipta asal tugasan kendiri.' 
    }, 403);
  }

  await db.prepare(`
    UPDATE job_requests SET start_date = ?, deadline = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).bind(start_date || null, deadline || null, request.id).run();

  const logComment = reason && reason.trim()
    ? `Updated project timeline: ${start_date} to ${deadline} — Reason: ${reason.trim()}`
    : `Updated project timeline: ${start_date} to ${deadline}`;

  await db.prepare(`
    INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment)
    VALUES (?, 'UPDATE_TIMELINE', ?, ?, ?)
  `).bind(request.id, user.id, user.name, logComment).run();

  return c.json({ success: true, message: 'Timeline updated.' });
});

// POST /api/job-requests/:id/unit-timeline - Update milestone timeline for a specific unit/service track
jobRequestsRouter.post('/:id/unit-timeline', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');
  const { unit_name, service_label, start_date, deadline, milestone_note } = await c.req.json();

  if (!unit_name && !service_label) {
    return c.json({ error: 'Unit or service identifier is required.' }, 400);
  }

  const todayStr = new Date().toISOString().split('T')[0];
  if (deadline && String(deadline).trim() < todayStr) {
    return c.json({ error: 'Milestone deadline cannot be earlier than today.' }, 400);
  }
  if (start_date && deadline && String(deadline).trim() < String(start_date).trim()) {
    return c.json({ error: 'Milestone deadline cannot be earlier than start date.' }, 400);
  }

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  let addData: any = {};
  if (request.additional_data) {
    try {
      addData = typeof request.additional_data === 'string' ? JSON.parse(request.additional_data) : request.additional_data;
    } catch {}
  }

  if (!addData.unit_assignments) {
    addData.unit_assignments = {};
  }

  // 1. Determine targetKey in unit_assignments
  let targetKey = unit_name;
  if (!addData.unit_assignments[targetKey]) {
    // Try finding by exact service_name or compound match
    const foundEntry = Object.entries(addData.unit_assignments).find(([k, v]: [string, any]) => {
      return k === unit_name ||
        (service_label && v?.service_name === service_label) ||
        v?.service_name === unit_name ||
        (service_label && k.endsWith(`— ${service_label}`)) ||
        k.endsWith(`— ${unit_name}`);
    });
    if (foundEntry) {
      targetKey = foundEntry[0];
    } else {
      addData.unit_assignments[targetKey] = {};
    }
  }

  addData.unit_assignments[targetKey].start_date = start_date || null;
  addData.unit_assignments[targetKey].deadline = deadline || null;
  if (milestone_note !== undefined) {
    addData.unit_assignments[targetKey].milestone_note = String(milestone_note).trim();
  }

  // 2. Also sync in selected_services for ONLY the matching service!
  if (Array.isArray(addData.selected_services)) {
    for (const s of addData.selected_services) {
      const sLabel = s.display_label || s.name;
      const sCompound = `${s.target_unit_name || s.name} — ${sLabel}`;
      const isMatch = sCompound === targetKey ||
        (service_label && sLabel === service_label) ||
        (service_label && s.name === service_label) ||
        s.name === targetKey ||
        (s.target_unit_name || s.name) === targetKey;

      if (isMatch) {
        s.start_date = start_date || null;
        s.deadline = deadline || null;
        if (milestone_note !== undefined) {
          s.milestone_note = String(milestone_note).trim();
        }
        break; // Stop after updating ONLY the matching service deliverable
      }
    }
  }

  await db.prepare('UPDATE job_requests SET additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .bind(JSON.stringify(addData), request.id)
    .run();

  const displayService = service_label || addData.unit_assignments[targetKey]?.service_name || targetKey;
  const logComment = `Updated deliverable milestone for [${displayService}]: Target ${deadline || 'N/A'}${milestone_note ? ` ("${String(milestone_note).trim()}")` : ''}`;
  await db.prepare(`
    INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment)
    VALUES (?, 'UPDATE_TIMELINE', ?, ?, ?)
  `).bind(request.id, user.id, user.name, logComment).run();

  return c.json({ success: true, message: 'Unit deliverable milestone updated' });
});

// POST /api/job-requests/:id/update-specifications - Update deliverable scope, intake specifications & head guidance
jobRequestsRouter.post('/:id/update-specifications', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');
  const { unit_name, service_label, scope, custom_fields, head_guidance_notes } = await c.req.json();

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  // Authorization check: Admin, Director, or matching Head of Unit
  const isAuthorized = Boolean(
    user.role === 'admin' ||
    user.role === 'director' ||
    user.is_unit_head
  );
  if (!isAuthorized) {
    return c.json({ error: 'Unauthorized to edit project specifications.' }, 403);
  }

  let addData: any = {};
  if (request.additional_data) {
    try {
      addData = typeof request.additional_data === 'string' ? JSON.parse(request.additional_data) : request.additional_data;
    } catch {}
  }

  if (!addData.unit_assignments) {
    addData.unit_assignments = {};
  }

  // Determine target key in unit_assignments
  let targetKey = unit_name || '';
  if (!addData.unit_assignments[targetKey]) {
    const foundEntry = Object.entries(addData.unit_assignments).find(([k, v]: [string, any]) => {
      return k === unit_name ||
        (service_label && v?.service_name === service_label) ||
        v?.service_name === unit_name ||
        (service_label && k.endsWith(`— ${service_label}`)) ||
        k.endsWith(`— ${unit_name}`);
    });
    if (foundEntry) {
      targetKey = foundEntry[0];
    } else if (unit_name) {
      addData.unit_assignments[targetKey] = {};
    }
  }

  if (targetKey && addData.unit_assignments[targetKey]) {
    if (scope !== undefined) {
      addData.unit_assignments[targetKey].scope = String(scope).trim();
    }
    if (custom_fields && typeof custom_fields === 'object') {
      addData.unit_assignments[targetKey].custom_fields = custom_fields;
    }
    if (head_guidance_notes !== undefined) {
      addData.unit_assignments[targetKey].head_guidance_notes = String(head_guidance_notes).trim();
    }
    addData.unit_assignments[targetKey].specifications_updated_by = user.name;
    addData.unit_assignments[targetKey].specifications_updated_at = new Date().toISOString();
  }

  // Also sync in selected_services
  if (Array.isArray(addData.selected_services)) {
    for (const s of addData.selected_services) {
      const sLabel = s.display_label || s.name;
      const sCompound = `${s.target_unit_name || s.name} — ${sLabel}`;
      const isMatch = sCompound === targetKey ||
        (service_label && sLabel === service_label) ||
        (service_label && s.name === service_label) ||
        s.name === targetKey ||
        (s.target_unit_name || s.name) === targetKey;

      if (isMatch) {
        if (scope !== undefined) {
          s.scope = String(scope).trim();
        }
        if (custom_fields && typeof custom_fields === 'object') {
          s.fields = custom_fields;
        }
        if (head_guidance_notes !== undefined) {
          s.head_guidance_notes = String(head_guidance_notes).trim();
        }
        s.specifications_updated_by = user.name;
        s.specifications_updated_at = new Date().toISOString();
        break;
      }
    }
  }

  // Also sync top-level additional_data & additional_data.custom_fields
  if (custom_fields && typeof custom_fields === 'object') {
    if (!addData.custom_fields || typeof addData.custom_fields !== 'object') {
      addData.custom_fields = {};
    }
    Object.assign(addData.custom_fields, custom_fields);

    // Also update any matching top-level keys in additional_data
    for (const [k, v] of Object.entries(custom_fields)) {
      if (addData[k] !== undefined) {
        addData[k] = v;
      }
    }
  }

  if (scope !== undefined && String(scope).trim()) {
    addData.scope = String(scope).trim();
  }
  if (head_guidance_notes !== undefined) {
    addData.head_guidance_notes = String(head_guidance_notes).trim();
  }

  const newDescription = (scope !== undefined && String(scope).trim()) ? String(scope).trim() : request.description;

  await db.prepare('UPDATE job_requests SET description = ?, additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .bind(newDescription, JSON.stringify(addData), request.id)
    .run();

  const displayService = service_label || addData.unit_assignments?.[targetKey]?.service_name || targetKey || 'Service';
  const roleLabel = user.role === 'admin' ? 'Admin' : 'Head of Unit';
  const logComment = `${user.name} (${roleLabel}) updated project deliverables & specifications for [${displayService}]`;
  await db.prepare(`
    INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment)
    VALUES (?, 'UPDATE_SPECIFICATIONS', ?, ?, ?)
  `).bind(request.id, user.id, user.name, logComment).run();

  return c.json({ success: true, message: 'Specifications updated successfully.' });
});

// POST /api/job-requests/:id/report - Staff submit note/report
jobRequestsRouter.post('/:id/report', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');
  const { report_text } = await c.req.json();

  if (!report_text) return c.json({ error: 'Report text is required.' }, 400);

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  // Insert into staff_reports table (ignore if fail)
  try {
    await db.prepare(`
      INSERT INTO staff_reports (job_request_id, staff_id, report_text)
      VALUES (?, ?, ?)
    `).bind(request.id, user.id, report_text).run();
  } catch (e) {
    try {
      await db.prepare(`
        INSERT INTO job_staff_reports (job_request_id, staff_id, report_text)
        VALUES (?, ?, ?)
      `).bind(request.id, user.id, report_text).run();
    } catch (e2) {}
  }

  // Insert into workflow_logs for activity history
  await db.prepare(`
    INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment)
    VALUES (?, 'REPORTED', ?, ?, ?)
  `).bind(request.id, user.id, user.name, report_text).run();

  return c.json({ success: true, message: 'Report added.' });
});

// PUT /api/job-requests/reports/:reportId - Update staff report
jobRequestsRouter.put('/reports/:reportId', async (c) => {
  const db = c.env.DB;
  const reportId = c.req.param('reportId');
  const { report_text } = await c.req.json();

  if (!report_text) return c.json({ error: 'Report text is required.' }, 400);

  try {
    await db.prepare('UPDATE staff_reports SET report_text = ? WHERE id = ?').bind(report_text, reportId).run();
  } catch (e) {
    try {
      await db.prepare('UPDATE job_staff_reports SET report_text = ? WHERE id = ?').bind(report_text, reportId).run();
    } catch (e2) {}
  }

  return c.json({ success: true, message: 'Report updated.' });
});

// DELETE /api/job-requests/reports/:reportId - Delete staff report
jobRequestsRouter.delete('/reports/:reportId', async (c) => {
  const db = c.env.DB;
  const reportId = c.req.param('reportId');

  try {
    await db.prepare('DELETE FROM staff_reports WHERE id = ?').bind(reportId).run();
  } catch (e) {
    try {
      await db.prepare('DELETE FROM job_staff_reports WHERE id = ?').bind(reportId).run();
    } catch (e2) {}
  }

  return c.json({ success: true, message: 'Report deleted.' });
});

// POST /api/job-requests/:id/mark-done - Staff mark their part as done
jobRequestsRouter.post('/:id/mark-done', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  // Update tasks assigned to this staff
  await db.prepare(`
    UPDATE job_tasks SET status = 'completed' WHERE job_request_id = ? AND assigned_to_user_id = ?
  `).bind(request.id, user.id).run();

  // Insert into workflow_logs
  await db.prepare(`
    INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment)
    VALUES (?, 'STAFF_DONE', ?, ?, ?)
  `).bind(request.id, user.id, user.name, `${user.name} marked their part as completed.`).run();

  // Check if ALL assigned staff members have completed their part
  let allDone = true;
  if (request.assigned_staff_ids) {
    const assignedStaffIds = request.assigned_staff_ids.split(',').map((id: string) => Number(id.trim()));
    
    // Get distinct actors who did STAFF_DONE for this job request
    const { results } = await db.prepare(`
      SELECT DISTINCT actor_id FROM workflow_logs 
      WHERE job_request_id = ? AND action = 'STAFF_DONE'
    `).bind(request.id).all();
    
    const doneStaffIds = (results || []).map((r: any) => Number(r.actor_id));
    
    for (const staffId of assignedStaffIds) {
      if (!doneStaffIds.includes(staffId)) {
        allDone = false;
        break;
      }
    }
  }

  let additionalDataObj: any = null;
  if (request.additional_data) {
    try {
      additionalDataObj = typeof request.additional_data === 'object' ? request.additional_data : JSON.parse(request.additional_data);
    } catch (e) {}
  }

  // Check if Multi-Unit job: all units must be approved and all units must have assigned staff
  const isMultiUnit = Boolean(
    request.ticket_no?.startsWith('MU') ||
    request.request_type === 'multi_unit' ||
    (additionalDataObj && (additionalDataObj.is_multi_unit === 1 || additionalDataObj.is_multi_unit === true))
  );

  let multiUnitAllApprovedAndAssigned = true;
  if (isMultiUnit && additionalDataObj?.unit_assignments) {
    const units = Object.values(additionalDataObj.unit_assignments) as any[];
    const allApproved = units.every((u: any) => u?.manager_approved === true || u?.routing_target === 'head_unit' || u?.routing_target === 'staff' || u?.status === 'accepted');
    const allAssigned = units.every((u: any) => Array.isArray(u?.assigned_staff_ids) && u.assigned_staff_ids.length > 0);
    if (!allApproved || !allAssigned) {
      multiUnitAllApprovedAndAssigned = false;
    }
  }

  // For Inter-Unit jobs still in manager_approval, never mark the whole job completed —
  // the target unit staff haven't been assigned or worked yet.
  const isInterUnitManagerApproval = Boolean(
    request.status === 'manager_approval' &&
    (request.ticket_no?.startsWith('IU') ||
     request.request_type === 'inter_unit' ||
     (additionalDataObj && (additionalDataObj.is_inter_unit === 1 || additionalDataObj.is_inter_unit === true)))
  );

  const isMultiUnitPendingOtherUnits = Boolean(
    isMultiUnit && (!multiUnitAllApprovedAndAssigned || request.status === 'manager_approval')
  );

  if (allDone && !isInterUnitManagerApproval && !isMultiUnitPendingOtherUnits) {
    if (additionalDataObj) {
      if (additionalDataObj.handoff) {
        additionalDataObj.handoff.current_holder_id = null;
        additionalDataObj.handoff.last_action = 'COMPLETED';
        additionalDataObj.handoff.last_updated_at = new Date().toISOString();
      }
      await db.prepare(`
        UPDATE job_requests SET status = 'completed', current_step_name = 'Completed', additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `).bind(JSON.stringify(additionalDataObj), request.id).run();
    } else {
      await db.prepare(`
        UPDATE job_requests SET status = 'completed', current_step_name = 'Completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `).bind(request.id).run();
    }

    // Automatically email the client when all assigned staff finish and the job reaches 100% Completed
    if (request.status !== 'completed' && request.client_email) {
      const origin = c.req.header('origin') || 'https://ccirequest.com';
      await notifyClientCompletion({
        clientEmail: request.client_email,
        clientName: request.client_name,
        ticketNo: request.ticket_no,
        title: request.title,
        unit: request.unit,
        completedBy: user.name,
        notes: comment || undefined,
        origin,
        env: c.env,
      });
    }
  } else {
    // If this is an Inter-Unit job, automatically advance the active turn to the remaining pending collaborator
    const isInterUnit = Boolean(
      request.ticket_no?.startsWith('IU') ||
      request.request_type === 'inter_unit' ||
      (request.additional_data && (typeof request.additional_data === 'object' ? request.additional_data.is_inter_unit : String(request.additional_data).includes('is_inter_unit')))
    );

    if (isInterUnit && request.assigned_staff_ids) {
      const assignedStaffIds = request.assigned_staff_ids.split(',').map((id: string) => Number(id.trim())).filter((n: number) => !isNaN(n));
      const { results: doneLogs } = await db.prepare(`
        SELECT DISTINCT actor_id FROM workflow_logs 
        WHERE job_request_id = ? AND action = 'STAFF_DONE'
      `).bind(request.id).all();
      const doneStaffIds = (doneLogs || []).map((r: any) => Number(r.actor_id));
      const pendingStaffIds = assignedStaffIds.filter((sid: number) => !doneStaffIds.includes(sid));

      if (pendingStaffIds.length > 0) {
        const nextStaffId = pendingStaffIds[0];
        const nextStaff = await db.prepare(
          'SELECT id, name, unit FROM users WHERE id = ?'
        ).bind(nextStaffId).first<{ id: number; name: string; unit: string }>();

        if (nextStaff) {
          let additionalDataObj: any = {};
          if (request.additional_data) {
            try {
              additionalDataObj = typeof request.additional_data === 'object' ? request.additional_data : JSON.parse(request.additional_data);
            } catch (e) {}
          }

          additionalDataObj.handoff = {
            current_holder_id: nextStaff.id,
            current_holder_name: nextStaff.name,
            current_holder_unit: nextStaff.unit || '',
            last_action: 'COLLABORATOR_FINALIZED',
            last_actor_id: user.id,
            last_actor_name: user.name,
            last_actor_unit: user.unit || '',
            last_note: `${user.name} has finalized their portion of the project. Turn passed to ${nextStaff.name}.`,
            last_draft_url: additionalDataObj.handoff?.last_draft_url || '',
            last_updated_at: new Date().toISOString(),
          };

          await db.prepare(`
            UPDATE job_requests SET additional_data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
          `).bind(JSON.stringify(additionalDataObj), request.id).run();
        }
      }
    }
  }

  return c.json({ success: true, message: 'Part marked as done.' });
});

// POST /api/job-requests/:id/handoff - Staff collaborative handoff & revision request
jobRequestsRouter.post('/:id/handoff', async (c) => {
  try {
    const db = c.env.DB;
    const user = c.get('user');
    const idParam = c.req.param('id');
    const body = await c.req.json().catch(() => ({}));
    const { action_type, target_staff_id, note, draft_url } = body;

    if (!action_type || !target_staff_id) {
      return c.json({ error: 'Action type and target collaborator staff member are required.' }, 400);
    }

    const request = await findJobRequest(db, idParam);
    if (!request) return c.json({ error: 'Job request not found' }, 404);

    // Check target user exists
    const targetUser = await db.prepare(
      'SELECT id, name, email, unit FROM users WHERE id = ?'
    ).bind(Number(target_staff_id)).first<{ id: number; name: string; email: string; unit: string }>();

    if (!targetUser) {
      return c.json({ error: 'Target collaborator not found.' }, 404);
    }

    // Parse additional_data
    let additionalDataObj: any = {};
    if (request.additional_data) {
      try {
        additionalDataObj = JSON.parse(request.additional_data);
      } catch (e) {}
    }

    const nowIso = new Date().toISOString();
    const isRevision = action_type === 'request_revision';

    // Update handoff state
    additionalDataObj.handoff = {
      current_holder_id: targetUser.id,
      current_holder_name: targetUser.name,
      current_holder_unit: targetUser.unit,
      last_action: isRevision ? 'REVISION_REQUESTED' : 'HANDOFF_PASSED',
      last_actor_id: user.id,
      last_actor_name: user.name,
      last_actor_unit: user.unit,
      last_note: note ? String(note).trim() : '',
      last_draft_url: draft_url ? String(draft_url).trim() : '',
      last_updated_at: nowIso,
    };

    const updatedAdditionalDataStr = JSON.stringify(additionalDataObj);

    // Ensure request is in staff_processing
    await db.prepare(`
      UPDATE job_requests
      SET additional_data = ?,
          status = 'staff_processing',
          current_step_name = 'Staff Processing',
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(updatedAdditionalDataStr, request.id).run();

    // Whenever work is handed over or revision requested to a collaborator,
    // reset target staff's STAFF_DONE log so their status returns to OPEN/PENDING
    // and they can view the action buttons, work on it, and mark completed again.
    await db.prepare(`
      DELETE FROM workflow_logs
      WHERE job_request_id = ? AND action = 'STAFF_DONE' AND actor_id = ?
    `).bind(request.id, targetUser.id).run();

    // Record workflow log
    const logAction = isRevision ? 'COLLAB_REVISION_REQUEST' : 'COLLAB_HANDOFF';
    const senderRoleOrUnit = user.unit || (user.role === 'manager' ? 'Manager' : user.role === 'admin' ? 'Admin' : 'Staff');
    const actionLabel = isRevision
      ? `${user.name} (${senderRoleOrUnit}) requested revisions/review from ${targetUser.name} (${targetUser.unit || 'Collaborator'})`
      : `${user.name} (${senderRoleOrUnit}) handed over work to ${targetUser.name} (${targetUser.unit || 'Collaborator'})`;

    const fullComment = note && note.trim()
      ? `${actionLabel} — Note: "${note.trim()}"${draft_url ? ` | Draft/Reference: ${draft_url.trim()}` : ''}`
      : `${actionLabel}${draft_url ? ` — Draft/Reference: ${draft_url.trim()}` : ''}`;

    await db.prepare(`
      INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment, created_at)
      VALUES (?, ?, ?, ?, ?, datetime('now', '+8 hours'))
    `).bind(request.id, logAction, user.id, user.name, fullComment).run();

    return c.json({
      success: true,
      message: isRevision
        ? `Revision request sent to ${targetUser.name}.`
        : `Work handed over to ${targetUser.name}.`,
      handoff: additionalDataObj.handoff,
    });
  } catch (err: any) {
    console.error('Error in /api/job-requests/:id/handoff:', err);
    return c.json({ error: `Internal error processing handoff: ${err?.message || err}` }, 500);
  }
});

// POST /api/job-requests/:id/reset-dev - Dev reset request to Pending Approval
jobRequestsRouter.post('/:id/reset-dev', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');

  const request = await findJobRequest(db, idParam);
  if (!request) return c.json({ error: 'Job request not found' }, 404);

  // Reset status to manager_approval and step to Manager Review
  await db.prepare(`
    UPDATE job_requests 
    SET status = 'manager_approval', 
        current_step_name = 'Manager Review', 
        updated_at = CURRENT_TIMESTAMP 
    WHERE id = ?
  `).bind(request.id).run();

  // Clear workflow_logs for STAFF_DONE if any
  await db.prepare(`
    DELETE FROM workflow_logs 
    WHERE job_request_id = ? AND action = 'STAFF_DONE'
  `).bind(request.id).run();

  // Log DEV_RESET action
  await db.prepare(`
    INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
    VALUES (?, 'DEV_RESET', ?, ?, ?, 'Manager Review', 'Developer reset project status back to Pending Manager Approval')
  `).bind(request.id, user.id, user.name, request.current_step_name || 'In Progress').run();

  return c.json({ success: true, message: 'Request status reset to Pending Approval.' });
});

// =========================================================================
// PROJECT REFERENCE ATTACHMENTS (Cloudflare R2 + D1 job_attachments)
// =========================================================================
const MAX_ATTACHMENTS_PER_JOB = 10;
const MAX_LINKS_PER_JOB = 10;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_DOC_BYTES = 5 * 1024 * 1024;   // 5 MB

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
]);

const EXT_TO_MIME: Record<string, { mime: string; type: 'image' | 'document' }> = {
  jpg: { mime: 'image/jpeg', type: 'image' },
  jpeg: { mime: 'image/jpeg', type: 'image' },
  png: { mime: 'image/png', type: 'image' },
  webp: { mime: 'image/webp', type: 'image' },
  pdf: { mime: 'application/pdf', type: 'document' },
  doc: { mime: 'application/msword', type: 'document' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', type: 'document' },
  xls: { mime: 'application/vnd.ms-excel', type: 'document' },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', type: 'document' },
  ppt: { mime: 'application/vnd.ms-powerpoint', type: 'document' },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', type: 'document' },
  txt: { mime: 'text/plain', type: 'document' },
  csv: { mime: 'text/csv', type: 'document' },
};

async function ensureAttachmentsTable(db: D1Database) {
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS job_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_request_id INTEGER NOT NULL,
      r2_key TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      external_url TEXT,
      uploaded_by_user_id INTEGER,
      uploaded_by_name TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (job_request_id) REFERENCES job_requests(id) ON DELETE CASCADE
    )
  `).run();

  // Safely add external_url column if upgrading an existing table
  try {
    await db.prepare('ALTER TABLE job_attachments ADD COLUMN external_url TEXT').run();
  } catch {
    // Column already exists
  }
}

function formatAttachmentBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// GET /api/job-requests/:id/attachments - List internal project attachments
jobRequestsRouter.get('/:id/attachments', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  if (!user || user.role === 'client') {
    return c.json({ error: 'Attachments are restricted to internal members.' }, 403);
  }

  const request = await findJobRequest(db, c.req.param('id'));
  if (!request) {
    return c.json({ error: 'Job request not found.' }, 404);
  }

  await ensureAttachmentsTable(db);

  const { results } = await db.prepare(`
    SELECT id, job_request_id, r2_key, file_name, file_type, mime_type, file_size, external_url, uploaded_by_user_id, uploaded_by_name, created_at
    FROM job_attachments
    WHERE job_request_id = ?
    ORDER BY id DESC
  `).bind(request.id).all<any>();

  const attachments = (results || []).map((row: any) => {
    if (row.file_type === 'link') {
      const linkUrl = row.external_url || '';
      return {
        ...row,
        url: linkUrl,
        download_url: linkUrl,
      };
    }
    const storedName = String(row.r2_key || '').split('/').pop() || '';
    const baseUrl = `/api/media/attachment/${request.id}/${encodeURIComponent(storedName)}`;
    return {
      ...row,
      url: baseUrl,
      download_url: `${baseUrl}?download=1`,
    };
  });

  return c.json({
    success: true,
    attachments,
    limit: MAX_ATTACHMENTS_PER_JOB,
    link_limit: MAX_LINKS_PER_JOB,
  });
});

// POST /api/job-requests/:id/attachments/link - Share an external cloud/video link
jobRequestsRouter.post('/:id/attachments/link', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  if (!user || user.role === 'client') {
    return c.json({ error: 'Only internal members can share links.' }, 403);
  }

  const request = await findJobRequest(db, c.req.param('id'));
  if (!request) {
    return c.json({ error: 'Job request not found.' }, 404);
  }

  await ensureAttachmentsTable(db);

  const countRow = await db.prepare("SELECT COUNT(*) as total FROM job_attachments WHERE job_request_id = ? AND file_type = 'link'")
    .bind(request.id)
    .first<{ total: number }>();
  if ((countRow?.total || 0) >= MAX_LINKS_PER_JOB) {
    return c.json({ error: `Maximum limit of ${MAX_LINKS_PER_JOB} shared links per project reached.` }, 400);
  }

  try {
    const body = await c.req.json();
    let rawUrl = String(body?.url || '').trim();
    const rawTitle = String(body?.title || '').trim();

    if (!rawUrl) {
      return c.json({ error: 'Please enter a valid URL.' }, 400);
    }
    if (!/^https?:\/\//i.test(rawUrl)) {
      rawUrl = `https://${rawUrl}`;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return c.json({ error: 'Invalid URL format. Please include a valid web address (e.g. https://drive.google.com/...).' }, 400);
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return c.json({ error: 'Only http:// and https:// links are allowed.' }, 400);
    }

    const safeUrl = parsed.toString();
    const label = (rawTitle || parsed.hostname.replace(/^www\./, '')).replace(/[\r\n"]/g, '').slice(0, 160);

    const insertRes = await db.prepare(`
      INSERT INTO job_attachments (job_request_id, r2_key, file_name, file_type, mime_type, file_size, external_url, uploaded_by_user_id, uploaded_by_name, created_at)
      VALUES (?, '', ?, 'link', 'text/uri-list', 0, ?, ?, ?, datetime('now', '+8 hours'))
    `).bind(
      request.id,
      label,
      safeUrl,
      user.id,
      user.name
    ).run();

    await db.prepare(`
      INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment, created_at)
      VALUES (?, 'ATTACHMENT_ADDED', ?, ?, ?, datetime('now', '+8 hours'))
    `).bind(
      request.id,
      user.id,
      user.name,
      `Shared link: "${label}" (${safeUrl})`
    ).run();

    return c.json({
      success: true,
      attachment: {
        id: insertRes.meta.last_row_id,
        job_request_id: request.id,
        r2_key: '',
        file_name: label,
        file_type: 'link',
        mime_type: 'text/uri-list',
        file_size: 0,
        external_url: safeUrl,
        uploaded_by_user_id: user.id,
        uploaded_by_name: user.name,
        created_at: new Date().toISOString(),
        url: safeUrl,
        download_url: safeUrl,
      },
    });
  } catch (err: any) {
    console.error('Error adding shared link:', err);
    return c.json({ error: `Failed to save shared link: ${err?.message || err}` }, 500);
  }
});

// POST /api/job-requests/:id/attachments - Upload an internal project attachment to R2
jobRequestsRouter.post('/:id/attachments', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  if (!user || user.role === 'client') {
    return c.json({ error: 'Only internal members can upload attachments.' }, 403);
  }

  const request = await findJobRequest(db, c.req.param('id'));
  if (!request) {
    return c.json({ error: 'Job request not found.' }, 404);
  }

  await ensureAttachmentsTable(db);

  // Enforce per-project R2 file attachment count limit (links do not consume R2 file slots)
  const countRow = await db.prepare("SELECT COUNT(*) as total FROM job_attachments WHERE job_request_id = ? AND file_type IN ('image', 'document')")
    .bind(request.id)
    .first<{ total: number }>();
  if ((countRow?.total || 0) >= MAX_ATTACHMENTS_PER_JOB) {
    return c.json({ error: `Maximum limit of ${MAX_ATTACHMENTS_PER_JOB} attachments per project reached.` }, 400);
  }

  try {
    const formData = await c.req.formData();
    const file = formData.get('file') as File | null;
    if (!file || typeof file === 'string') {
      return c.json({ error: 'No file uploaded.' }, 400);
    }

    const originalName = (file.name || 'attachment').replace(/[\r\n"]/g, '').trim().slice(0, 180) || 'attachment';
    const ext = originalName.includes('.') ? originalName.split('.').pop()!.toLowerCase() : '';
    const rawMime = (file.type || '').toLowerCase();

    let resolvedType: 'image' | 'document' | null = null;
    let resolvedMime = rawMime;

    if (ALLOWED_IMAGE_MIMES.has(rawMime)) {
      resolvedType = 'image';
    } else if (ALLOWED_DOC_MIMES.has(rawMime)) {
      resolvedType = 'document';
    } else if (ext && EXT_TO_MIME[ext]) {
      resolvedType = EXT_TO_MIME[ext].type;
      resolvedMime = EXT_TO_MIME[ext].mime;
    }

    if (!resolvedType) {
      return c.json({
        error: 'Unsupported file format. Allowed: JPG, PNG, WebP, PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, CSV.',
      }, 400);
    }

    const maxBytes = resolvedType === 'image' ? MAX_IMAGE_BYTES : MAX_DOC_BYTES;
    if (file.size > maxBytes) {
      const limitLabel = resolvedType === 'image' ? '2 MB' : '5 MB';
      return c.json({
        error: `File "${originalName}" exceeds the ${limitLabel} limit (${formatAttachmentBytes(file.size)}). Please upload it to cloud storage (e.g. Google Drive or OneDrive) and share it using the "+ Link" button instead.`,
      }, 400);
    }

    const safeExt = ext && EXT_TO_MIME[ext] ? ext : (resolvedType === 'image' ? 'webp' : 'bin');
    const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const storedFilename = `att_${uniqueSuffix}.${safeExt}`;
    const r2Key = `attachments/job-${request.id}/${storedFilename}`;

    const arrayBuffer = await file.arrayBuffer();
    await c.env.R2.put(r2Key, arrayBuffer, {
      httpMetadata: {
        contentType: resolvedMime || 'application/octet-stream',
      },
      customMetadata: {
        originalName,
        uploadedBy: user.name || 'Internal Member',
      },
    });

    const insertRes = await db.prepare(`
      INSERT INTO job_attachments (job_request_id, r2_key, file_name, file_type, mime_type, file_size, uploaded_by_user_id, uploaded_by_name, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+8 hours'))
    `).bind(
      request.id,
      r2Key,
      originalName,
      resolvedType,
      resolvedMime,
      file.size,
      user.id,
      user.name
    ).run();

    // Log attachment upload in Activity History
    await db.prepare(`
      INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment, created_at)
      VALUES (?, 'ATTACHMENT_ADDED', ?, ?, ?, datetime('now', '+8 hours'))
    `).bind(
      request.id,
      user.id,
      user.name,
      `Attached ${resolvedType}: "${originalName}" (${formatAttachmentBytes(file.size)})`
    ).run();

    const baseUrl = `/api/media/attachment/${request.id}/${encodeURIComponent(storedFilename)}`;
    return c.json({
      success: true,
      attachment: {
        id: insertRes.meta.last_row_id,
        job_request_id: request.id,
        r2_key: r2Key,
        file_name: originalName,
        file_type: resolvedType,
        mime_type: resolvedMime,
        file_size: file.size,
        uploaded_by_user_id: user.id,
        uploaded_by_name: user.name,
        created_at: new Date().toISOString(),
        url: baseUrl,
        download_url: `${baseUrl}?download=1`,
      },
    });
  } catch (err: any) {
    console.error('Error uploading project attachment:', err);
    return c.json({ error: `Failed to upload attachment: ${err?.message || err}` }, 500);
  }
});

// DELETE /api/job-requests/:id/attachments/:attachmentId - Delete attachment from R2 + D1
jobRequestsRouter.delete('/:id/attachments/:attachmentId', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  if (!user || user.role === 'client') {
    return c.json({ error: 'Unauthorized.' }, 403);
  }

  const request = await findJobRequest(db, c.req.param('id'));
  if (!request) {
    return c.json({ error: 'Job request not found.' }, 404);
  }

  await ensureAttachmentsTable(db);

  const attachmentId = Number(c.req.param('attachmentId'));
  const att = await db.prepare('SELECT * FROM job_attachments WHERE id = ? AND job_request_id = ?')
    .bind(attachmentId, request.id)
    .first<any>();

  if (!att) {
    return c.json({ error: 'Attachment not found.' }, 404);
  }

  const canDelete =
    att.uploaded_by_user_id === user.id ||
    ['admin', 'director', 'manager'].includes(user.role) ||
    Boolean((user as any).is_acting_manager) ||
    Boolean((user as any).is_unit_head);

  if (!canDelete) {
    return c.json({ error: 'Permission denied. Only the uploader, Admin, Director, Manager, or Unit Head can delete attachments.' }, 403);
  }

  try {
    if (att.r2_key) {
      await c.env.R2.delete(att.r2_key).catch((e) => console.warn('R2 delete warning:', e));
    }
    await db.prepare('DELETE FROM job_attachments WHERE id = ?').bind(att.id).run();

    // Log attachment deletion in Activity History
    await db.prepare(`
      INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment, created_at)
      VALUES (?, 'ATTACHMENT_DELETED', ?, ?, ?, datetime('now', '+8 hours'))
    `).bind(
      request.id,
      user.id,
      user.name,
      `Deleted ${att.file_type}: "${att.file_name}"`
    ).run();

    return c.json({ success: true, message: 'Attachment deleted successfully.' });
  } catch (err: any) {
    console.error('Error deleting attachment:', err);
    return c.json({ error: `Failed to delete attachment: ${err?.message || err}` }, 500);
  }
});

// POST /api/job-requests/:id/mihub-sync - Manually sync reviewed Corporate Event details to MI-HUB via Power Automate
jobRequestsRouter.post('/:id/mihub-sync', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');

  const request = await findJobRequest(db, idParam);
  if (!request) {
    return c.json({ error: 'Job request not found.' }, 404);
  }

  const userUnitLower = String(user?.unit || '').toLowerCase();
  const isCorpEventMember =
    Number((user as any)?.unit_id) === 15 ||
    userUnitLower.includes('corporate event') ||
    userUnitLower.includes('event');
  const isAssignedStaff = String(request.assigned_staff_ids || '')
    .split(',')
    .map((s) => s.trim())
    .includes(String(user?.id || ''));

  const canSync =
    ['admin', 'director', 'manager'].includes(user?.role || '') ||
    Boolean((user as any)?.is_acting_manager) ||
    isCorpEventMember ||
    isAssignedStaff;

  if (!canSync) {
    return c.json(
      { error: 'Permission denied: Only Corporate Event staff/head, managers, or admins can sync to MI-HUB.' },
      403
    );
  }

  let body: { payload?: Record<string, any>; force_resync?: boolean };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body.' }, 400);
  }

  const payload = body?.payload;
  if (!payload || typeof payload !== 'object' || !String(payload.event_title || '').trim()) {
    return c.json({ error: 'Event Title is required before syncing to MI-HUB.' }, 400);
  }

  // Parse existing additional_data first to enforce strict One-Time Sync Lock
  let addData: Record<string, any> = {};
  try {
    addData = request.additional_data
      ? typeof request.additional_data === 'string'
        ? JSON.parse(request.additional_data)
        : request.additional_data
      : {};
  } catch {
    addData = {};
  }

  const existingSync = addData?.mihub_sync;
  if (existingSync?.synced) {
    const isAdminOverride = (user?.role === 'admin' || user?.role === 'director') && Boolean(body?.force_resync);
    if (!isAdminOverride) {
      return c.json(
        {
          error: `Duplicate sync blocked: This ticket was already synced to MI-HUB by ${existingSync.synced_by_name || 'staff'} on ${existingSync.synced_at || 'earlier'}. Only System Admin / Director can override if a Power Automate run failed.`,
          already_synced: true,
          mihub_sync: existingSync,
        },
        409
      );
    }
  }

  const settings = await getMiHubSettings(db);
  const result = await dispatchToMiHub({
    settings,
    payload: {
      ...payload,
      ticket_no: request.ticket_no,
      job_request_id: request.id,
    },
    db,
    mailerEnv: c.env as MailerEnv,
    triggeredBy: `${user.name} (${user.email})`,
    isTest: false,
  });

  if (!result.ok) {
    return c.json({ error: result.message }, (result.status && result.status >= 400 && result.status < 600 ? result.status : 502) as any);
  }

  const prevCount = Number(addData?.mihub_sync?.sync_count || 0);
  const nowIso = new Date().toISOString();
  const syncRecord = {
    synced: true,
    synced_at: nowIso,
    synced_by_id: user.id,
    synced_by_name: user.name,
    synced_by_email: user.email,
    mode: settings.mode,
    sync_count: prevCount + 1,
    last_event_title: String(payload.event_title || '').trim(),
  };

  addData.mihub_sync = syncRecord;

  // Pilihan A: Auto-assign Corporate Event staff & advance status to staff_processing if no Corporate Event staff is assigned yet
  let autoAssignedName: string | null = null;
  let updatedAssignedStaffIds = String(request.assigned_staff_ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  let nextStatus = request.status;
  let nextStepName = request.current_step_name || 'Staff Processing';

  const unitAssignmentsObj =
    addData.unit_assignments && typeof addData.unit_assignments === 'object' ? addData.unit_assignments : null;
  const corpEventUnitKey = unitAssignmentsObj
    ? Object.keys(unitAssignmentsObj).find((k) => {
        const meta = unitAssignmentsObj[k];
        return (
          k.toLowerCase().includes('corporate event') ||
          k.toLowerCase().includes('events mangement') ||
          Number(meta?.unit_id) === 15
        );
      })
    : null;

  const corpEventMeta = corpEventUnitKey && unitAssignmentsObj ? unitAssignmentsObj[corpEventUnitKey] : null;
  const hasCorpEventStaff = corpEventMeta
    ? Array.isArray(corpEventMeta.assigned_staff_ids) && corpEventMeta.assigned_staff_ids.length > 0
    : updatedAssignedStaffIds.length > 0;

  if (!hasCorpEventStaff && request.status !== 'completed' && request.status !== 'rejected') {
    // Prefer matching internal staff from PIC email (if valid internal user), otherwise auto-assign the syncing user (e.g. Head of Unit Laurence)
    let assignee: { id: number; name: string } = { id: Number(user.id), name: user.name };
    const picEmailClean = String(payload.pic_email || '').trim().toLowerCase();
    if (picEmailClean) {
      try {
        const matchedPic = await db
          .prepare("SELECT id, name FROM users WHERE LOWER(email) = ? AND role IN ('staff', 'manager', 'admin') LIMIT 1")
          .bind(picEmailClean)
          .first<{ id: number; name: string }>();
        if (matchedPic && matchedPic.id) {
          assignee = { id: Number(matchedPic.id), name: matchedPic.name };
        }
      } catch {}
    }

    autoAssignedName = assignee.name;

    if (!updatedAssignedStaffIds.includes(String(assignee.id))) {
      updatedAssignedStaffIds.push(String(assignee.id));
    }

    if (corpEventUnitKey && unitAssignmentsObj) {
      unitAssignmentsObj[corpEventUnitKey] = {
        ...unitAssignmentsObj[corpEventUnitKey],
        status: 'accepted',
        manager_approved: true,
        assigned_staff_ids: [assignee.id],
        assigned_staff_names: [assignee.name],
        assigned_by_id: user.id,
        assigned_by_name: user.name,
        assigned_at: nowIso,
      };
      addData.unit_assignments = unitAssignmentsObj;

      // Multi-unit Rule 2 safeguard: only move global status out of manager_approval if no other unit is still awaiting manager approval
      const otherUnitsAwaitingManager = Object.entries(unitAssignmentsObj).some(([k, m]: [string, any]) => {
        if (k === corpEventUnitKey) return false;
        const routing = m?.routing_target || 'manager';
        return routing === 'manager' && !m?.manager_approved && m?.status !== 'accepted';
      });

      if (!otherUnitsAwaitingManager && ['manager_approval', 'unit_head_review', 'pending'].includes(request.status)) {
        nextStatus = 'staff_processing';
        nextStepName = 'Staff Processing';
      }
    } else if (['manager_approval', 'unit_head_review', 'pending'].includes(request.status)) {
      nextStatus = 'staff_processing';
      nextStepName = 'Staff Processing';
    }

    // Ensure a job_tasks row exists for the auto-assigned staff so it appears in "My Assigned Sub-Tasks"
    try {
      const existingTask = await db
        .prepare('SELECT id FROM job_tasks WHERE job_request_id = ? AND assigned_to_user_id = ? LIMIT 1')
        .bind(request.id, assignee.id)
        .first();
      if (!existingTask) {
        await db
          .prepare(
            `INSERT INTO job_tasks (job_request_id, title, assigned_to_user_id, assigned_by_user_id, status, due_date)
             VALUES (?, ?, ?, ?, 'in_progress', ?)`
          )
          .bind(
            request.id,
            `[Corporate Event] ${String(payload.event_title || request.title || 'Event Management').trim()}`,
            assignee.id,
            user.id,
            request.deadline || null
          )
          .run();
      }
    } catch (taskErr) {
      console.warn('Could not create auto-assigned job_task:', taskErr);
    }

    try {
      await db
        .prepare(
          `INSERT INTO workflow_logs (job_request_id, actor_id, actor_name, action, comment)
           VALUES (?, ?, ?, 'ASSIGN_STAFF', ?)`
        )
        .bind(
          request.id,
          user.id,
          user.name,
          `Auto-assigned ${assignee.name} to Corporate Event upon MI-HUB Sync.`
        )
        .run();
    } catch {}
  }

  await db
    .prepare(
      `UPDATE job_requests
       SET additional_data = ?, assigned_staff_ids = ?, status = ?, current_step_name = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    )
    .bind(
      JSON.stringify(addData),
      updatedAssignedStaffIds.join(','),
      nextStatus,
      nextStepName,
      request.id
    )
    .run();

  try {
    await db
      .prepare(
        `INSERT INTO workflow_logs (job_request_id, actor_id, actor_name, action, comment)
         VALUES (?, ?, ?, 'MIHUB_SYNC', ?)`
      )
      .bind(
        request.id,
        user.id,
        user.name,
        `Synced Corporate Event request to MI-HUB via Power Automate (${settings.mode === 'webhook' ? 'HTTP Webhook' : 'M365 Email Trigger'}).`
      )
      .run();
  } catch (logErr) {
    console.warn('Could not write MIHUB_SYNC workflow log:', logErr);
  }

  // Also record an automatic Note / Report entry so the sync action is visible in NOTE / REPORT
  const syncNoteText = `[MI-HUB Sync] ${user.name} synced Corporate Event details ("${String(payload.event_title || request.title || '').trim()}") to MI-HUB SharePoint${prevCount > 0 ? ' (Admin Re-Sync)' : ''}.`;
  try {
    await db
      .prepare('INSERT INTO staff_reports (job_request_id, staff_id, report_text) VALUES (?, ?, ?)')
      .bind(request.id, user.id, syncNoteText)
      .run();
  } catch {
    try {
      await db
        .prepare('INSERT INTO job_staff_reports (job_request_id, staff_id, report_text) VALUES (?, ?, ?)')
        .bind(request.id, user.id, syncNoteText)
        .run();
    } catch {}
  }

  return c.json({
    success: true,
    message: result.message,
    mihub_sync: syncRecord,
  });
});

// DELETE /api/job-requests/:id - Delete a job request and its related dependencies (including R2 attachments)
jobRequestsRouter.delete('/:id', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const idParam = c.req.param('id');

  if (!user || (!['admin', 'manager', 'director'].includes(user.role) && !user.is_acting_manager)) {
    return c.json({ error: 'Unauthorized to delete job requests.' }, 403);
  }

  const request = await findJobRequest(db, idParam);
  if (!request) {
    return c.json({ error: 'Job request not found.' }, 404);
  }

  const realId = request.id;

  try {
    // Clean up any R2 attachments linked to this job request
    try {
      const { results: attRows } = await db.prepare('SELECT r2_key FROM job_attachments WHERE job_request_id = ?')
        .bind(realId)
        .all<{ r2_key: string }>();
      if (attRows && attRows.length > 0) {
        await Promise.all(attRows.map((r) => c.env.R2.delete(r.r2_key).catch(() => {})));
      }
      await db.prepare('DELETE FROM job_attachments WHERE job_request_id = ?').bind(realId).run();
    } catch {
      // Ignore if job_attachments table has not been initialized yet
    }

    await db.batch([
      db.prepare('DELETE FROM job_tasks WHERE job_request_id = ?').bind(realId),
      db.prepare('DELETE FROM staff_reports WHERE job_request_id = ?').bind(realId),
      db.prepare('DELETE FROM workflow_logs WHERE job_request_id = ?').bind(realId),
      db.prepare('DELETE FROM job_requests WHERE id = ?').bind(realId),
    ]);

    return c.json({ success: true, message: 'Job request deleted successfully.' });
  } catch (err: any) {
    console.error('Error deleting job request:', err);
    return c.json({ error: `Failed to delete job request: ${err?.message || err}` }, 500);
  }
});

export default jobRequestsRouter;
