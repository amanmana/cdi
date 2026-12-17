import { Hono } from 'hono';
import { D1Database } from '@cloudflare/workers-types';
import { AuthUser, verifyToken, hashPassword } from '../auth';
import { MailerEnv } from '../utils/mailer';
import { getMiHubSettings, dispatchToMiHub } from '../utils/mihubSync';

type Env = {
  Bindings: {
    DB: D1Database;
  };
  Variables: {
    user: AuthUser;
  };
};

const admin = new Hono<Env>();

admin.use('*', async (c, next) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;
  if (!token) return c.json({ error: 'Unauthorized' }, 401);

  const payload = await verifyToken(token);
  if (!payload) return c.json({ error: 'Session expired' }, 401);

  const freshUser = await c.env.DB
    .prepare(`
      SELECT u.id, u.name, u.email, u.role, u.unit_id, u.is_unit_head,
             COALESCE(u.department_id, un.department_id, d.id) as department_id,
             COALESCE(un.name, u.unit) as unit,
             d.id as managed_department_id,
             COALESCE(d.name, dept.name) as department_name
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
      .first<{ manager_unit_id: number; manager_department_id: number; manager_unit: string }>();

    c.set('user', {
      ...freshUser,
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

// Dashboard Stats
admin.get('/dashboard-stats', async (c) => {
  try {
    const db = c.env.DB;
    const user = c.get('user');

    let whereClause = '';
    const params: any[] = [];

    // Scoping for Staff vs Manager vs Client
    const managerUnit = (user as any).acting_manager_unit || user.unit;
    const managerUnitId = (user as any).acting_manager_unit_id || (user as any).unit_id;
    const managerDeptId = (user as any).managed_department_id || (user as any).department_id || (user as any).acting_manager_department_id;

    if (user.role === 'staff') {
      if (user.is_unit_head) {
        whereClause = ` WHERE (
          INSTR(',' || j.assigned_staff_ids || ',', ',' || ? || ',') > 0
          OR j.unit_id = ?
          OR j.unit = ?
          OR j.unit_id IN (SELECT id FROM units WHERE head_id = ?)
          OR j.unit IN (SELECT name FROM units WHERE head_id = ?)
          OR INSTR(JSON_EXTRACT(j.additional_data, '$.target_units'), ?) > 0
          OR INSTR(JSON_EXTRACT(j.additional_data, '$.assistance_requests'), ?) > 0
          OR EXISTS (
            SELECT 1 FROM units u_ast 
            WHERE u_ast.head_id = ? 
              AND (
                INSTR(JSON_EXTRACT(j.additional_data, '$.assistance_requests'), u_ast.name) > 0
                OR INSTR(JSON_EXTRACT(j.additional_data, '$.target_units'), u_ast.name) > 0
              )
          )
          OR EXISTS (
            SELECT 1 FROM users u_sub 
            WHERE INSTR(',' || j.assigned_staff_ids || ',', ',' || u_sub.id || ',') > 0 
              AND (u_sub.unit_id IN (SELECT id FROM units WHERE head_id = ?) OR u_sub.unit = ? OR u_sub.unit IN (SELECT name FROM units WHERE head_id = ?))
          )
        ) AND (
          j.status != 'manager_approval'
          OR j.ticket_no LIKE 'IU%'
          OR j.ticket_no LIKE 'MU%'
          OR j.current_step_name LIKE '%Unit Head%'
          OR j.current_step_name LIKE '%Head Unit%'
          OR JSON_EXTRACT(j.additional_data, '$.routing_target') = 'head_unit'
          OR JSON_EXTRACT(j.additional_data, '$.is_inter_unit') = 1
          OR JSON_EXTRACT(j.additional_data, '$.is_inter_unit') = true
          OR JSON_EXTRACT(j.additional_data, '$.is_multi_unit') = 1
          OR JSON_EXTRACT(j.additional_data, '$.is_multi_unit') = true
        )`;
        params.push(
          String(user.id),
          user.unit_id || 0,
          user.unit || '',
          user.id,
          user.id,
          user.unit || '',
          user.unit || '',
          user.id,
          user.id,
          user.unit || '',
          user.id
        );
      } else {
        whereClause = ` WHERE INSTR(',' || j.assigned_staff_ids || ',', ',' || ? || ',') > 0 AND (j.status != 'manager_approval' OR j.ticket_no LIKE 'IU%' OR j.ticket_no LIKE 'MU%' OR JSON_EXTRACT(j.additional_data, '$.is_inter_unit') = 1 OR JSON_EXTRACT(j.additional_data, '$.is_inter_unit') = true OR JSON_EXTRACT(j.additional_data, '$.is_multi_unit') = 1 OR JSON_EXTRACT(j.additional_data, '$.is_multi_unit') = true)`;
        params.push(String(user.id));
      }
    } else if (user.role === 'client') {
      whereClause = ' WHERE (j.client_email = ? OR j.client_name = ?)';
      params.push(user.email, user.name);
    } else if ((user.role === 'manager' || (user as any).is_acting_manager)) {
      if (managerDeptId) {
        whereClause = ` WHERE (
          j.department_id = ? 
          OR j.unit_id IN (SELECT id FROM units WHERE department_id = ?) 
          OR j.unit IN (SELECT name FROM units WHERE department_id = ?)
          OR j.unit_id = ? 
          OR j.unit = ?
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
          managerDeptId, managerDeptId, managerDeptId, managerUnitId || 0, managerUnit || '',
          managerDeptId, managerDeptId, managerDeptId, managerDeptId,
          managerDeptId,
          managerDeptId, managerDeptId
        );
      } else if (managerUnitId || managerUnit) {
        whereClause = ` WHERE (
          j.unit_id = ? 
          OR j.unit = ? 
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
          managerUnitId || 0, managerUnit || '', managerUnit || '',
          managerUnit || '', managerUnit || '',
          managerUnit || '',
          managerUnit || '', managerUnit || ''
        );
      }
    }

    const totalRequests = await db.prepare(`SELECT COUNT(*) as count FROM job_requests j ${whereClause}`).bind(...params).first<{ count: number }>();
    
    const pendingParams = [...params];
    const pendingClause = whereClause ? `${whereClause} AND j.status = 'manager_approval'` : " WHERE j.status = 'manager_approval'";
    const pendingApprovals = await db.prepare(`SELECT COUNT(*) as count FROM job_requests j ${pendingClause}`).bind(...pendingParams).first<{ count: number }>();

    const procParams = [...params];
    const procClause = whereClause ? `${whereClause} AND j.status = 'staff_processing'` : " WHERE j.status = 'staff_processing'";
    const processing = await db.prepare(`SELECT COUNT(*) as count FROM job_requests j ${procClause}`).bind(...procParams).first<{ count: number }>();

    const compParams = [...params];
    const compClause = whereClause
      ? `${whereClause} AND j.status = 'completed'`
      : " WHERE j.status = 'completed'";
    const completed = await db.prepare(`SELECT COUNT(*) as count FROM job_requests j ${compClause}`).bind(...compParams).first<{ count: number }>();

    const holdParams = [...params];
    const holdClause = whereClause ? `${whereClause} AND j.status = 'on_hold'` : " WHERE j.status = 'on_hold'";
    const onHold = await db.prepare(`SELECT COUNT(*) as count FROM job_requests j ${holdClause}`).bind(...holdParams).first<{ count: number }>();

    const cancelParams = [...params];
    const cancelClause = whereClause ? `${whereClause} AND j.status = 'cancelled'` : " WHERE j.status = 'cancelled'";
    const cancelled = await db.prepare(`SELECT COUNT(*) as count FROM job_requests j ${cancelClause}`).bind(...cancelParams).first<{ count: number }>();

    // Compute role-specific Action Required queue (Pending Unit Head Review OR Pending Manager Approval)
    let actionRequiredJobs: any[] = [];
    let pendingUnitHeadReviewCount = 0;
    let effectivePendingApprovalsCount = pendingApprovals?.count || 0;

    const parseAddData = (raw: any) => {
      if (!raw) return {};
      if (typeof raw === 'object') return raw;
      try {
        return JSON.parse(raw);
      } catch {
        return {};
      }
    };

    if (user.role === 'staff' && user.is_unit_head) {
      const { results: huUnits } = await db
        .prepare('SELECT id, name FROM units WHERE head_id = ?')
        .bind(user.id)
        .all<{ id: number; name: string }>();

      const myUnitIds = new Set<number>();
      const myUnitNamesLower = new Set<string>();
      if (user.unit_id) myUnitIds.add(Number(user.unit_id));
      if (user.unit) myUnitNamesLower.add(String(user.unit).toLowerCase().trim());
      ((user as any).managed_unit_ids || []).forEach((id: any) => { if (id) myUnitIds.add(Number(id)); });
      ((user as any).managed_units || []).forEach((n: any) => { if (n) myUnitNamesLower.add(String(n).toLowerCase().trim()); });
      (huUnits || []).forEach((u) => {
        myUnitIds.add(Number(u.id));
        if (u.name) myUnitNamesLower.add(u.name.toLowerCase().trim());
      });

      const { results: candidateRows } = await db
        .prepare(`
          SELECT j.id, j.ticket_no, j.title, j.client_name, j.client_email, j.status, j.current_step_name,
                 COALESCE(un.name, j.unit) as unit, j.unit_id, j.assigned_staff_ids, j.deadline, j.created_at, j.additional_data
          FROM job_requests j
          LEFT JOIN units un ON (j.unit_id = un.id OR j.unit = un.name)
          ${whereClause}
          ORDER BY j.created_at DESC
        `)
        .bind(...params)
        .all<any>();

      for (const job of candidateRows || []) {
        if (['completed', 'cancelled', 'rejected'].includes(job.status)) continue;
        const addData = parseAddData(job.additional_data);
        const isInterUnit = Boolean(job.ticket_no?.startsWith('IU') || addData?.is_inter_unit);
        const isMultiUnit = Boolean(job.ticket_no?.startsWith('MU') || addData?.is_multi_unit || (Array.isArray(addData?.target_units) && addData.target_units.length > 1));

        let needsReview = false;
        let reviewType = 'direct_head_unit';

        // 1. Pending Unit Assistance request targeted at my unit
        if (Array.isArray(addData?.assistance_requests)) {
          const pendingAssist = addData.assistance_requests.find((ar: any) => {
            const tUnit = String(ar?.target_unit || '').toLowerCase().trim();
            return ar?.status === 'pending' && tUnit && myUnitNamesLower.has(tUnit);
          });
          if (pendingAssist) {
            needsReview = true;
            reviewType = 'assistance';
          }
        }

        // 2. Multi-Unit or Inter-Unit unit_assignments check (Rule 3: disappears once staff assigned)
        if (!needsReview && addData?.unit_assignments && typeof addData.unit_assignments === 'object' && Object.keys(addData.unit_assignments).length > 0) {
          for (const [uName, uMetaRaw] of Object.entries(addData.unit_assignments)) {
            const uMeta: any = uMetaRaw || {};
            const matchesMyUnit =
              myUnitNamesLower.has(uName.toLowerCase().trim()) ||
              (uMeta.unit_id && myUnitIds.has(Number(uMeta.unit_id)));
            if (!matchesMyUnit) continue;

            const assignedList = Array.isArray(uMeta.assigned_staff_ids)
              ? uMeta.assigned_staff_ids.filter(Boolean)
              : (typeof uMeta.assigned_staff_ids === 'string'
                  ? uMeta.assigned_staff_ids.split(',').map((s: string) => s.trim()).filter(Boolean)
                  : []);
            const alreadyAssigned = uMeta.status === 'accepted' || assignedList.length > 0;
            const readyForHeadUnit = isInterUnit || uMeta.manager_approved === true || uMeta.routing_target === 'head_unit';

            if (!alreadyAssigned && readyForHeadUnit) {
              needsReview = true;
              reviewType = isInterUnit ? 'inter_unit' : 'multi_unit';
              break;
            }
          }
        }

        // 3. Single-Unit Direct-to-Head-Unit or Inter-Unit in manager_approval with no staff assigned yet
        if (!needsReview && job.status === 'manager_approval') {
          const matchesMyUnit =
            (job.unit_id && myUnitIds.has(Number(job.unit_id))) ||
            (job.unit && myUnitNamesLower.has(String(job.unit).toLowerCase().trim()));
          const stepLower = String(job.current_step_name || '').toLowerCase();
          const isDirectHU = addData?.routing_target === 'head_unit' || stepLower.includes('unit head') || stepLower.includes('head unit');
          const hasStaff = Boolean(job.assigned_staff_ids && String(job.assigned_staff_ids).trim().length > 0);

          if (matchesMyUnit && (isDirectHU || isInterUnit) && !hasStaff) {
            needsReview = true;
            reviewType = isInterUnit ? 'inter_unit' : 'direct_head_unit';
          }
        }

        if (needsReview) {
          actionRequiredJobs.push({
            id: job.id,
            ticket_no: job.ticket_no,
            title: job.title,
            client_name: job.client_name,
            unit: job.unit,
            status: job.status,
            current_step_name: job.current_step_name,
            deadline: job.deadline,
            created_at: job.created_at,
            review_type: reviewType,
          });
        }
      }
      pendingUnitHeadReviewCount = actionRequiredJobs.length;
    } else if (user.role === 'manager' || (user as any).is_acting_manager || user.role === 'admin') {
      // Load department unit names for Manager scoping
      const deptUnitNamesLower = new Set<string>();
      const deptUnitIds = new Set<number>();
      if (managerDeptId && user.role !== 'admin') {
        const { results: deptUnits } = await db
          .prepare('SELECT id, name FROM units WHERE department_id = ?')
          .bind(managerDeptId)
          .all<{ id: number; name: string }>();
        (deptUnits || []).forEach((u) => {
          deptUnitIds.add(Number(u.id));
          if (u.name) deptUnitNamesLower.add(u.name.toLowerCase().trim());
        });
      }

      const { results: pendingRows } = await db
        .prepare(`
          SELECT j.id, j.ticket_no, j.title, j.client_name, j.client_email, j.status, j.current_step_name,
                 COALESCE(un.name, j.unit) as unit, j.unit_id, j.department_id, j.deadline, j.created_at, j.additional_data
          FROM job_requests j
          LEFT JOIN units un ON (j.unit_id = un.id OR j.unit = un.name)
          ${pendingClause}
          ORDER BY j.created_at DESC
        `)
        .bind(...pendingParams)
        .all<any>();

      for (const job of pendingRows || []) {
        const addData = parseAddData(job.additional_data);
        const isInterUnit = Boolean(job.ticket_no?.startsWith('IU') || addData?.is_inter_unit);
        if (isInterUnit) continue; // Inter-Unit goes directly to Target Head Unit

        const stepLower = String(job.current_step_name || '').toLowerCase();
        let needsManagerApproval = false;
        let reviewType = 'manager_approval';

        if (addData?.unit_assignments && typeof addData.unit_assignments === 'object' && Object.keys(addData.unit_assignments).length > 0) {
          for (const [uName, uMetaRaw] of Object.entries(addData.unit_assignments)) {
            const uMeta: any = uMetaRaw || {};
            const belongsToScope =
              user.role === 'admin' ||
              (managerDeptId && uMeta.department_id && String(uMeta.department_id) === String(managerDeptId)) ||
              deptUnitNamesLower.has(uName.toLowerCase().trim()) ||
              (uMeta.unit_id && deptUnitIds.has(Number(uMeta.unit_id)));
            if (!belongsToScope) continue;

            const routedToManager = (uMeta.routing_target || 'manager') === 'manager';
            if (routedToManager && !uMeta.manager_approved && uMeta.status !== 'accepted') {
              needsManagerApproval = true;
              reviewType = 'multi_unit_manager';
              break;
            }
          }
        } else {
          const isDirectHU = addData?.routing_target === 'head_unit' || stepLower.includes('unit head') || stepLower.includes('head unit');
          if (!isDirectHU) {
            needsManagerApproval = true;
            reviewType = 'manager_approval';
          }
        }

        if (needsManagerApproval) {
          actionRequiredJobs.push({
            id: job.id,
            ticket_no: job.ticket_no,
            title: job.title,
            client_name: job.client_name,
            unit: job.unit,
            status: job.status,
            current_step_name: job.current_step_name,
            deadline: job.deadline,
            created_at: job.created_at,
            review_type: reviewType,
          });
        }
      }
      effectivePendingApprovalsCount = actionRequiredJobs.length;
    }

    const totalStaff = await db.prepare('SELECT COUNT(*) as count FROM users WHERE role = "staff"').first<{ count: number }>();
    const totalUsers = await db.prepare('SELECT COUNT(*) as count FROM users').first<{ count: number }>();

    const { results: recentRequests } = await db.prepare(
      `SELECT j.*, COALESCE(un.name, j.unit) as unit 
       FROM job_requests j 
       LEFT JOIN units un ON (j.unit_id = un.id OR j.unit = un.name) 
       ${whereClause} 
       ORDER BY j.created_at DESC LIMIT 5`
    ).bind(...params).all();

    return c.json({
      stats: {
        totalRequests: totalRequests?.count || 0,
        pendingApprovals: effectivePendingApprovalsCount,
        pendingUnitHeadReview: pendingUnitHeadReviewCount,
        actionRequiredCount: actionRequiredJobs.length,
        processing: processing?.count || 0,
        completed: completed?.count || 0,
        onHold: onHold?.count || 0,
        cancelled: cancelled?.count || 0,
        totalStaff: totalStaff?.count || 0,
        totalUsers: totalUsers?.count || 0,
      },
      actionRequiredJobs,
      recentRequests: recentRequests || [],
    });
  } catch (err: any) {
    console.error('Error in /dashboard-stats:', err);
    return c.json({ error: 'Failed to fetch dashboard stats', details: err?.message }, 500);
  }
});

// Gantt Chart Data
admin.get('/gantt', async (c) => {
  const db = c.env.DB;
  const { results } = await db.prepare(`
    SELECT j.*, COALESCE(un.name, j.unit) as unit,
           (SELECT GROUP_CONCAT(name, ', ') FROM users WHERE INSTR(',' || j.assigned_staff_ids || ',', ',' || id || ',') > 0) as assigned_staff_name,
           (SELECT COUNT(*) FROM job_tasks WHERE job_request_id = j.id) as total_staff,
           (SELECT COUNT(*) FROM job_tasks WHERE job_request_id = j.id AND status = 'completed') as completed_staff
    FROM job_requests j
    LEFT JOIN units un ON (j.unit_id = un.id OR j.unit = un.name)
    ORDER BY j.created_at DESC
  `).all();

  return c.json(results || []);
});

// Team workload list & delegations
admin.get('/team', async (c) => {
  const db = c.env.DB;
  const { results: staffMembers } = await db.prepare(`
    SELECT u.id, u.name, u.email, u.avatar_url, u.role, u.unit_id,
           COALESCE(u.department_id, un.department_id, d.id) as department_id,
           u.is_unit_head,
           COALESCE(un.name, u.unit) as unit,
           COALESCE(d.name, dept.name) as department_name,
           (SELECT COUNT(*) FROM job_requests WHERE (',' || assigned_staff_ids || ',') LIKE ('%,' || CAST(u.id AS TEXT) || ',%') AND status != 'completed') as assigned_jobs_count,
           (SELECT COUNT(DISTINCT job_request_id) FROM workflow_logs WHERE actor_id = u.id AND action = 'STAFF_DONE') as completed_jobs_count
    FROM users u
    LEFT JOIN units un ON (u.unit_id = un.id OR u.unit = un.name)
    LEFT JOIN departments d ON (u.department_id = d.id OR un.department_id = d.id)
    LEFT JOIN departments dept ON dept.manager_id = u.id
    WHERE u.role IN ('staff', 'manager') AND u.role != 'admin' AND u.id != 1 AND LOWER(u.name) NOT LIKE '%admin%'
    ORDER BY u.name ASC
  `).all();

  const { results: delegations } = await db.prepare(`
    SELECT d.*, m.name as manager_name, del.name as delegate_name, COALESCE(un.name, d.unit) as unit
    FROM delegations d
    JOIN users m ON d.manager_id = m.id
    JOIN users del ON d.delegate_id = del.id
    LEFT JOIN units un ON (d.unit_id = un.id OR d.unit = un.name)
    ORDER BY d.created_at DESC
  `).all();

  return c.json({
    staffMembers: staffMembers || [],
    delegations: delegations || [],
  });
});

// Create Delegation
admin.post('/team/delegation', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const { delegate_id, start_date, end_date } = await c.req.json();

  if (!delegate_id || !start_date || !end_date) {
    return c.json({ error: 'Missing required fields' }, 400);
  }

  await db.prepare(`
    INSERT INTO delegations (manager_id, delegate_id, unit_id, unit, start_date, end_date, status)
    VALUES (?, ?, ?, ?, ?, ?, 'active')
  `).bind(user.id, delegate_id, (user as any).unit_id || null, user.unit || 'General', start_date, end_date).run();

  return c.json({ success: true, message: 'Delegation created' });
});

// Cancel Delegation
admin.post('/team/delegation/:id/cancel', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');

  await db.prepare('UPDATE delegations SET status = "cancelled" WHERE id = ?').bind(id).run();

  return c.json({ success: true, message: 'Delegation cancelled' });
});

// ==========================================
// DEPARTMENTS CRUD & ORG STRUCTURE
// ==========================================

// List Departments (with Manager info and Units nested)
admin.get('/departments', async (c) => {
  const db = c.env.DB;
  const { results: depts } = await db.prepare(`
    SELECT d.*, m.name as manager_name, m.email as manager_email,
           (SELECT COUNT(*) FROM units WHERE units.department_id = d.id) as units_count,
           (SELECT COUNT(*) FROM users u WHERE u.department_id = d.id OR u.unit_id IN (SELECT id FROM units WHERE department_id = d.id)) as staff_count
    FROM departments d
    LEFT JOIN users m ON d.manager_id = m.id
    ORDER BY d.id ASC
  `).all();

  const { results: allUnits } = await db.prepare(`
    SELECT u.*, h.name as head_name,
           (SELECT COUNT(*) FROM users WHERE users.unit_id = u.id OR users.unit = u.name) as staff_count
    FROM units u
    LEFT JOIN users h ON u.head_id = h.id
    ORDER BY u.name ASC
  `).all();

  const formatted = (depts || []).map((d: any) => ({
    ...d,
    units: (allUnits || []).filter((u: any) => u.department_id === d.id),
  }));

  return c.json(formatted);
});

// Add Department
admin.post('/departments', async (c) => {
  const db = c.env.DB;
  const { name, description, manager_id } = await c.req.json();
  if (!name || !name.trim()) return c.json({ error: 'Department name is required' }, 400);

  const cleanName = name.trim();
  const res = await db.prepare('INSERT INTO departments (name, description, manager_id) VALUES (?, ?, ?)')
    .bind(cleanName, description || null, manager_id || null)
    .run();

  const newDeptId = res.meta.last_row_id as number;

  if (manager_id) {
    await db.prepare('UPDATE users SET department_id = ? WHERE id = ?').bind(newDeptId, manager_id).run();
  }

  return c.json({ success: true, message: 'Department created successfully', id: newDeptId });
});

// Update Department
admin.put('/departments/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const numId = parseInt(id, 10);
  const { name, description, manager_id } = await c.req.json();

  if (!name || !name.trim()) return c.json({ error: 'Department name is required' }, 400);

  await db.prepare('UPDATE departments SET name = ?, description = ?, manager_id = ? WHERE id = ?')
    .bind(name.trim(), description || null, manager_id || null, numId)
    .run();

  if (manager_id) {
    await db.prepare('UPDATE users SET department_id = ? WHERE id = ?').bind(numId, manager_id).run();
  }

  return c.json({ success: true, message: 'Department updated successfully' });
});

// Delete Department (Unlinks units & users)
admin.delete('/departments/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const numId = parseInt(id, 10);

  await db.prepare('UPDATE units SET department_id = NULL WHERE department_id = ?').bind(numId).run();
  await db.prepare('UPDATE users SET department_id = NULL WHERE department_id = ?').bind(numId).run();
  await db.prepare('DELETE FROM departments WHERE id = ?').bind(numId).run();

  return c.json({ success: true, message: 'Department deleted successfully' });
});

// ==========================================
// UNITS CRUD & PUBLIC DISPLAY CONFIGURATION
// ==========================================

// Units List (Includes Department, Head, and Public Label details)
admin.get('/units', async (c) => {
  const db = c.env.DB;
  const { results } = await db.prepare(`
    SELECT u.*, 
           d.name as department_name,
           h.name as head_name,
           h.email as head_email,
           (SELECT COUNT(*) FROM users WHERE users.unit_id = u.id OR users.unit = u.name) as staff_count 
    FROM units u 
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN users h ON u.head_id = h.id
    ORDER BY COALESCE(d.id, 999) ASC, u.name ASC
  `).all();

  const formatted = (results || []).map((u: any) => ({
    ...u,
    display_label: u.public_label && u.public_label.trim() ? u.public_label.trim() : u.name,
    form_schema: u.form_schema ? JSON.parse(u.form_schema) : [],
    staff_count: u.staff_count || 0
  }));
  return c.json(formatted);
});

// Add Unit
admin.post('/units', async (c) => {
  const db = c.env.DB;
  const { name, department_id, public_label, is_public, head_id, routing_target, suggested_staff_id, suggested_staff_name } = await c.req.json();
  if (!name || !name.trim()) return c.json({ error: 'Name is required' }, 400);

  const cleanName = name.trim();
  const res = await db.prepare(
    'INSERT INTO units (name, department_id, public_label, is_public, head_id, routing_target, suggested_staff_id, suggested_staff_name, form_schema) VALUES (?, ?, ?, ?, ?, ?, ?, ?, "[]")'
  )
    .bind(
      cleanName,
      department_id || null,
      public_label ? public_label.trim() : null,
      is_public !== undefined ? (is_public ? 1 : 0) : 1,
      head_id || null,
      routing_target || 'manager',
      suggested_staff_id ? Number(suggested_staff_id) : null,
      suggested_staff_name || null
    )
    .run();

  const newUnitId = res.meta.last_row_id as number;

  if (head_id) {
    await db.prepare('UPDATE users SET is_unit_head = 1, unit_id = ?, department_id = COALESCE(?, department_id) WHERE id = ?')
      .bind(newUnitId, department_id || null, head_id)
      .run();
  }

  return c.json({ success: true, message: 'Unit added', id: newUnitId });
});

// Update Unit (name, department, public_label, is_public, head_id, routing_target, suggested_staff, form_schema)
admin.put('/units/:id', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const id = c.req.param('id');
  const numId = parseInt(id, 10);
  const body = await c.req.json();
  const { name, department_id, public_label, is_public, head_id, routing_target, suggested_staff_id, suggested_staff_name, form_schema } = body;

  const isAdmin = user.role === 'admin' || user.role === 'director';
  const isHeadUnit = Boolean(user.is_unit_head);

  if (!isAdmin && !isHeadUnit) {
    return c.json({ error: 'Unauthorized: Only Unit Heads and Admins can configure unit settings.' }, 403);
  }

  // Fetch current unit info before update (needed for cascade and scope validation)
  const existing = await db.prepare('SELECT name, head_id FROM units WHERE id = ?').bind(numId).first<any>();
  if (!existing) return c.json({ error: 'Unit not found' }, 404);

  // If Head Unit, enforce scope to their own unit and restrict update to form_schema only
  if (!isAdmin && isHeadUnit) {
    const isOwnUnit = (existing.head_id && Number(existing.head_id) === Number(user.id)) ||
                      (user.unit_id && Number(user.unit_id) === numId) ||
                      (user.unit && existing.name && user.unit.toLowerCase().trim() === existing.name.toLowerCase().trim());
    if (!isOwnUnit) {
      return c.json({ error: 'Forbidden: You can only configure the form schema for your own unit.' }, 403);
    }

    if (form_schema !== undefined) {
      await db.prepare('UPDATE units SET form_schema = ? WHERE id = ?')
        .bind(JSON.stringify(form_schema || []), numId)
        .run();
    }
    return c.json({ success: true, message: 'Form schema updated successfully.' });
  }

  const oldName = existing?.name;
  const oldHeadId = existing?.head_id;

  const updates: string[] = [];
  const params: any[] = [];

  if (name !== undefined) {
    updates.push('name = ?');
    params.push(name.trim());
  }
  if (department_id !== undefined) {
    updates.push('department_id = ?');
    params.push(department_id || null);
  }
  if (public_label !== undefined) {
    updates.push('public_label = ?');
    params.push(public_label ? public_label.trim() : null);
  }
  if (is_public !== undefined) {
    updates.push('is_public = ?');
    params.push(is_public ? 1 : 0);
  }
  if (head_id !== undefined) {
    updates.push('head_id = ?');
    params.push(head_id || null);
  }
  if (routing_target !== undefined) {
    updates.push('routing_target = ?');
    params.push(routing_target || 'manager');
  }
  if (suggested_staff_id !== undefined || body.suggested_staff_ids !== undefined) {
    const rawStaffInput = body.suggested_staff_ids !== undefined ? body.suggested_staff_ids : suggested_staff_id;
    let staffIdToSave: string | null = null;
    let staffNameToSave: string | null = null;
    if (rawStaffInput) {
      const idList: number[] = Array.isArray(rawStaffInput)
        ? rawStaffInput.map(Number).filter((n) => !isNaN(n) && n > 0)
        : String(rawStaffInput).split(',').map((s) => Number(s.trim())).filter((n) => !isNaN(n) && n > 0);
      if (idList.length > 0) {
        staffIdToSave = idList.join(',');
        const placeholders = idList.map(() => '?').join(',');
        const staffRows = await db.prepare(`SELECT id, name FROM users WHERE id IN (${placeholders})`).bind(...idList).all<any>();
        if (staffRows?.results && staffRows.results.length > 0) {
          staffNameToSave = staffRows.results.map((r: any) => r.name).join(', ');
        }
      }
    }
    updates.push('suggested_staff_id = ?');
    params.push(staffIdToSave);
    updates.push('suggested_staff_name = ?');
    params.push(staffNameToSave);
  }
  if (form_schema !== undefined) {
    updates.push('form_schema = ?');
    params.push(JSON.stringify(form_schema || []));
  }

  if (updates.length > 0) {
    params.push(numId);
    await db.prepare(`UPDATE units SET ${updates.join(', ')} WHERE id = ?`).bind(...params).run();
  }

  // Sync unit head status
  if (head_id !== undefined && head_id !== oldHeadId) {
    if (oldHeadId) {
      // Check if oldHeadId is still head of any other unit
      const otherUnits = await db.prepare('SELECT COUNT(*) as count FROM units WHERE head_id = ? AND id != ?')
        .bind(oldHeadId, numId).first<{ count: number }>();
      if (!otherUnits || otherUnits.count === 0) {
        await db.prepare('UPDATE users SET is_unit_head = 0 WHERE id = ?').bind(oldHeadId).run();
      }
    }
    if (head_id) {
      await db.prepare('UPDATE users SET is_unit_head = 1, department_id = COALESCE(department_id, ?) WHERE id = ?')
        .bind(department_id || null, head_id)
        .run();
    }
  }

  // Cascade name changes if name updated
  if (name !== undefined && oldName && oldName !== name.trim()) {
    const newName = name.trim();
    await db.prepare('UPDATE users SET unit = ?, unit_id = ? WHERE unit = ? OR unit_id = ?')
      .bind(newName, numId, oldName, numId)
      .run();
    await db.prepare('UPDATE job_requests SET unit = ?, unit_id = ? WHERE unit = ? OR unit_id = ?')
      .bind(newName, numId, oldName, numId)
      .run();
    await db.prepare('UPDATE delegations SET unit = ?, unit_id = ? WHERE unit = ? OR unit_id = ?')
      .bind(newName, numId, oldName, numId)
      .run();
  }

  return c.json({ success: true, message: 'Unit updated' });
});

// Delete Unit (Blocked if staff or job requests are assigned to it)
admin.delete('/units/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const numId = parseInt(id, 10);

  const unit = await db.prepare('SELECT id, name FROM units WHERE id = ?').bind(numId).first<{ id: number; name: string }>();
  if (!unit) {
    return c.json({ error: 'Unit not found' }, 404);
  }

  // Check if any users belong to this unit
  const assigned = await db.prepare('SELECT COUNT(*) as count FROM users WHERE unit_id = ? OR unit = ?').bind(numId, unit.name).first<{ count: number }>();
  if (assigned && assigned.count > 0) {
    return c.json({
      error: `Tidak boleh memadam unit '${unit.name}' kerana terdapat ${assigned.count} orang pengguna/staf di dalamnya. Sila tukar unit pengguna tersebut terlebih dahulu.`
    }, 400);
  }

  // Check if any job requests belong to this unit
  const assignedJobs = await db.prepare('SELECT COUNT(*) as count FROM job_requests WHERE unit_id = ? OR unit = ?').bind(numId, unit.name).first<{ count: number }>();
  if (assignedJobs && assignedJobs.count > 0) {
    return c.json({
      error: `Cannot delete unit '${unit.name}' because it has ${assignedJobs.count} job request(s) assigned to it.`
    }, 400);
  }

  await db.prepare('DELETE FROM units WHERE id = ?').bind(numId).run();
  return c.json({ success: true, message: 'Unit deleted' });
});

// Helper: Ensure custom_services table exists and seed initial Photography service if empty
async function ensureCustomServicesTable(db: any) {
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
        INSERT INTO custom_services (name, display_label, description, department_id, target_unit_id, target_unit_name, suggested_staff_id, suggested_staff_name, is_active, form_schema)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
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
}

// Custom Services CRUD (Admin Only)
admin.get('/custom-services', async (c) => {
  const db = c.env.DB;
  await ensureCustomServicesTable(db);
  const { results } = await db.prepare(`
    SELECT s.*, d.name as department_name, u.name as unit_display_name
    FROM custom_services s
    LEFT JOIN departments d ON s.department_id = d.id
    LEFT JOIN units u ON s.target_unit_id = u.id
    ORDER BY s.id ASC
  `).all<any>();

  const list = (results || []).map((r) => ({
    ...r,
    is_active: r.is_active === 1 || r.is_active === true,
    form_schema: r.form_schema ? JSON.parse(r.form_schema) : []
  }));
  return c.json(list);
});

admin.post('/custom-services', async (c) => {
  const db = c.env.DB;
  await ensureCustomServicesTable(db);
  const body = await c.req.json();
  const { name, display_label, description, department_id, target_unit_id, suggested_staff_id, routing_target, is_active, form_schema } = body;

  if (!name || !target_unit_id) {
    return c.json({ error: 'Service name and target unit are required.' }, 400);
  }

  const unitRow = await db.prepare('SELECT id, name, department_id FROM units WHERE id = ?').bind(target_unit_id).first<any>();
  if (!unitRow) {
    return c.json({ error: 'Target unit not found.' }, 404);
  }

  let staffName: string | null = null;
  let staffIdToSave: string | null = null;
  const rawStaffInput = body.suggested_staff_ids !== undefined ? body.suggested_staff_ids : suggested_staff_id;
  if (rawStaffInput) {
    const idList: number[] = Array.isArray(rawStaffInput)
      ? rawStaffInput.map(Number).filter(n => !isNaN(n) && n > 0)
      : String(rawStaffInput).split(',').map(s => Number(s.trim())).filter(n => !isNaN(n) && n > 0);
    if (idList.length > 0) {
      staffIdToSave = idList.join(',');
      const placeholders = idList.map(() => '?').join(',');
      const staffRows = await db.prepare(`SELECT id, name FROM users WHERE id IN (${placeholders})`).bind(...idList).all<any>();
      if (staffRows?.results && staffRows.results.length > 0) {
        staffName = staffRows.results.map((r: any) => r.name).join(', ');
      }
    }
  }

  const validRouting = ['manager', 'head_unit', 'staff'].includes(routing_target) ? routing_target : 'manager';
  const deptId = department_id || unitRow.department_id || null;
  const res = await db.prepare(`
    INSERT INTO custom_services (name, display_label, description, department_id, target_unit_id, target_unit_name, suggested_staff_id, suggested_staff_name, routing_target, is_active, form_schema)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    name.trim(),
    (display_label || name).trim(),
    description || '',
    deptId,
    unitRow.id,
    unitRow.name,
    staffIdToSave,
    staffName,
    validRouting,
    is_active !== false ? 1 : 0,
    form_schema ? JSON.stringify(form_schema) : '[]'
  ).run();

  return c.json({ success: true, id: res.meta.last_row_id });
});

