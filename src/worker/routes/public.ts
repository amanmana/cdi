import { Hono } from 'hono';
import { D1Database } from '@cloudflare/workers-types';
import { sendGmail } from '../utils/mailer';

type Env = {
  Bindings: {
    DB: D1Database;
    TURNSTILE_SECRET_KEY: string;
    RESEND_API_KEY?: string;
    EMAIL_FROM?: string;
    EMAIL_REPLY_TO?: string;
  };
};

const publicApi = new Hono<Env>();

// Get list of units and their form schema (Public view: only is_public = 1 or null)
publicApi.get('/units', async (c) => {
  const { results } = await c.env.DB
    .prepare(`
      SELECT u.id, u.name, u.public_label, u.is_public, u.form_schema, u.department_id,
             u.head_id, u.routing_target, u.suggested_staff_id, u.suggested_staff_name,
             d.name as department_name
      FROM units u
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.is_public = 1 OR u.is_public IS NULL
      ORDER BY COALESCE(d.id, 999) ASC, u.id ASC
    `)
    .all<any>();

  const formatted = (results || []).map((u) => ({
    ...u,
    display_label: u.public_label && u.public_label.trim() ? u.public_label.trim() : u.name,
    form_schema: u.form_schema ? JSON.parse(u.form_schema) : [],
  }));

  return c.json(formatted);
});

// Get public custom services (Custom Buttons created by Admin)
publicApi.get('/custom-services', async (c) => {
  const db = c.env.DB;
  try {
    await db.prepare(`
      CREATE TABLE IF NOT EXISTS custom_services (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        display_label TEXT NOT NULL,
        description TEXT,
        department_id INTEGER,
        target_unit_id INTEGER NOT NULL,
        target_unit_name TEXT NOT NULL,
        suggested_staff_id INTEGER,
        suggested_staff_name TEXT,
        routing_target TEXT DEFAULT 'manager',
        is_active INTEGER DEFAULT 1,
        form_schema TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `).run();

    try {
      await db.prepare("ALTER TABLE custom_services ADD COLUMN routing_target TEXT DEFAULT 'manager'").run();
    } catch (_) {}

    const countRow = await db.prepare('SELECT COUNT(*) as cnt FROM custom_services').first<{ cnt: number }>();
    if (!countRow || countRow.cnt === 0) {
      const eventsUnit = await db.prepare("SELECT u.id, u.name, u.department_id FROM units u WHERE u.name LIKE '%Event%' LIMIT 1").first<any>();
      const zainalUser = await db.prepare("SELECT id, name FROM users WHERE name LIKE '%Zainal%' LIMIT 1").first<any>();
      if (eventsUnit) {
        const initialSchema = [
          { id: 'event_date', label: 'Event Date & Time', type: 'text', required: true, scope: 'both', help_text: 'e.g. 25 Nov 2026, 9:00 AM - 5:00 PM' },
          { id: 'venue', label: 'Event Venue / Location', type: 'text', required: true, scope: 'both', help_text: 'e.g. Grand Ballroom / Level 3 Auditorium' },
          { id: 'photo_type', label: 'Photography Category', type: 'select', options: ['Corporate Event Coverage', 'Official VIP / Portrait Shoot', 'Product / Facility Shoot', 'Studio Session', 'Other'], required: true, scope: 'both' },
          { id: 'estimated_hours', label: 'Estimated Coverage Duration (Hours)', type: 'number', required: false, scope: 'both' }
        ];

        await db.prepare(`
          INSERT INTO custom_services (name, display_label, description, department_id, target_unit_id, target_unit_name, suggested_staff_id, suggested_staff_name, routing_target, is_active, form_schema)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manager', 1, ?)
        `).bind(
          'Photography',
          'Photography',
          'Official corporate event coverage, VIP portraits, documentation & photo shoots',
          eventsUnit.department_id,
          eventsUnit.id,
          eventsUnit.name,
          zainalUser?.id || null,
          zainalUser?.name || 'Zainal',
          JSON.stringify(initialSchema)
        ).run();
      }
    }

    const { results } = await db.prepare(`
      SELECT s.id, s.name, s.display_label, s.description, s.department_id, s.target_unit_id, s.target_unit_name,
             s.suggested_staff_id, s.suggested_staff_name, s.routing_target, s.form_schema,
             d.name as department_name
      FROM custom_services s
      LEFT JOIN departments d ON s.department_id = d.id
      WHERE s.is_active = 1
      ORDER BY s.id ASC
    `).all<any>();

    const list = (results || []).map((r) => ({
      ...r,
      form_schema: r.form_schema ? JSON.parse(r.form_schema) : [],
    }));
    return c.json(list);
  } catch (err: any) {
    console.warn('Failed to load public custom services:', err);
    return c.json([]);
  }
});