admin.put('/custom-services/:id', async (c) => {
  const db = c.env.DB;
  await ensureCustomServicesTable(db);
  const id = parseInt(c.req.param('id'), 10);
  const body = await c.req.json();

  const existing = await db.prepare('SELECT * FROM custom_services WHERE id = ?').bind(id).first<any>();
  if (!existing) {
    return c.json({ error: 'Custom service not found.' }, 404);
  }

  const name = body.name !== undefined ? body.name.trim() : existing.name;
  const displayLabel = body.display_label !== undefined ? body.display_label.trim() : existing.display_label;
  const description = body.description !== undefined ? body.description : existing.description;
  const targetUnitId = body.target_unit_id !== undefined ? body.target_unit_id : existing.target_unit_id;
  const routingTarget = body.routing_target !== undefined && ['manager', 'head_unit', 'staff'].includes(body.routing_target) ? body.routing_target : (existing.routing_target || 'manager');
  const isActive = body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active;
  const formSchema = body.form_schema !== undefined ? (typeof body.form_schema === 'string' ? body.form_schema : JSON.stringify(body.form_schema)) : existing.form_schema;

  let unitName = existing.target_unit_name;
  let departmentId = body.department_id !== undefined ? body.department_id : existing.department_id;
  if (body.target_unit_id && body.target_unit_id !== existing.target_unit_id) {
    const unitRow = await db.prepare('SELECT id, name, department_id FROM units WHERE id = ?').bind(targetUnitId).first<any>();
    if (unitRow) {
      unitName = unitRow.name;
      if (body.department_id === undefined) {
        departmentId = unitRow.department_id;
      }
    }
  }

  let suggestedStaffId = existing.suggested_staff_id;
  let suggestedStaffName = existing.suggested_staff_name;
  if (body.suggested_staff_id !== undefined || body.suggested_staff_ids !== undefined) {
    const rawStaffInput = body.suggested_staff_ids !== undefined ? body.suggested_staff_ids : body.suggested_staff_id;
    if (rawStaffInput) {
      const idList: number[] = Array.isArray(rawStaffInput)
        ? rawStaffInput.map(Number).filter(n => !isNaN(n) && n > 0)
        : String(rawStaffInput).split(',').map(s => Number(s.trim())).filter(n => !isNaN(n) && n > 0);
      if (idList.length > 0) {
        suggestedStaffId = idList.join(',');
        const placeholders = idList.map(() => '?').join(',');
        const staffRows = await db.prepare(`SELECT id, name FROM users WHERE id IN (${placeholders})`).bind(...idList).all<any>();
        if (staffRows?.results && staffRows.results.length > 0) {
          suggestedStaffName = staffRows.results.map((r: any) => r.name).join(', ');
        }
      } else {
        suggestedStaffId = null;
        suggestedStaffName = null;
      }
    } else {
      suggestedStaffId = null;
      suggestedStaffName = null;
    }
  }

  await db.prepare(`
    UPDATE custom_services
    SET name = ?, display_label = ?, description = ?, department_id = ?, target_unit_id = ?, target_unit_name = ?,
        suggested_staff_id = ?, suggested_staff_name = ?, routing_target = ?, is_active = ?, form_schema = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).bind(
    name,
    displayLabel,
    description,
    departmentId,
    targetUnitId,
    unitName,
    suggestedStaffId,
    suggestedStaffName,
    routingTarget,
    isActive,
    formSchema,
    id
  ).run();

  return c.json({ success: true, message: 'Custom service updated' });
});

admin.delete('/custom-services/:id', async (c) => {
  const db = c.env.DB;
  await ensureCustomServicesTable(db);
  const id = parseInt(c.req.param('id'), 10);
  await db.prepare('DELETE FROM custom_services WHERE id = ?').bind(id).run();
  return c.json({ success: true, message: 'Custom service deleted' });
});

// Users CRUD
admin.get('/users', async (c) => {
  const db = c.env.DB;
  const { results } = await db.prepare(`
    SELECT u.id, u.name, u.email, u.avatar_url, u.role, 
           COALESCE(un.name, u.unit) as unit, 
           u.unit_id,
           COALESCE(u.department_id, d.id, dept.id) as department_id,
           u.is_unit_head, u.created_at,
           COALESCE(d.name, dept.name) as department_name,
           (SELECT GROUP_CONCAT(name, ', ') FROM units WHERE head_id = u.id) as head_of_units,
           (SELECT COUNT(*) FROM job_requests j WHERE j.client_email = u.email OR LOWER(TRIM(j.client_name)) = LOWER(TRIM(u.name))) as project_count
    FROM users u
    LEFT JOIN units un ON u.unit_id = un.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN departments dept ON dept.manager_id = u.id
    ORDER BY u.id ASC
  `).all();
  return c.json(results || []);
});

// Add User
admin.post('/users', async (c) => {
  const db = c.env.DB;
  const { name, email, password, role, unit, department_id, is_unit_head } = await c.req.json();
  if (!name || !email || !password) return c.json({ error: 'Missing required fields' }, 400);

  const cleanEmail = email.toLowerCase().trim();

  try {
    const existing = await db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').bind(cleanEmail).first();
    if (existing) {
      return c.json({ error: 'Email address is already in use. Please use a different email.' }, 400);
    }

    const isManager = role === 'manager';
    const unitRow = (!isManager && unit) ? await db.prepare('SELECT id, department_id FROM units WHERE name = ?').bind(unit).first<any>() : null;
    const unitId = unitRow?.id || null;
    const resolvedDeptId = isManager ? (department_id ? Number(department_id) : null) : (unitRow?.department_id || null);
    const resolvedUnit = isManager ? null : (unit || null);
    const resolvedIsUnitHead = isManager ? 0 : (is_unit_head ? 1 : 0);

    const hash = await hashPassword(password);
    const res = await db.prepare('INSERT INTO users (name, email, password_hash, role, unit_id, unit, department_id, is_unit_head) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(name.trim(), cleanEmail, hash, role || 'staff', unitId, resolvedUnit, resolvedDeptId, resolvedIsUnitHead)
      .run();

    const newUserId = res.meta.last_row_id as number;

    if (isManager && resolvedDeptId) {
      await db.prepare('UPDATE departments SET manager_id = ? WHERE id = ?').bind(newUserId, resolvedDeptId).run();
    }

    return c.json({ success: true, message: 'User created' });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to create user' }, 400);
  }
});

// Update User
admin.put('/users/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const { name, email, password, role, unit, department_id, is_unit_head } = await c.req.json();

  const numId = parseInt(id, 10);
  const targetId = isNaN(numId) ? id : numId;
  const cleanEmail = email.toLowerCase().trim();

  try {
    const existing = await db.prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ? AND CAST(id AS TEXT) != ?')
      .bind(cleanEmail, targetId, String(id))
      .first();
    if (existing) {
      return c.json({ error: 'Email address is already in use by another user. Please use a different email.' }, 400);
    }

    const isManager = role === 'manager';
    const unitRow = (!isManager && unit) ? await db.prepare('SELECT id, department_id FROM units WHERE name = ?').bind(unit).first<any>() : null;
    const unitId = unitRow?.id || null;
    const resolvedDeptId = isManager
      ? (department_id !== undefined && department_id !== '' ? Number(department_id) : null)
      : (unitRow?.department_id || null);
    const resolvedUnit = isManager ? null : (unit || null);
    const resolvedIsUnitHead = isManager ? 0 : (is_unit_head ? 1 : 0);

    if (password) {
      const hash = await hashPassword(password);
      await db.prepare('UPDATE users SET name = ?, email = ?, password_hash = ?, role = ?, unit_id = ?, unit = ?, department_id = ?, is_unit_head = ? WHERE id = ? OR CAST(id AS TEXT) = ?')
        .bind(name.trim(), cleanEmail, hash, role, unitId, resolvedUnit, resolvedDeptId, resolvedIsUnitHead, targetId, id)
        .run();
    } else {
      await db.prepare('UPDATE users SET name = ?, email = ?, role = ?, unit_id = ?, unit = ?, department_id = ?, is_unit_head = ? WHERE id = ? OR CAST(id AS TEXT) = ?')
        .bind(name.trim(), cleanEmail, role, unitId, resolvedUnit, resolvedDeptId, resolvedIsUnitHead, targetId, id)
        .run();
    }

    if (isManager && resolvedDeptId) {
      // Clear previous department if any
      await db.prepare('UPDATE departments SET manager_id = NULL WHERE manager_id = ? AND id != ?').bind(targetId, resolvedDeptId).run();
      // Link to new department
      await db.prepare('UPDATE departments SET manager_id = ? WHERE id = ?').bind(targetId, resolvedDeptId).run();
    } else if (!isManager) {
      // If user changed away from manager, clear any department manager_id pointing to this user
      await db.prepare('UPDATE departments SET manager_id = NULL WHERE manager_id = ?').bind(targetId).run();
    }

    return c.json({ success: true, message: 'User updated' });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to update user' }, 400);
  }
});

// Check if a user has any linked job records (for smart delete UI)
admin.get('/users/:id/job-links', async (c) => {
  const db = c.env.DB;
  const idParam = c.req.param('id');
  const numId = parseInt(idParam, 10);
  const userId = !isNaN(numId) ? numId : null;

  if (userId === null) {
    return c.json({ hasJobLinks: false });
  }

  try {
    // Fetch the user's role and email
    const userRecord = await db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').bind(userId).first<{ id: number; name: string; email: string; role: string }>();
    if (!userRecord) {
      return c.json({ hasJobLinks: false });
    }

    if (userRecord.role === 'admin' || userRecord.role === 'manager' || userRecord.role === 'director') {
      return c.json({ hasJobLinks: true, reason: 'role', details: { role: userRecord.role } });
    }

    const userEmail = userRecord.email ? userRecord.email.toLowerCase().trim() : '';

    // 1. Check assigned_staff_ids and client_email in job_requests
    const jobCheck = await db.prepare(
      `SELECT COUNT(*) as count FROM job_requests 
       WHERE INSTR(',' || COALESCE(assigned_staff_ids, '') || ',', ',' || ? || ',') > 0
          OR LOWER(TRIM(client_email)) = ?`
    ).bind(String(userId), userEmail).first<{ count: number }>();

    // 2. Check job_tasks (assigned_to_user_id or assigned_by_user_id)
    const taskCheck = await db.prepare(
      `SELECT COUNT(*) as count FROM job_tasks WHERE assigned_to_user_id = ? OR assigned_by_user_id = ?`
    ).bind(userId, userId).first<{ count: number }>();

    // 3. Check workflow_logs as actor
    const logCheck = await db.prepare(
      `SELECT COUNT(*) as count FROM workflow_logs WHERE actor_id = ?`
    ).bind(userId).first<{ count: number }>();

    // 4. Check staff_reports
    const reportCheck = await db.prepare(
      `SELECT COUNT(*) as count FROM staff_reports WHERE staff_id = ?`
    ).bind(userId).first<{ count: number }>();

    // 5. Check delegations (as manager or as delegate)
    const delegationCheck = await db.prepare(
      `SELECT COUNT(*) as count FROM delegations WHERE manager_id = ? OR delegate_id = ?`
    ).bind(userId, userId).first<{ count: number }>();

    // 6. Check projects (created_by_user_id)
    const projectCheck = await db.prepare(
      `SELECT COUNT(*) as count FROM projects WHERE created_by_user_id = ?`
    ).bind(userId).first<{ count: number }>();

    const jobCount = jobCheck?.count ?? 0;
    const taskCount = taskCheck?.count ?? 0;
    const logCount = logCheck?.count ?? 0;
    const reportCount = reportCheck?.count ?? 0;
    const delegationCount = delegationCheck?.count ?? 0;
    const projectCount = projectCheck?.count ?? 0;

    const hasJobLinks =
      jobCount > 0 ||
      taskCount > 0 ||
      logCount > 0 ||
      reportCount > 0 ||
      delegationCount > 0 ||
      projectCount > 0;

    return c.json({
      hasJobLinks,
      counts: {
        jobs: jobCount,
        tasks: taskCount,
        logs: logCount,
        reports: reportCount,
        delegations: delegationCount,
        projects: projectCount,
      }
    });
  } catch (err: any) {
    console.error('Error in job-links check:', err);
    return c.json({ hasJobLinks: false, error: err.message });
  }
});

// Deactivate / Delete User (Handles clean foreign key cleanup and safe hard/soft delete)
admin.delete('/users/:id', async (c) => {
  const db = c.env.DB;
  const idParam = c.req.param('id');
  const numId = parseInt(idParam, 10);
  const userId = !isNaN(numId) ? numId : null;
  const modeParam = c.req.query('mode'); // 'permanent' or 'soft'

  if (userId === null) {
    return c.json({ error: 'Invalid user ID' }, 400);
  }

  try {
    // 1. Fetch user to check role and existence
    const userRecord = await db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').bind(userId).first<any>();
    if (!userRecord) {
      return c.json({ error: 'User not found' }, 404);
    }

    // Admins cannot delete the root System Admin account (id 1)
    if (userRecord.role === 'admin' && userRecord.id === 1) {
      return c.json({ error: 'Root System Admin account cannot be deleted.' }, 400);
    }

    const userEmail = userRecord.email ? userRecord.email.toLowerCase().trim() : '';

    // 2. Check linked records across all tables
    const jobCheck = await db.prepare(
      `SELECT COUNT(*) as count FROM job_requests 
       WHERE INSTR(',' || COALESCE(assigned_staff_ids, '') || ',', ',' || ? || ',') > 0
          OR LOWER(TRIM(client_email)) = ?`
    ).bind(String(userId), userEmail).first<{ count: number }>();

    const taskCheck = await db.prepare(
      `SELECT COUNT(*) as count FROM job_tasks WHERE assigned_to_user_id = ? OR assigned_by_user_id = ?`
    ).bind(userId, userId).first<{ count: number }>();

    const logCheck = await db.prepare(
      `SELECT COUNT(*) as count FROM workflow_logs WHERE actor_id = ?`
    ).bind(userId).first<{ count: number }>();

    const reportCheck = await db.prepare(
      `SELECT COUNT(*) as count FROM staff_reports WHERE staff_id = ?`
    ).bind(userId).first<{ count: number }>();

    const delegationCheck = await db.prepare(
      `SELECT COUNT(*) as count FROM delegations WHERE manager_id = ? OR delegate_id = ?`
    ).bind(userId, userId).first<{ count: number }>();

    const projectCheck = await db.prepare(
      `SELECT COUNT(*) as count FROM projects WHERE created_by_user_id = ?`
    ).bind(userId).first<{ count: number }>();

    const hasJobLinks =
      (jobCheck?.count ?? 0) > 0 ||
      (taskCheck?.count ?? 0) > 0 ||
      (logCheck?.count ?? 0) > 0 ||
      (reportCheck?.count ?? 0) > 0 ||
      (delegationCheck?.count ?? 0) > 0 ||
      (projectCheck?.count ?? 0) > 0;

    const isPermanent = modeParam === 'permanent' || (!hasJobLinks && modeParam !== 'soft');

    if (isPermanent) {
      // Clean up foreign keys in child tables so SQLite constraint never blocks deletion:
      await db.prepare('DELETE FROM job_tasks WHERE assigned_to_user_id = ? OR assigned_by_user_id = ?').bind(userId, userId).run();
      await db.prepare('DELETE FROM staff_reports WHERE staff_id = ?').bind(userId).run();
      await db.prepare('UPDATE units SET head_id = NULL WHERE head_id = ?').bind(userId).run();
      await db.prepare('UPDATE departments SET manager_id = NULL WHERE manager_id = ?').bind(userId).run();
      await db.prepare('DELETE FROM delegations WHERE manager_id = ? OR delegate_id = ?').bind(userId, userId).run();

      // Clean up assigned_staff_ids in job_requests
      const jobsWithStaff = await db.prepare(
        `SELECT id, assigned_staff_ids FROM job_requests 
         WHERE INSTR(',' || COALESCE(assigned_staff_ids, '') || ',', ',' || ? || ',') > 0`
      ).bind(String(userId)).all<{ id: number; assigned_staff_ids: string }>();

      if (jobsWithStaff.results && jobsWithStaff.results.length > 0) {
        for (const job of jobsWithStaff.results) {
          const currentIds = (job.assigned_staff_ids || '').split(',').map((s: string) => s.trim()).filter(Boolean);
          const updatedIds = currentIds.filter((id: string) => id !== String(userId)).join(',');
          await db.prepare('UPDATE job_requests SET assigned_staff_ids = ? WHERE id = ?')
            .bind(updatedIds || null, job.id)
            .run();
        }
      }

      // Reassign or clear user-created projects to root admin (id 1)
      await db.prepare('UPDATE projects SET created_by_user_id = 1 WHERE created_by_user_id = ?').bind(userId).run();

      // Finally, delete user from users table
      await db.prepare('DELETE FROM users WHERE id = ?').bind(userId).run();

      return c.json({ success: true, type: 'hard', message: `User "${userRecord.name}" has been permanently deleted from the database.` });
    } else {
      // Soft delete / Deactivate
      await db.prepare("UPDATE users SET role = 'archived' WHERE id = ?").bind(userId).run();
      return c.json({ success: true, type: 'soft', message: `User "${userRecord.name}" has been deactivated. Historical records and audit logs are preserved.` });
    }
  } catch (err: any) {
    console.error('Failed to delete user:', err);
    return c.json({ error: 'Failed to delete user: ' + err.message }, 500);
  }
});

// Settings
admin.get('/settings', async (c) => {
  const db = c.env.DB;
  const { results } = await db.prepare('SELECT key, value FROM system_settings').all();
  const settings: Record<string, string> = {};
  (results || []).forEach((row: any) => {
    settings[row.key] = row.value;
  });
  return c.json(settings);
});

admin.post('/settings', async (c) => {
  const db = c.env.DB;
  const data = await c.req.json();

  for (const [key, value] of Object.entries(data)) {
    await db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)')
      .bind(key, String(value))
      .run();
  }

  return c.json({ success: true, message: 'Settings saved' });
});

// POST /api/admin/mihub-test - Send a test payload to Power Automate (Admin/Director only)
admin.post('/mihub-test', async (c) => {
  const user = c.get('user');
  if (user.role !== 'admin' && user.role !== 'director') {
    return c.json({ error: 'Unauthorized: Only Admin or Director can test MI-HUB integration.' }, 403);
  }

  const db = c.env.DB;
  const settings = await getMiHubSettings(db);
  const origin = new URL(c.req.url).origin;
  const today = new Date().toISOString().slice(0, 10);

  const testPayload = {
    ticket_no: 'TEST-MIHUB',
    job_request_id: 0,
    ccirequest_url: `${origin}/portal/settings?tab=mihub`,
    event_title: '[TEST] CCI Portal to MI-HUB Power Automate Sync Verification',
    description:
      'This is an automated test record sent from ccirequest.com System Settings to verify the Microsoft Power Automate to SharePoint MI-HUB List integration. You may safely delete this test item.',
    venue: 'Dewan Utama MIMOS (Test)',
    start_date: today,
    start_time: '09:00',
    start_datetime: `${today}T09:00:00`,
    end_date: today,
    end_time: '12:00',
    end_datetime: `${today}T12:00:00`,
    event_category: 'Seminar',
    banner_image_url: '',
    requestor_name: user.name,
    requestor_email: user.email,
    pic_name: user.name,
    pic_email: user.email,
    internal_attendees: user.email,
    expected_attendance: 50,
    photographer: true,
    emcee: true,
    social_media_coverage: true,
    press_media_release: false,
    artwork: 'Test Artwork Scope: Event Poster & Digital Backdrop',
    equipment_logistics: 'Supporting Equipment: PA System, Microphone, Projector\nLogistics Arrangement: Venue Setup',
    additional_remarks: `CCI Ticket Ref: #TEST-MIHUB\nTriggered via System Settings Test Button`,
    slt_mexco_approved: 'No',
    supporting_documents: [],
  };

  const result = await dispatchToMiHub({
    settings,
    payload: testPayload,
    db,
    mailerEnv: c.env as unknown as MailerEnv,
    triggeredBy: `${user.name} (${user.email})`,
    isTest: true,
  });

  if (!result.ok) {
    return c.json({ error: result.message }, (result.status && result.status >= 400 && result.status < 600 ? result.status : 502) as any);
  }

  return c.json({ success: true, message: result.message, mode: settings.mode });
});

// Upload Dashboard Banner Image to R2
admin.post('/dashboard-banner-upload', async (c) => {
  const user = c.get('user');
  if (user.role !== 'admin' && user.role !== 'director') {
    return c.json({ error: 'Unauthorized: Only admins can upload dashboard banners.' }, 403);
  }

  try {
    const formData = await c.req.formData();
    const file = formData.get('banner') as File | null;
    if (!file) {
      return c.json({ error: 'No image file was uploaded.' }, 400);
    }

    // Safety limit: 6MB max
    if (file.size > 6 * 1024 * 1024) {
      return c.json({ error: 'Image file exceeds maximum limit of 6MB.' }, 400);
    }

    const arrayBuffer = await file.arrayBuffer();
    const mimeType = file.type || 'image/png';
    const ext = mimeType.includes('png') ? 'png' : mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : mimeType.includes('webp') ? 'webp' : 'png';
    const filename = `dashboard_banner_${Date.now()}.${ext}`;
    const r2Key = `banners/${filename}`;

    await c.env.R2.put(r2Key, arrayBuffer, {
      httpMetadata: {
        contentType: mimeType,
      },
    });

    const bannerUrl = `/api/media/banner/${filename}`;

    // Auto-update system_settings
    await c.env.DB
      .prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)')
      .bind('dashboard_banner_image_url', bannerUrl)
      .run();

    await c.env.DB
      .prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)')
      .bind('dashboard_banner_type', 'custom_image')
      .run();

    return c.json({
      success: true,
      banner_url: bannerUrl,
      message: 'Dashboard banner image uploaded and activated successfully.',
    });
  } catch (err: any) {
    console.error('Failed to upload dashboard banner to R2:', err);
    return c.json({ error: 'Failed to upload dashboard banner image.', details: err?.message }, 500);
  }
});