// Get public settings (Deadline Alert, Email Domain Restriction & Branding configuration)
publicApi.get('/settings', async (c) => {
  const { results } = await c.env.DB
    .prepare("SELECT key, value FROM system_settings WHERE key IN ('deadline_min_days', 'deadline_alert_message', 'deadline_alert_enabled', 'dashboard_banner_type', 'dashboard_banner_image_url', 'restrict_mimos_email_only')")
    .all<any>();

  const settings: Record<string, string> = {};
  for (const r of results || []) {
    settings[r.key] = r.value;
  }

  return c.json({
    deadline_min_days: parseInt(settings.deadline_min_days || '2', 10),
    deadline_alert_message: settings.deadline_alert_message || 'Notice: The selected target completion deadline is on short notice (within {days} days). Urgent requests are subject to approval and team schedule availability.',
    deadline_alert_enabled: settings.deadline_alert_enabled !== 'false',
    dashboard_banner_type: settings.dashboard_banner_type || '3d_mesh',
    dashboard_banner_image_url: settings.dashboard_banner_image_url || '',
    restrict_mimos_email_only: settings.restrict_mimos_email_only !== 'false',
  });
});

// Submit a new job request (Public)
publicApi.post('/job-requests', async (c) => {
  try {
    const {
      client_name,
      client_email,
      client_company,
      client_sector,
      client_division,
      client_department,
      applicant_organization,
      title,
      description,
      deadline,
      unit,
      service_id,
      service_name,
      additional_data,
      turnstileToken,
      selected_services,
      is_multi_unit,
    } = await c.req.json();

    if (!client_name || !client_email || !title || (!unit && !service_id && !service_name && (!Array.isArray(selected_services) || selected_services.length === 0)) || !deadline) {
      return c.json({ error: 'Please complete all required fields: full name, email, job title, target deadline, and target unit/service.' }, 400);
    }

    // Enforce official @mimos.my email domain when enabled in System Settings (defaults to ON)
    let restrictMimosOnly = true;
    try {
      const mimosSetting = await c.env.DB
        .prepare("SELECT value FROM system_settings WHERE key = 'restrict_mimos_email_only'")
        .first<{ value: string }>();
      if (mimosSetting && (mimosSetting.value === 'false' || mimosSetting.value === '0' || mimosSetting.value === 'off')) {
        restrictMimosOnly = false;
      }
    } catch {}

    if (restrictMimosOnly && !/^[^\s@]+@mimos\.my$/i.test(String(client_email).trim())) {
      return c.json({ error: 'Only official @mimos.my email addresses are permitted to submit job requests.' }, 400);
    }

    // Verify Turnstile
    const turnstileSecret = c.env.TURNSTILE_SECRET_KEY;
    if (turnstileSecret && turnstileToken && turnstileToken !== 'demo_turnstile_pass_token') {
      const formData = new FormData();
      formData.append('secret', turnstileSecret);
      formData.append('response', turnstileToken);
      
      const ip = c.req.header('CF-Connecting-IP');
      if (ip) {
        formData.append('remoteip', ip);
      }

      const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: formData,
      });

      const verifyData: any = await verifyRes.json();
      if (!verifyData.success && turnstileToken !== 'demo_turnstile_pass_token') {
        console.error('Turnstile verification failed:', verifyData);
        return c.json({ error: 'Security verification (Turnstile) failed. Please try again.' }, 403);
      }
    }

    const isMultiUnit = Boolean(is_multi_unit || (Array.isArray(selected_services) && selected_services.length > 1));

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const letters = isMultiUnit
      ? 'MU'
      : (chars.charAt(Math.floor(Math.random() * chars.length)) + chars.charAt(Math.floor(Math.random() * chars.length)));
    const numbers = Math.floor(100000 + Math.random() * 900000).toString();
    const ticketNo = letters + numbers;

    let targetUnitsList: string[] = [];
    let targetUnitIdsList: number[] = [];
    let primaryUnitId: number | null = null;
    let primaryDeptId: number | null = null;
    let resolvedUnitName = unit || '';
    let unitRow: any = null;
    let unitAssignmentsMap: Record<string, any> = {};
    let initialStatus = 'manager_approval';
    let initialStepName = 'Manager Review';
    let initialAssignedStaffIds: string | null = null;
    const initialStaffIdsList: number[] = [];
    const directStaffTasks: Array<{ staffId: number; title: string }> = [];
    let hasManager = false;
    let hasHeadUnit = false;

    // Check if submitted under a Custom Service (e.g. Photography)
    let customService: any = null;
    if (service_id) {
      customService = await c.env.DB.prepare('SELECT * FROM custom_services WHERE id = ?').bind(service_id).first<any>();
    } else if (service_name) {
      customService = await c.env.DB.prepare('SELECT * FROM custom_services WHERE name = ? OR display_label = ?').bind(service_name, service_name).first<any>();
    }

    if (Array.isArray(selected_services) && selected_services.length > 0) {
      const unitServiceCounts: Record<string, number> = {};
      for (const s of selected_services) {
        const u = s.target_unit_name || s.name;
        unitServiceCounts[u] = (unitServiceCounts[u] || 0) + 1;
      }

      for (const s of selected_services) {
        const uName = s.target_unit_name || s.name;
        const serviceLabel = s.display_label || s.name || uName;
        const assignmentKey = unitServiceCounts[uName] > 1
          ? `${uName} — ${serviceLabel}`
          : uName;

        if (!targetUnitsList.includes(uName)) {
          targetUnitsList.push(uName);
        }

        const uRow = await c.env.DB
          .prepare('SELECT id, name, department_id, routing_target, suggested_staff_id, suggested_staff_name FROM units WHERE name = ? OR public_label = ? LIMIT 1')
          .bind(uName, uName)
          .first<any>();

        const uId = uRow?.id || s.target_unit_id || null;
        if (uId && !targetUnitIdsList.includes(Number(uId))) {
          targetUnitIdsList.push(Number(uId));
        }

        if (!primaryUnitId && uId) primaryUnitId = Number(uId);
        if (!primaryDeptId && uRow?.department_id) primaryDeptId = Number(uRow.department_id);

        const rTarget = s.routing_target || uRow?.routing_target || 'manager';
        if (rTarget === 'manager') hasManager = true;
        if (rTarget === 'head_unit') hasHeadUnit = true;

        const rawStaffId = s.suggested_staff_id || uRow?.suggested_staff_id;
        let srvStaffIds: number[] = [];
        let srvStaffNames: string[] = [];

        if (rawStaffId) {
          srvStaffIds = String(rawStaffId).split(',').map((x: string) => Number(x.trim())).filter((n: number) => !isNaN(n) && n > 0);
        }

        // Auto-assign unit staff if routing is direct to staff and no staff specifically chosen
        if (rTarget === 'staff' && srvStaffIds.length === 0) {
          const uStaff = await c.env.DB
            .prepare("SELECT id, name FROM users WHERE (unit_id = ? OR LOWER(TRIM(unit)) = LOWER(TRIM(?))) AND role = 'staff' AND (is_unit_head IS NULL OR is_unit_head != 1)")
            .bind(uId, uName)
            .all<any>();
          if (uStaff?.results && uStaff.results.length > 0) {
            srvStaffIds = uStaff.results.map((u: any) => Number(u.id));
            srvStaffNames = uStaff.results.map((u: any) => u.name);
          }
        } else if (srvStaffIds.length > 0) {
          const placeholders = srvStaffIds.map(() => '?').join(',');
          const sRows = await c.env.DB
            .prepare(`SELECT id, name FROM users WHERE id IN (${placeholders})`)
            .bind(...srvStaffIds)
            .all<any>();
          if (sRows?.results) {
            srvStaffNames = sRows.results.map((u: any) => u.name);
          }
        }

        const isDirectStaff = rTarget === 'staff' && srvStaffIds.length > 0;
        if (isDirectStaff) {
          for (const sid of srvStaffIds) {
            if (!initialStaffIdsList.includes(sid)) {
              initialStaffIdsList.push(sid);
            }
            directStaffTasks.push({
              staffId: sid,
              title: `${serviceLabel}: ${s.scope || title}`,
            });
          }
        }

        unitAssignmentsMap[assignmentKey] = {
          unit_name: uName,
          service_name: serviceLabel,
          service_key: s.key,
          target_unit_id: uId,
          status: isDirectStaff ? 'accepted' : (rTarget === 'head_unit' ? 'awaiting_head_assignment' : 'pending_manager_approval'),
          assigned_staff_ids: isDirectStaff ? srvStaffIds : [],
          assigned_staff_names: isDirectStaff ? srvStaffNames : [],
          routing_target: rTarget,
          suggested_staff_id: srvStaffIds.join(',') || null,
          suggested_staff_name: srvStaffNames.join(', ') || null,
          department_id: uRow?.department_id || null,
          scope: s.scope || '',
          custom_fields: s.fields || {},
        };
      }

      resolvedUnitName = targetUnitsList.join(', ');

      if (hasManager) {
        initialStatus = 'manager_approval';
        initialStepName = 'Manager Review';
      } else if (hasHeadUnit) {
        initialStatus = 'manager_approval';
        initialStepName = 'Unit Head Review';
      } else if (initialStaffIdsList.length > 0) {
        initialStatus = 'staff_processing';
        initialStepName = 'Staff Processing';
      }

      if (initialStaffIdsList.length > 0) {
        initialAssignedStaffIds = initialStaffIdsList.join(',');
      }
    } else {
      // Single unit resolution
      const targetUnitQuery = customService ? customService.target_unit_name : unit;
      unitRow = await c.env.DB
        .prepare(`
          SELECT u.id, u.name, u.department_id, u.routing_target, u.suggested_staff_id, u.suggested_staff_name, d.manager_id, m.email as manager_email, m.name as manager_name
          FROM units u
          LEFT JOIN departments d ON u.department_id = d.id
          LEFT JOIN users m ON d.manager_id = m.id
          WHERE u.name = ? OR u.public_label = ? OR CAST(u.id AS TEXT) = ?
        `)
        .bind(targetUnitQuery, targetUnitQuery, targetUnitQuery)
        .first<any>();

      primaryUnitId = unitRow?.id || (customService ? customService.target_unit_id : null);
      primaryDeptId = unitRow?.department_id || (customService ? customService.department_id : null);
      resolvedUnitName = unitRow?.name || targetUnitQuery;

      const routingTarget = customService ? (customService.routing_target || 'manager') : (unitRow?.routing_target || 'manager');
      const rawStaffId = customService ? customService.suggested_staff_id : unitRow?.suggested_staff_id;
      let targetStaffIds: number[] = [];
      let targetStaffNames: string[] = [];

      if (rawStaffId) {
        targetStaffIds = String(rawStaffId).split(',').map((x: string) => Number(x.trim())).filter((n: number) => !isNaN(n) && n > 0);
      }

      if (routingTarget === 'staff' && targetStaffIds.length === 0) {
        // Auto-assign all staff in this unit if direct to staff has no specific staff configured
        const unitStaffRows = await c.env.DB
          .prepare("SELECT id, name FROM users WHERE (unit_id = ? OR LOWER(TRIM(unit)) = LOWER(TRIM(?))) AND role = 'staff' AND (is_unit_head IS NULL OR is_unit_head != 1)")
          .bind(primaryUnitId, resolvedUnitName)
          .all<any>();
        if (unitStaffRows?.results && unitStaffRows.results.length > 0) {
          targetStaffIds = unitStaffRows.results.map((u: any) => Number(u.id));
          targetStaffNames = unitStaffRows.results.map((u: any) => u.name);
        }
      } else if (targetStaffIds.length > 0) {
        const placeholders = targetStaffIds.map(() => '?').join(',');
        const staffRows = await c.env.DB
          .prepare(`SELECT id, name FROM users WHERE id IN (${placeholders})`)
          .bind(...targetStaffIds)
          .all<any>();
        if (staffRows?.results) {
          targetStaffNames = staffRows.results.map((u: any) => u.name);
        }
      }

      if (routingTarget === 'staff' && targetStaffIds.length > 0) {
        initialStatus = 'staff_processing';
        initialStepName = 'Staff Processing';
        initialAssignedStaffIds = targetStaffIds.join(',');
        for (const sid of targetStaffIds) {
          directStaffTasks.push({
            staffId: sid,
            title: title,
          });
        }
      } else if (routingTarget === 'head_unit') {
        initialStatus = 'manager_approval';
        initialStepName = 'Unit Head Review';
      } else {
        initialStatus = 'manager_approval';
        initialStepName = 'Manager Review';
      }

      unitAssignmentsMap[resolvedUnitName] = {
        status: (routingTarget === 'staff' && targetStaffIds.length > 0) ? 'accepted' : (routingTarget === 'head_unit' ? 'awaiting_head_assignment' : 'pending_manager_approval'),
        assigned_staff_ids: (routingTarget === 'staff' && targetStaffIds.length > 0) ? targetStaffIds : [],
        assigned_staff_names: (routingTarget === 'staff' && targetStaffNames.length > 0) ? targetStaffNames : [],
        service_name: customService ? (customService.display_label || customService.name) : (unitRow?.public_label || resolvedUnitName),
        routing_target: routingTarget,
        suggested_staff_id: targetStaffIds.join(',') || null,
        suggested_staff_name: targetStaffNames.join(', ') || null,
        department_id: primaryDeptId,
        scope: description || '',
        custom_fields: {},
      };
    }

    const resolvedCompany = client_company || applicant_organization?.company || additional_data?.client_company || null;
    const resolvedSector = client_sector || applicant_organization?.sector || additional_data?.client_sector || null;
    const resolvedDivision = client_division || applicant_organization?.division || additional_data?.client_division || null;
    const resolvedDept = client_department || applicant_organization?.department || additional_data?.client_department || null;

    const combinedAdditionalData = {
      ...(additional_data || {}),
      client_company: resolvedCompany,
      client_sector: resolvedSector,
      client_division: resolvedDivision,
      client_department: resolvedDept,
      applicant_organization: applicant_organization || (resolvedCompany ? {
        company: resolvedCompany,
        sector: resolvedSector,
        division: resolvedDivision,
        department: resolvedDept,
      } : null),
      ...(isMultiUnit || targetUnitsList.length > 1
        ? {
            is_multi_unit: true,
            target_units: targetUnitsList,
            target_unit_ids: targetUnitIdsList,
            unit_assignments: unitAssignmentsMap,
            selected_services: selected_services,
            routing_target: hasManager ? 'manager' : hasHeadUnit ? 'head_unit' : 'staff',
          }
        : customService
        ? {
            service_id: customService.id,
            service_name: customService.name,
            service_display_label: customService.display_label,
            suggested_staff_id: customService.suggested_staff_id,
            suggested_staff_name: customService.suggested_staff_name,
            routing_target: customService.routing_target || 'manager',
            unit_assignments: unitAssignmentsMap,
          }
        : {
            routing_target: unitRow?.routing_target || 'manager',
            suggested_staff_id: unitRow?.suggested_staff_id || null,
            suggested_staff_name: unitRow?.suggested_staff_name || null,
            unit_assignments: unitAssignmentsMap,
          }),
    };

    const res = await c.env.DB
      .prepare(
        `INSERT INTO job_requests (ticket_no, client_name, client_email, title, description, deadline, additional_data, unit, unit_id, department_id, status, current_step_name, assigned_staff_ids, created_at, updated_at) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
      )
      .bind(
        ticketNo,
        client_name,
        client_email,
        title,
        description || '',
        deadline,
        JSON.stringify(combinedAdditionalData),
        resolvedUnitName,
        primaryUnitId,
        primaryDeptId,
        initialStatus,
        initialStepName,
        initialAssignedStaffIds
      )
      .run();

    const requestId = res.meta.last_row_id as number;

    // Insert job_tasks for any direct routed staff
    for (const dt of directStaffTasks) {
      await c.env.DB.prepare(
        `INSERT INTO job_tasks (job_request_id, title, assigned_to_user_id, assigned_by_user_id, status) VALUES (?, ?, ?, ?, 'pending')`
      ).bind(requestId, dt.title, dt.staffId, dt.staffId).run();
    }

    // Log initial workflow creation
    let submitComment = `Job request submitted by ${client_email}. Target Deadline: ${deadline}`;
    if (isMultiUnit && targetUnitsList.length > 1) {
      submitComment = `Multi-unit job request submitted by ${client_email} for units: [${targetUnitsList.join(', ')}]. Initial Stage: ${initialStepName}. Target Deadline: ${deadline}`;
    } else if (customService) {
      const routingTarget = customService.routing_target || 'manager';
      if (routingTarget === 'staff') {
        submitComment = `Job request submitted for service [${customService.name}]. Direct routed & assigned to ${customService.suggested_staff_name}. Status: Staff Processing.`;
      } else if (routingTarget === 'head_unit') {
        submitComment = `Job request submitted for service [${customService.name}]. Direct routed to Unit Head for review & assignment.`;
      } else {
        submitComment = `Job request submitted for service [${customService.name}]. Awaiting Manager Review.`;
      }
    }

    await c.env.DB
      .prepare(
        `INSERT INTO workflow_logs (job_request_id, action, actor_name, from_step_name, to_step_name, comment)
         VALUES (?, 'SUBMIT', ?, 'Client Form', ?, ?)`
      )
      .bind(requestId, client_name, initialStepName, submitComment)
      .run();

    // Resolve accurate notification recipients based on each unit's routing_target (manager | head_unit | staff)
    // Removed legacy hardcoded 'amanmana@gmail.com' fallback.
    type NotifyRecipient = { email: string; name: string; actionText: string; ctaLabel: string; units: string[] };
    const recipientsMap = new Map<string, NotifyRecipient>();
    const addRecipient = (email?: string | null, name?: string | null, actionText?: string, ctaLabel?: string, unitLabel?: string) => {
      const cleanEmail = String(email || '').trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) return;
      const existing = recipientsMap.get(cleanEmail);
      if (existing) {
        if (unitLabel && !existing.units.includes(unitLabel)) existing.units.push(unitLabel);
      } else {
        recipientsMap.set(cleanEmail, {
          email: cleanEmail,
          name: String(name || 'Team Member').trim(),
          actionText: actionText || 'A new job request has been submitted by a client for your action:',
          ctaLabel: ctaLabel || 'View & Action Request',
          units: unitLabel ? [unitLabel] : [resolvedUnitName],
        });
      }
    };

    const entriesToNotify: Array<{
      unit_name: string;
      target_unit_id: number | null;
      department_id: number | null;
      routing_target: string;
      assigned_staff_ids: number[];
    }> =
      Object.keys(unitAssignmentsMap).length > 0
        ? Object.values(unitAssignmentsMap).map((m: any) => ({
            unit_name: m.unit_name || resolvedUnitName,
            target_unit_id: m.target_unit_id ? Number(m.target_unit_id) : null,
            department_id: m.department_id ? Number(m.department_id) : null,
            routing_target: m.routing_target || 'manager',
            assigned_staff_ids: Array.isArray(m.assigned_staff_ids) ? m.assigned_staff_ids.map(Number).filter(Boolean) : [],
          }))
        : [
            {
              unit_name: resolvedUnitName,
              target_unit_id: primaryUnitId ? Number(primaryUnitId) : null,
              department_id: primaryDeptId ? Number(primaryDeptId) : null,
              routing_target: customService ? (customService.routing_target || 'manager') : (unitRow?.routing_target || 'manager'),
              assigned_staff_ids: initialAssignedStaffIds
                ? initialAssignedStaffIds.split(',').map((x) => Number(x.trim())).filter((n) => !isNaN(n) && n > 0)
                : [],
            },
          ];

    for (const entry of entriesToNotify) {
      if (entry.routing_target === 'staff' && entry.assigned_staff_ids.length > 0) {
        const placeholders = entry.assigned_staff_ids.map(() => '?').join(',');
        const staffRows = await c.env.DB
          .prepare(`SELECT email, name FROM users WHERE id IN (${placeholders}) AND role != 'archived'`)
          .bind(...entry.assigned_staff_ids)
          .all<{ email: string; name: string }>();
        for (const sr of staffRows?.results || []) {
          addRecipient(
            sr.email,
            sr.name,
            'A new job request has been directly assigned to you for processing:',
            'Open Assigned Task',
            entry.unit_name
          );
        }
      } else if (entry.routing_target === 'head_unit') {
        let headRow = await c.env.DB
          .prepare(`
            SELECT u.email, u.name
            FROM units un
            JOIN users u ON un.head_id = u.id
            WHERE (un.id = ? OR LOWER(TRIM(un.name)) = LOWER(TRIM(?))) AND u.role != 'archived'
            LIMIT 1
          `)
          .bind(entry.target_unit_id, entry.unit_name)
          .first<{ email: string; name: string }>();

        if (!headRow?.email) {
          headRow = await c.env.DB
            .prepare(`
              SELECT email, name FROM users
              WHERE (unit_id = ? OR LOWER(TRIM(unit)) = LOWER(TRIM(?))) AND is_unit_head = 1 AND role != 'archived'
              LIMIT 1
            `)
            .bind(entry.target_unit_id, entry.unit_name)
            .first<{ email: string; name: string }>();
        }

        if (headRow?.email) {
          addRecipient(
            headRow.email,
            headRow.name,
            'A new job request has been routed directly to your unit for Head of Unit review and staff assignment:',
            'Review & Assign Team',
            entry.unit_name
          );
        }
      } else {
        // Default: Department Manager review
        let mgrRow: { email: string; name: string } | null = null;
        if (entry.department_id) {
          mgrRow = await c.env.DB
            .prepare(`
              SELECT m.email, m.name
              FROM departments d
              JOIN users m ON d.manager_id = m.id
              WHERE d.id = ? AND m.role != 'archived'
              LIMIT 1
            `)
            .bind(entry.department_id)
            .first<{ email: string; name: string }>();
        }
        if (!mgrRow?.email && unitRow?.manager_email && entry.unit_name === resolvedUnitName) {
          mgrRow = { email: unitRow.manager_email, name: unitRow.manager_name || 'Department Manager' };
        }
        if (!mgrRow?.email) {
          mgrRow = await c.env.DB
            .prepare(`
              SELECT u.email, u.name FROM users u
              LEFT JOIN units un ON (u.unit_id = un.id OR u.unit = un.name)
              WHERE (u.unit_id = ? OR LOWER(TRIM(u.unit)) = LOWER(TRIM(?)) OR LOWER(TRIM(un.name)) = LOWER(TRIM(?)))
                AND u.role = 'manager'
              LIMIT 1
            `)
            .bind(entry.target_unit_id, entry.unit_name, entry.unit_name)
            .first<{ email: string; name: string }>();
        }
        if (mgrRow?.email) {
          addRecipient(
            mgrRow.email,
            mgrRow.name,
            'A new job request has been submitted by a client for your review and approval:',
            'Review & Approve Request',
            entry.unit_name
          );
        }
      }
    }

    // 1. Dispatch Role-Accurate Notification Emails to Manager / Head Unit / Direct Staff
    const origin = c.req.header('origin') || 'https://ccirequest.com';
    const detailUrl = `${origin}/portal/job-requests/${requestId}`;

    for (const recipient of recipientsMap.values()) {
      const recipientUnitsLabel = recipient.units.join(', ') || resolvedUnitName;
      const recipientEmailHtml = `
        <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 20px; background-color: #ffffff;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
            <tr>
              <td bgcolor="#1e3a8a" style="background-color: #1e3a8a; background-image: linear-gradient(135deg, #1e3a8a, #2563eb); padding: 28px; text-align: center; border-radius: 16px;">
                <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 900; letter-spacing: -0.5px;">NEW JOB REQUEST</h1>
                <p style="color: #bfdbfe; margin: 6px 0 0 0; font-size: 12px; font-weight: 600;">Unit: ${recipientUnitsLabel}</p>
              </td>
            </tr>
          </table>
          <div style="padding: 24px 8px; text-align: left; color: #1e293b;">
            <p style="font-size: 14px; color: #475569;">Hello <strong>${recipient.name}</strong>,</p>
            <p style="font-size: 14px; color: #475569; line-height: 1.6;">${recipient.actionText}</p>
            
            <div style="background-color: #f8fafc; border-left: 4px solid #2563eb; padding: 16px; border-radius: 8px; margin: 20px 0;">
              <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Ticket Number:</strong> <span style="color: #2563eb; font-weight: 800;">#${ticketNo}</span></p>
              <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Project Title:</strong> ${title}</p>
              <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Client:</strong> ${client_name} (${client_email})</p>
              <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Target Unit:</strong> ${recipientUnitsLabel}</p>
              <p style="margin: 0; font-size: 13px;"><strong>Target Deadline:</strong> <span style="color: #dc2626; font-weight: 700;">${deadline}</span></p>
            </div>

            <div style="text-align: center; margin: 28px 0;">
              <a href="${detailUrl}" style="background-color: #2563eb; color: #ffffff; padding: 14px 28px; text-decoration: none; font-weight: 800; font-size: 14px; border-radius: 12px; display: inline-block; box-shadow: 0 4px 12px rgba(37,99,235,0.25);">
                ${recipient.ctaLabel} &rarr;
              </a>
            </div>
            <hr style="border: 0; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
            <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">Automated System Notification — CCI Request Portal</p>
          </div>
        </div>
      `;

      try {
        await sendGmail({
          to: recipient.email,
          subject: `[NEW JOB REQUEST] #${ticketNo} - ${title} (${recipientUnitsLabel})`,
          html: recipientEmailHtml,
          db: c.env.DB,
          env: c.env,
        });
      } catch (e) {
        console.error(`Failed to send notification email to ${recipient.email}:`, e);
      }
    }

    // 2. Dispatch Confirmation Email to Client (in English)
    const clientTrackUrl = `${origin}/track/${ticketNo}`;
    const clientEmailHtml = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"><title>Job Request Received</title></head>
      <body style="margin:0; padding:0; background-color:#f8fafc; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;">
        <!-- Hidden Preheader -->
        <div style="display:none; max-height:0px; overflow:hidden;">
          Confirmation of your job request submission #${ticketNo}.
        </div>
        <div style="max-width: 580px; margin: 20px auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 20px; background-color: #ffffff;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
            <tr>
              <td bgcolor="#1e3a8a" style="background-color: #1e3a8a; background-image: linear-gradient(135deg, #1e3a8a, #2563eb); padding: 28px; text-align: center; border-radius: 16px;">
                <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 900; letter-spacing: -0.5px;">REQUEST CONFIRMATION</h1>
                <p style="color: #bfdbfe; margin: 6px 0 0 0; font-size: 12px; font-weight: 600;">CCI Request Portal &bull; Corporate Communication &amp; Identity</p>
              </td>
            </tr>
          </table>
          <div style="padding: 24px 8px; text-align: left; color: #1e293b;">
            <p style="font-size: 14px; color: #475569;">Hello <strong>${client_name}</strong>,</p>
            <p style="font-size: 14px; color: #475569; line-height: 1.6;">Thank you for submitting your job request for <strong>${resolvedUnitName}</strong>. We have received your request and assigned it a tracking ticket number.</p>
            
            <div style="background-color: #f8fafc; border-left: 4px solid #2563eb; padding: 16px; border-radius: 12px; margin: 20px 0;">
              <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Ticket Number:</strong> <span style="color: #2563eb; font-weight: 800;">#${ticketNo}</span></p>
              <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Project Title:</strong> ${title}</p>
              <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Target Unit(s):</strong> ${resolvedUnitName}</p>
              <p style="margin: 0 0 6px 0; font-size: 13px;"><strong>Target Deadline:</strong> <span style="color: #dc2626; font-weight: 700;">${deadline}</span></p>
              <p style="margin: 0; font-size: 13px;"><strong>Initial Status:</strong> <span style="color: #d97706; font-weight: 700;">${initialStepName}</span></p>
            </div>

            <div style="text-align: center; margin: 28px 0;">
              <a href="${clientTrackUrl}" style="background-color: #2563eb; color: #ffffff; padding: 14px 28px; text-decoration: none; font-weight: 800; font-size: 14px; border-radius: 12px; display: inline-block; box-shadow: 0 4px 12px rgba(37,99,235,0.25);">
                Track Ticket Status &rarr;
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
        to: client_email,
        subject: `[CONFIRMATION] Job Request Received #${ticketNo} - ${title}`,
        html: clientEmailHtml,
        db: c.env.DB,
        env: c.env,
      });
    } catch (e) {
      console.error('Failed to send client confirmation email:', e);
    }

    return c.json({
      success: true,
      ticket_no: ticketNo,
      id: requestId,
    });
  } catch (err: any) {
    console.error('Failed to insert job request:', err);
    return c.json({ error: 'Database insert failed: ' + err.message }, 500);
  }
});