// Clear database transactions (Preserves users, units, and system_settings)
admin.post('/clear-transactions', async (c) => {
  const db = c.env.DB;
  const { confirm_text } = await c.req.json().catch(() => ({}));

  if (!confirm_text || String(confirm_text).trim().toLowerCase() !== 'clear data') {
    return c.json({ error: 'Security verification failed. You must type "clear data" to confirm.' }, 400);
  }

  try {
    await db.batch([
      db.prepare('DELETE FROM job_tasks'),
      db.prepare('DELETE FROM staff_reports'),
      db.prepare('DELETE FROM workflow_logs'),
      db.prepare('DELETE FROM delegations'),
      db.prepare('DELETE FROM job_requests'),
      db.prepare('DELETE FROM projects'),
      db.prepare("DELETE FROM sqlite_sequence WHERE name IN ('projects', 'job_requests', 'job_tasks', 'staff_reports', 'workflow_logs', 'delegations')"),
    ]);

    return c.json({
      success: true,
      message: 'Database transactions cleared successfully. Users, units, and system settings remain intact.',
    });
  } catch (err: any) {
    console.error('Failed to clear database transactions:', err);
    return c.json({ error: err?.message || 'Failed to clear database transactions.' }, 500);
  }
});

// Backup export
admin.get('/backup/export', async (c) => {
  const db = c.env.DB;
  const departments = await db.prepare('SELECT * FROM departments ORDER BY id ASC').all();
  const units = await db.prepare('SELECT * FROM units ORDER BY id ASC').all();
  const users = await db.prepare('SELECT * FROM users ORDER BY id ASC').all();
  const projects = await db.prepare('SELECT * FROM projects ORDER BY id ASC').all();
  const requests = await db.prepare('SELECT * FROM job_requests ORDER BY id ASC').all();
  const tasks = await db.prepare('SELECT * FROM job_tasks ORDER BY id ASC').all();
  const reports = await db.prepare('SELECT * FROM staff_reports ORDER BY id ASC').all();
  const logs = await db.prepare('SELECT * FROM workflow_logs ORDER BY id ASC').all();
  const delegations = await db.prepare('SELECT * FROM delegations ORDER BY id ASC').all();
  const settings = await db.prepare('SELECT * FROM system_settings ORDER BY key ASC').all();

  const deptList = departments.results || [];
  const unitList = units.results || [];
  const userList = users.results || [];
  const projList = projects.results || [];
  const reqList = requests.results || [];
  const taskList = tasks.results || [];
  const repList = reports.results || [];
  const logList = logs.results || [];
  const delegList = delegations.results || [];
  const settList = settings.results || [];

  const tableSummary: Record<string, number> = {
    departments: deptList.length,
    units: unitList.length,
    users: userList.length,
    projects: projList.length,
    job_requests: reqList.length,
    job_tasks: taskList.length,
    staff_reports: repList.length,
    workflow_logs: logList.length,
    delegations: delegList.length,
    system_settings: settList.length,
  };

  const totalRecords = Object.values(tableSummary).reduce((a, b) => a + b, 0);

  return c.json({
    version: '2.0',
    timestamp: new Date().toISOString(),
    system: 'CDI Management Portal',
    tables: tableSummary,
    total_records: totalRecords,
    // Root-level arrays for maximum compatibility
    departments: deptList,
    units: unitList,
    users: userList,
    projects: projList,
    job_requests: reqList,
    job_tasks: taskList,
    staff_reports: repList,
    workflow_logs: logList,
    delegations: delegList,
    system_settings: settList,
  });
});

// Backup import / restore
admin.post('/backup/import', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json();
  const { mode, data } = body;

  if (!data || typeof data !== 'object') {
    return c.json({ error: 'Invalid backup file format.' }, 400);
  }

  // Validate that the JSON file contains recognized system tables
  const rawData = data.data || data;
  const hasValidTables =
    Array.isArray(rawData.users) ||
    Array.isArray(rawData.units) ||
    Array.isArray(rawData.job_requests) ||
    Array.isArray(rawData.system_settings) ||
    Array.isArray(rawData.departments) ||
    Array.isArray(rawData.projects) ||
    Array.isArray(rawData.job_tasks);

  if (!hasValidTables) {
    return c.json({
      error: 'Invalid backup file! The uploaded JSON does not contain recognized CDI system database tables. Import aborted.',
    }, 400);
  }

  const isOverwrite = mode === 'overwrite';
  const stmts: D1PreparedStatement[] = [];

  // If overwrite mode, purge in reverse dependency order (child tables first)
  if (isOverwrite) {
    stmts.push(
      db.prepare('DELETE FROM workflow_logs'),
      db.prepare('DELETE FROM staff_reports'),
      db.prepare('DELETE FROM job_tasks'),
      db.prepare('DELETE FROM job_requests'),
      db.prepare('DELETE FROM projects'),
      db.prepare('DELETE FROM delegations'),
      db.prepare('DELETE FROM users'),
      db.prepare('DELETE FROM units'),
      db.prepare('DELETE FROM departments'),
      db.prepare('DELETE FROM system_settings'),
      db.prepare('DELETE FROM sqlite_sequence')
    );
  }

  // 1. Restore departments
  if (Array.isArray(rawData.departments)) {
    for (const d of rawData.departments) {
      stmts.push(
        db.prepare('INSERT OR REPLACE INTO departments (id, name, manager_id, description, created_at) VALUES (?, ?, ?, ?, ?)')
          .bind(d.id, d.name, d.manager_id || null, d.description || null, d.created_at || null)
      );
    }
  }

  // 2. Restore units
  if (Array.isArray(rawData.units)) {
    for (const u of rawData.units) {
      stmts.push(
        db.prepare('INSERT OR REPLACE INTO units (id, name, department_id, public_label, is_public, head_id, form_schema, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(
            u.id,
            u.name,
            u.department_id || null,
            u.public_label || null,
            u.is_public !== undefined ? (u.is_public ? 1 : 0) : 1,
            u.head_id || null,
            typeof u.form_schema === 'object' ? JSON.stringify(u.form_schema) : u.form_schema || '[]',
            u.created_at || null
          )
      );
    }
  }

  // 3. Restore users
  if (Array.isArray(rawData.users)) {
    for (const u of rawData.users) {
      stmts.push(
        db.prepare('INSERT OR REPLACE INTO users (id, name, email, password_hash, role, unit_id, unit, department_id, is_unit_head, phone, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(
            u.id,
            u.name,
            u.email,
            u.password_hash,
            u.role || 'client',
            u.unit_id || null,
            u.unit || null,
            u.department_id || null,
            u.is_unit_head ? 1 : 0,
            u.phone || null,
            u.created_at || null
          )
      );
    }
  }

  // 4. Restore projects (Mega Projects)
  if (Array.isArray(rawData.projects)) {
    for (const p of rawData.projects) {
      stmts.push(
        db.prepare('INSERT OR REPLACE INTO projects (id, code, title, description, created_by_user_id, status, status_note, start_date, target_deadline, assigned_unit_ids, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(
            p.id,
            p.code,
            p.title,
            p.description || null,
            p.created_by_user_id || 1,
            p.status || 'active',
            p.status_note || null,
            p.start_date || null,
            p.target_deadline || null,
            p.assigned_unit_ids || null,
            p.created_at || null,
            p.updated_at || null
          )
      );
    }
  }

  // 5. Restore system_settings
  if (Array.isArray(rawData.system_settings)) {
    for (const s of rawData.system_settings) {
      stmts.push(
        db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)')
          .bind(s.key, String(s.value))
      );
    }
  }

  // 6. Restore delegations
  if (Array.isArray(rawData.delegations)) {
    for (const d of rawData.delegations) {
      stmts.push(
        db.prepare('INSERT OR REPLACE INTO delegations (id, manager_id, delegate_id, unit_id, unit, start_date, end_date, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(
            d.id,
            d.manager_id,
            d.delegate_id,
            d.unit_id || null,
            d.unit,
            d.start_date,
            d.end_date,
            d.status || 'active',
            d.created_at || null
          )
      );
    }
  }

  // 7. Restore job_requests
  if (Array.isArray(rawData.job_requests)) {
    for (const r of rawData.job_requests) {
      stmts.push(
        db.prepare(`INSERT OR REPLACE INTO job_requests (id, ticket_no, client_name, client_email, title, description, unit_id, unit, department_id, project_id, status, current_step_name, assigned_staff_ids, start_date, deadline, additional_data, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .bind(
            r.id,
            r.ticket_no,
            r.client_name,
            r.client_email,
            r.title,
            r.description || null,
            r.unit_id || null,
            r.unit,
            r.department_id || null,
            r.project_id || null,
            r.status,
            r.current_step_name || null,
            r.assigned_staff_ids || null,
            r.start_date || null,
            r.deadline || null,
            typeof r.additional_data === 'object' ? JSON.stringify(r.additional_data) : r.additional_data || null,
            r.created_at || null,
            r.updated_at || null
          )
      );
    }
  }

  // 8. Restore job_tasks
  if (Array.isArray(rawData.job_tasks)) {
    for (const t of rawData.job_tasks) {
      stmts.push(
        db.prepare('INSERT OR REPLACE INTO job_tasks (id, job_request_id, title, description, assigned_to_user_id, assigned_by_user_id, status, due_date, completed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(
            t.id,
            t.job_request_id,
            t.title,
            t.description || null,
            t.assigned_to_user_id,
            t.assigned_by_user_id,
            t.status || 'pending',
            t.due_date || null,
            t.completed_at || null,
            t.created_at || null
          )
      );
    }
  }

  // 9. Restore staff_reports
  if (Array.isArray(rawData.staff_reports)) {
    for (const rep of rawData.staff_reports) {
      stmts.push(
        db.prepare('INSERT OR REPLACE INTO staff_reports (id, job_request_id, staff_id, report_text, created_at) VALUES (?, ?, ?, ?, ?)')
          .bind(rep.id, rep.job_request_id, rep.staff_id, rep.report_text, rep.created_at || null)
      );
    }
  }

  // 10. Restore workflow_logs
  if (Array.isArray(rawData.workflow_logs)) {
    for (const l of rawData.workflow_logs) {
      stmts.push(
        db.prepare('INSERT OR REPLACE INTO workflow_logs (id, job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(
            l.id,
            l.job_request_id,
            l.action,
            l.actor_id || null,
            l.actor_name || null,
            l.from_step_name || null,
            l.to_step_name || null,
            l.comment || null,
            l.created_at || null
          )
      );
    }
  }

  try {
    const CHUNK_SIZE = 100;
    for (let i = 0; i < stmts.length; i += CHUNK_SIZE) {
      const chunk = stmts.slice(i, i + CHUNK_SIZE);
      await db.batch(chunk);
    }

    return c.json({
      success: true,
      message: `Database restored successfully (${isOverwrite ? 'Full Overwrite' : 'Smart Merge'}). Processed ${stmts.length} total statements.`,
    });
  } catch (err: any) {
    console.error('Failed to restore database from backup:', err);
    return c.json({ error: err?.message || 'Failed to restore database.' }, 500);
  }
});

// =========================================================================
// R2 ATTACHMENT STORAGE MANAGER & CLEANUP (Admin Only)
// =========================================================================
async function ensureAdminAttachmentsTable(db: D1Database) {
  await db.prepare(`
    CREATE TABLE IF NOT EXISTS job_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_request_id INTEGER NOT NULL,
      r2_key TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      uploaded_by_user_id INTEGER,
      uploaded_by_name TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (job_request_id) REFERENCES job_requests(id) ON DELETE CASCADE
    )
  `).run();
}

// GET /api/admin/storage-summary - View R2 attachment storage usage & cleanable projects
admin.get('/storage-summary', async (c) => {
  const user = c.get('user');
  if (!user || !['admin', 'director'].includes(user.role)) {
    return c.json({ error: 'Unauthorized: Only Admin or Director can view storage summary.' }, 403);
  }

  const db = c.env.DB;
  await ensureAdminAttachmentsTable(db);

  try {
    const totals = await db.prepare(`
      SELECT
        COUNT(*) as total_files,
        COALESCE(SUM(file_size), 0) as total_bytes,
        COALESCE(SUM(CASE WHEN file_type = 'image' THEN 1 ELSE 0 END), 0) as image_count,
        COALESCE(SUM(CASE WHEN file_type = 'image' THEN file_size ELSE 0 END), 0) as image_bytes,
        COALESCE(SUM(CASE WHEN file_type = 'document' THEN 1 ELSE 0 END), 0) as doc_count,
        COALESCE(SUM(CASE WHEN file_type = 'document' THEN file_size ELSE 0 END), 0) as doc_bytes
      FROM job_attachments
      WHERE file_type IN ('image', 'document') AND r2_key != ''
    `).first<any>();

    const getCleanableStats = async (days: number) => {
      const dateCondition = days > 0 ? `AND datetime(COALESCE(j.updated_at, j.created_at)) <= datetime('now', '-${days} days')` : '';
      const row = await db.prepare(`
        SELECT COUNT(a.id) as files, COALESCE(SUM(a.file_size), 0) as bytes, COUNT(DISTINCT a.job_request_id) as projects
        FROM job_attachments a
        INNER JOIN job_requests j ON j.id = a.job_request_id
        WHERE j.status IN ('completed', 'cancelled', 'rejected')
          AND a.file_type IN ('image', 'document') AND a.r2_key != ''
        ${dateCondition}
      `).first<any>();
      return {
        files: Number(row?.files || 0),
        bytes: Number(row?.bytes || 0),
        projects: Number(row?.projects || 0),
      };
    };

    const [allCompleted, older90, older180, older365] = await Promise.all([
      getCleanableStats(0),
      getCleanableStats(90),
      getCleanableStats(180),
      getCleanableStats(365),
    ]);

    const { results: topProjects } = await db.prepare(`
      SELECT
        j.id as job_request_id,
        j.ticket_no,
        j.title,
        j.status,
        j.unit,
        COALESCE(j.updated_at, j.created_at) as last_updated,
        COUNT(a.id) as file_count,
        COALESCE(SUM(a.file_size), 0) as total_bytes
      FROM job_attachments a
      INNER JOIN job_requests j ON j.id = a.job_request_id
      WHERE a.file_type IN ('image', 'document') AND a.r2_key != ''
      GROUP BY j.id
      ORDER BY total_bytes DESC
      LIMIT 15
    `).all<any>();

    return c.json({
      success: true,
      quota_bytes: 10 * 1024 * 1024 * 1024, // 10 GB R2 Free Tier
      totals: {
        total_files: Number(totals?.total_files || 0),
        total_bytes: Number(totals?.total_bytes || 0),
        image_count: Number(totals?.image_count || 0),
        image_bytes: Number(totals?.image_bytes || 0),
        doc_count: Number(totals?.doc_count || 0),
        doc_bytes: Number(totals?.doc_bytes || 0),
      },
      cleanable: {
        all_completed: allCompleted,
        older_90_days: older90,
        older_180_days: older180,
        older_365_days: older365,
      },
      top_projects: topProjects || [],
    });
  } catch (err: any) {
    console.error('Failed to compute storage summary:', err);
    return c.json({ error: err?.message || 'Failed to compute storage summary.' }, 500);
  }
});

// POST /api/admin/storage-cleanup - Delete old R2 attachments while preserving D1 project records
admin.post('/storage-cleanup', async (c) => {
  const user = c.get('user');
  if (!user || user.role !== 'admin') {
    return c.json({ error: 'Unauthorized: Only Admin can run storage cleanup.' }, 403);
  }

  const db = c.env.DB;
  await ensureAdminAttachmentsTable(db);

  try {
    const body = await c.req.json();
    const mode = body.mode as 'completed_older_than' | 'project';
    const days = Number(body.days ?? 180);
    const jobRequestId = Number(body.job_request_id || 0);

    let rows: any[] = [];

    if (mode === 'project' && jobRequestId > 0) {
      const res = await db.prepare(`
        SELECT id, job_request_id, r2_key, file_size
        FROM job_attachments
        WHERE job_request_id = ? AND file_type IN ('image', 'document') AND r2_key != ''
      `).bind(jobRequestId).all<any>();
      rows = res.results || [];
    } else if (mode === 'completed_older_than') {
      const safeDays = [0, 90, 180, 365].includes(days) ? days : 180;
      const dateCondition = safeDays > 0 ? `AND datetime(COALESCE(j.updated_at, j.created_at)) <= datetime('now', '-${safeDays} days')` : '';
      const res = await db.prepare(`
        SELECT a.id, a.job_request_id, a.r2_key, a.file_size
        FROM job_attachments a
        INNER JOIN job_requests j ON j.id = a.job_request_id
        WHERE j.status IN ('completed', 'cancelled', 'rejected')
          AND a.file_type IN ('image', 'document') AND a.r2_key != ''
        ${dateCondition}
      `).all<any>();
      rows = res.results || [];
    } else {
      return c.json({ error: 'Invalid cleanup mode.' }, 400);
    }

    if (rows.length === 0) {
      return c.json({
        success: true,
        deleted_files: 0,
        freed_bytes: 0,
        affected_projects: 0,
        message: 'No matching attachments found to clean up.',
      });
    }

    // Delete objects from R2 in batches
    const CHUNK = 20;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const slice = rows.slice(i, i + CHUNK);
      await Promise.all(slice.map((r) => c.env.R2.delete(r.r2_key).catch(() => {})));
    }

    // Group by project for Activity History logging
    const perProject = new Map<number, { count: number; bytes: number }>();
    let freedBytes = 0;
    for (const r of rows) {
      freedBytes += Number(r.file_size || 0);
      const prev = perProject.get(r.job_request_id) || { count: 0, bytes: 0 };
      prev.count += 1;
      prev.bytes += Number(r.file_size || 0);
      perProject.set(r.job_request_id, prev);
    }

    // Delete rows from job_attachments
    const deleteStmts = rows.map((r) => db.prepare('DELETE FROM job_attachments WHERE id = ?').bind(r.id));
    for (let i = 0; i < deleteStmts.length; i += 50) {
      await db.batch(deleteStmts.slice(i, i + 50));
    }

    // Record cleanup audit log in each affected project's Activity History
    const logStmts = Array.from(perProject.entries()).map(([projId, info]) => {
      const mb = (info.bytes / (1024 * 1024)).toFixed(2);
      return db.prepare(`
        INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, comment, created_at)
        VALUES (?, 'ATTACHMENT_CLEANUP', ?, ?, ?, datetime('now', '+8 hours'))
      `).bind(
        projId,
        user.id,
        user.name,
        `Storage Manager cleared ${info.count} archived attachment(s) (${mb} MB) to free R2 storage. Project record preserved.`
      );
    });
    for (let i = 0; i < logStmts.length; i += 50) {
      await db.batch(logStmts.slice(i, i + 50));
    }

    return c.json({
      success: true,
      deleted_files: rows.length,
      freed_bytes: freedBytes,
      affected_projects: perProject.size,
      message: `Successfully cleared ${rows.length} attachment(s) across ${perProject.size} project(s).`,
    });
  } catch (err: any) {
    console.error('Storage cleanup failed:', err);
    return c.json({ error: err?.message || 'Storage cleanup failed.' }, 500);
  }
});

export default admin;