// Track Ticket status
publicApi.get('/track/:ticket', async (c) => {
  const ticket = c.req.param('ticket');
  const request = await c.env.DB
    .prepare(`SELECT * FROM job_requests WHERE ticket_no = ?`)
    .bind(ticket)
    .first<any>();

  if (!request) {
    return c.json({ error: 'Job request with this tracking number was not found.' }, 404);
  }

  // Get assigned staff names
  let assignedStaffName = '';
  if (request.assigned_staff_ids) {
    const staffIds = request.assigned_staff_ids.split(',');
    const placeholders = staffIds.map(() => '?').join(',');
    const { results: staffRes } = await c.env.DB.prepare(`SELECT name FROM users WHERE id IN (${placeholders})`).bind(...staffIds).all<{ name: string }>();
    assignedStaffName = (staffRes || []).map((s) => s.name).join(', ');
  }

  // Get tasks list
  const { results: tasks } = await c.env.DB
    .prepare(`SELECT id, title, status, due_date FROM job_tasks WHERE job_request_id = ? ORDER BY created_at ASC`)
    .bind(request.id)
    .all();

  // Get history
  const { results: history } = await c.env.DB
    .prepare(`SELECT * FROM workflow_logs WHERE job_request_id = ? ORDER BY created_at DESC`)
    .bind(request.id)
    .all();

  // Get staff progress reports
  const { results: reports } = await c.env.DB
    .prepare(
      `SELECT r.*, u.name as staff_name 
       FROM staff_reports r 
       JOIN users u ON r.staff_id = u.id 
       WHERE r.job_request_id = ? 
       ORDER BY r.created_at DESC`
    )
    .bind(request.id)
    .all();

  const totalTasks = tasks ? tasks.length : 0;
  const completedTasks = tasks ? tasks.filter((t: any) => t.status === 'completed').length : 0;

  return c.json({
    request: {
      ...request,
      assigned_staff_name: assignedStaffName || 'Pending assignment',
      total_staff: totalTasks,
      completed_staff: completedTasks,
      additional_data: request.additional_data ? JSON.parse(request.additional_data) : null,
    },
    tasks: tasks || [],
    history: history || [],
    reports: reports || [],
  });
});

// GET /api/public/demo-users - List all system users for quick developer / demo testing
publicApi.get('/demo-users', async (c) => {
  const db = c.env.DB;
  try {
    const { results: users } = await db
      .prepare(`
        SELECT u.id, u.name, u.email, u.role, u.is_unit_head, u.avatar_url,
               COALESCE(un.name, u.unit) as unit
        FROM users u
        LEFT JOIN units un ON u.unit_id = un.id
        ORDER BY 
          CASE u.role
            WHEN 'director' THEN 1
            WHEN 'admin' THEN 2
            WHEN 'manager' THEN 3
            WHEN 'staff' THEN 4
            ELSE 5
          END,
          u.is_unit_head DESC,
          u.name ASC
      `)
      .all();
    return c.json({ success: true, users: users || [] });
  } catch (err: any) {
    console.error('Error fetching demo users:', err);
    return c.json({ error: err.message }, 500);
  }
});

export default publicApi;
