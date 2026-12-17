import { Hono } from 'hono';
import { D1Database, R2Bucket } from '@cloudflare/workers-types';
import { AuthUser, verifyToken } from '../auth';

type Env = {
  Bindings: {
    DB: D1Database;
    R2: R2Bucket;
  };
  Variables: {
    user: AuthUser;
  };
};

const projectsRouter = new Hono<Env>();

projectsRouter.use('*', async (c, next) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;
  if (!token) return c.json({ error: 'Unauthorized' }, 401);

  const payload = await verifyToken(token);
  if (!payload) return c.json({ error: 'Session expired' }, 401);

  c.set('user', payload);
  await next();
});

// GET /api/projects - List all mega projects with live progress & unit stats
projectsRouter.get('/', async (c) => {
  const db = c.env.DB;

  try {
    const { results: projectRows } = await db
      .prepare(
        `SELECT p.*, u.name as creator_name, u.role as creator_role
         FROM projects p
         LEFT JOIN users u ON p.created_by_user_id = u.id
         ORDER BY p.created_at DESC`
      )
      .all<any>();

    // Fetch all job requests linked to any project
    const { results: jobRows } = await db
      .prepare(
        `SELECT id, ticket_no, title, unit, unit_id, status, project_id, deadline, created_at
         FROM job_requests
         WHERE project_id IS NOT NULL`
      )
      .all<any>();

    // Fetch all active units for name lookup
    const { results: unitRows } = await db
      .prepare(`SELECT id, name FROM units`)
      .all<{ id: number; name: string }>();
    const unitMap = new Map(unitRows?.map(u => [u.id, u.name]));

    const projectsWithProgress = (projectRows || []).map((p) => {
      const linkedJobs = (jobRows || []).filter((j) => j.project_id === p.id);
      const totalJobs = linkedJobs.length;
      const completedJobs = linkedJobs.filter((j) => j.status === 'completed').length;
      const inProgressJobs = linkedJobs.filter((j) => j.status === 'staff_processing').length;
      const pendingJobs = linkedJobs.filter((j) => j.status === 'manager_approval' || j.status === 'on_hold').length;

      // Calculate progress percentage based on completed jobs ratio
      let progressPercent = 0;
      if (totalJobs > 0) {
        progressPercent = Math.round((completedJobs / totalJobs) * 100);
      }

      // Parse assigned unit ids
      let assignedUnitIds: number[] = [];
      try {
        if (p.assigned_unit_ids) {
          assignedUnitIds = JSON.parse(p.assigned_unit_ids);
        }
      } catch {
        assignedUnitIds = [];
      }

      const assignedUnits = assignedUnitIds.map((uid) => ({
        id: uid,
        name: unitMap.get(uid) || `Unit #${uid}`,
        has_task: linkedJobs.some((j) => j.unit_id === uid),
        is_completed: linkedJobs.some((j) => j.unit_id === uid && j.status === 'completed'),
      }));

      return {
        ...p,
        total_jobs: totalJobs,
        completed_jobs: completedJobs,
        in_progress_jobs: inProgressJobs,
        pending_jobs: pendingJobs,
        progress_percent: progressPercent,
        assigned_units: assignedUnits,
        jobs: linkedJobs,
      };
    });

    return c.json({
      success: true,
      projects: projectsWithProgress,
    });
  } catch (err: any) {
    console.error('Error fetching projects:', err);
    return c.json({ error: err.message || 'Failed to fetch projects.' }, 500);
  }
});

// GET /api/projects/:id - Detailed project info with all associated jobs & timeline
projectsRouter.get('/:id', async (c) => {
  const db = c.env.DB;
  const id = Number(c.req.param('id'));

  try {
    const project = await db
      .prepare(
        `SELECT p.*, u.name as creator_name, u.role as creator_role, u.email as creator_email
         FROM projects p
         LEFT JOIN users u ON p.created_by_user_id = u.id
         WHERE p.id = ?`
      )
      .bind(id)
      .first<any>();

    if (!project) {
      return c.json({ error: 'Project not found.' }, 404);
    }

    const { results: linkedJobs } = await db
      .prepare(
        `SELECT j.*, 
                COALESCE(d.name, ud.name, 'General Department') as department_name
         FROM job_requests j
         LEFT JOIN departments d ON j.department_id = d.id
         LEFT JOIN units un ON (j.unit_id = un.id OR LOWER(TRIM(j.unit)) = LOWER(TRIM(un.name)))
         LEFT JOIN departments ud ON un.department_id = ud.id
         WHERE j.project_id = ?
         GROUP BY j.id
         ORDER BY j.created_at DESC`
      )
      .bind(id)
      .all<any>();

    const totalJobs = (linkedJobs || []).length;
    const completedJobs = (linkedJobs || []).filter((j) => j.status === 'completed').length;
    const progressPercent = totalJobs > 0 ? Math.round((completedJobs / totalJobs) * 100) : 0;

    let assignedUnitIds: number[] = [];
    try {
      if (project.assigned_unit_ids) {
        assignedUnitIds = JSON.parse(project.assigned_unit_ids);
      }
    } catch {
      assignedUnitIds = [];
    }

    const { results: unitRows } = await db.prepare(`SELECT id, name, department_id FROM units`).all<any>();
    const unitMap = new Map(unitRows?.map((u) => [u.id, u.name]));

    // Compute authoritative per-job view permission for the current user
    const currentUser = c.get('user');
    const isGlobalLeader = currentUser.role === 'admin' || currentUser.role === 'director';
    const isManagerRole = currentUser.role === 'manager' || Boolean((currentUser as any).is_acting_manager);

    const allowedUnitIds = new Set<number>();
    const allowedUnitNames = new Set<string>();
    const allowedDeptIds = new Set<number>();

    if (!isGlobalLeader) {
      if (currentUser.unit) allowedUnitNames.add(String(currentUser.unit).toLowerCase().trim());
      if ((currentUser as any).acting_manager_unit) {
        allowedUnitNames.add(String((currentUser as any).acting_manager_unit).toLowerCase().trim());
      }
      if ((currentUser as any).unit_id) allowedUnitIds.add(Number((currentUser as any).unit_id));
      if ((currentUser as any).department_id) allowedDeptIds.add(Number((currentUser as any).department_id));

      // Headed units
      const { results: headedUnits } = await db
        .prepare('SELECT id, name FROM units WHERE head_id = ?')
        .bind(currentUser.id)
        .all<{ id: number; name: string }>();
      (headedUnits || []).forEach((u) => {
        if (u.id) allowedUnitIds.add(Number(u.id));
        if (u.name) allowedUnitNames.add(String(u.name).toLowerCase().trim());
      });

      const isUnitHeadRole = Boolean((currentUser as any).is_unit_head) || (headedUnits || []).length > 0;
      (currentUser as any)._resolved_is_unit_head = isUnitHeadRole;

      if (isManagerRole) {
        const { results: managedDepts } = await db
          .prepare('SELECT id FROM departments WHERE manager_id = ?')
          .bind(currentUser.id)
          .all<{ id: number }>();
        (managedDepts || []).forEach((d) => {
          if (d.id) allowedDeptIds.add(Number(d.id));
        });

        if ((currentUser as any).is_acting_manager) {
          const { results: delegRows } = await db
            .prepare(`
              SELECT d.unit_id, m.department_id as mgr_dept_id
              FROM delegations d
              LEFT JOIN users m ON d.manager_id = m.id
              WHERE d.delegate_id = ? AND d.status = 'active'
            `)
            .bind(currentUser.id)
            .all<{ unit_id: number | null; mgr_dept_id: number | null }>();
          (delegRows || []).forEach((dr) => {
            if (dr.unit_id) allowedUnitIds.add(Number(dr.unit_id));
            if (dr.mgr_dept_id) allowedDeptIds.add(Number(dr.mgr_dept_id));
          });
        }

        (unitRows || []).forEach((u: any) => {
          if (u.department_id && allowedDeptIds.has(Number(u.department_id))) {
            allowedUnitIds.add(Number(u.id));
            if (u.name) allowedUnitNames.add(String(u.name).toLowerCase().trim());
          }
        });
      }
    }

    const isRegularStaff = !isGlobalLeader && !isManagerRole && !Boolean((currentUser as any)._resolved_is_unit_head);

    const isSameUnit = (job: any): boolean => {
      if (job.unit_id && allowedUnitIds.has(Number(job.unit_id))) return true;
      if (job.unit && allowedUnitNames.has(String(job.unit).toLowerCase().trim())) return true;
      return false;
    };

    const canViewJob = (job: any): boolean => {
      if (isGlobalLeader) return true;

      // Explicitly assigned staff
      if (job.assigned_staff_ids) {
        const ids = String(job.assigned_staff_ids).split(',').map((s) => Number(s.trim()));
        if (ids.includes(Number(currentUser.id))) return true;
      }

      // Check cross-unit / multi-unit explicit staff assignment in additional_data
      let parsedAdd: any = null;
      try {
        parsedAdd =
          typeof job.additional_data === 'string' && job.additional_data
            ? JSON.parse(job.additional_data)
            : job.additional_data;
      } catch {
        parsedAdd = null;
      }

      if (parsedAdd && typeof parsedAdd === 'object') {
        if (parsedAdd.unit_assignments && typeof parsedAdd.unit_assignments === 'object') {
          for (const v of Object.values<any>(parsedAdd.unit_assignments)) {
            if (Array.isArray(v?.assigned_staff_ids) && v.assigned_staff_ids.map(Number).includes(Number(currentUser.id))) {
              return true;
            }
          }
        }
        if (Array.isArray(parsedAdd.assistance_requests)) {
          for (const ar of parsedAdd.assistance_requests) {
            if (Number(ar?.requester_id) === Number(currentUser.id) || Number(ar?.assigned_staff_id) === Number(currentUser.id)) {
              return true;
            }
          }
        }
      }

      // Regular staff (non-Unit Head) can ONLY view jobs explicitly assigned to them (Rule 4)
      if (isRegularStaff) {
        return false;
      }

      // Managers & Unit Heads can view jobs belonging to their managed department/unit(s) or invited via inter-unit/assistance
      if (isManagerRole && job.department_id && allowedDeptIds.has(Number(job.department_id))) return true;
      if (isSameUnit(job)) return true;

      if (parsedAdd && typeof parsedAdd === 'object') {
        if (parsedAdd.requester_unit && allowedUnitNames.has(String(parsedAdd.requester_unit).toLowerCase().trim())) return true;
        if (Array.isArray(parsedAdd.assistance_requests)) {
          for (const ar of parsedAdd.assistance_requests) {
            if (ar?.target_unit && allowedUnitNames.has(String(ar.target_unit).toLowerCase().trim())) return true;
          }
        }
      }
      return false;
    };

    const annotatedJobs = (linkedJobs || []).map((job: any) => ({
      ...job,
      can_view: canViewJob(job),
      restricted_label: isManagerRole
        ? 'Other Dept'
        : isRegularStaff && isSameUnit(job)
        ? 'Not Assigned'
        : 'Other Unit',
    }));

    const unitBreakdown = assignedUnitIds.map((uid) => {
      const unitJobs = annotatedJobs.filter((j) => j.unit_id === uid);
      const isDone = unitJobs.length > 0 && unitJobs.every((j) => j.status === 'completed');
      return {
        unit_id: uid,
        unit_name: unitMap.get(uid) || `Unit #${uid}`,
        total_tasks: unitJobs.length,
        completed_tasks: unitJobs.filter((j) => j.status === 'completed').length,
        is_done: isDone,
        jobs: unitJobs,
      };
    });

    const availableUnits = (unitRows || [])
      .filter((u) => !assignedUnitIds.includes(u.id))
      .map((u) => ({ id: u.id, name: u.name }));

    return c.json({
      success: true,
      project: {
        ...project,
        total_jobs: totalJobs,
        completed_jobs: completedJobs,
        progress_percent: progressPercent,
        unit_breakdown: unitBreakdown,
        available_units: availableUnits,
        jobs: annotatedJobs,
      },
    });
  } catch (err: any) {
    console.error('Error fetching project detail:', err);
    return c.json({ error: err.message || 'Failed to fetch project detail.' }, 500);
  }
});

// POST /api/projects - Create a new mega project and automatically initialize unit jobs
projectsRouter.post('/', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');

  // Allow director and admin to create mega projects
  if (user.role !== 'director' && user.role !== 'admin') {
    return c.json({ error: 'Only Director or Admin can create Mega Projects.' }, 403);
  }

  try {
    const { code, title, description, start_date, target_deadline, unit_ids } = await c.req.json();

    if (!code || !code.trim()) {
      return c.json({ error: 'Project code (e.g. MTP2026) is required.' }, 400);
    }
    if (!title || !title.trim()) {
      return c.json({ error: 'Project title is required.' }, 400);
    }

    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');

    // Check duplicate code
    const existing = await db
      .prepare('SELECT id FROM projects WHERE code = ?')
      .bind(cleanCode)
      .first<{ id: number }>();
    if (existing) {
      return c.json({ error: `Project code "${cleanCode}" is already in use. Please use a unique code.` }, 400);
    }

    const unitIdsArr: number[] = Array.isArray(unit_ids) ? unit_ids.map(Number) : [];
    const assignedJson = JSON.stringify(unitIdsArr);

    // Insert Project
    const projectRes = await db
      .prepare(
        `INSERT INTO projects (code, title, description, created_by_user_id, status, start_date, target_deadline, assigned_unit_ids, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'active', ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
      )
      .bind(
        cleanCode,
        title.trim(),
        description?.trim() || null,
        user.id,
        start_date || new Date().toISOString().split('T')[0],
        target_deadline || null,
        assignedJson
      )
      .run();

    const projectId = projectRes.meta.last_row_id as number;

    // Automatically spawn initial job request for each selected unit
    if (unitIdsArr.length > 0) {
      const { results: units } = await db
        .prepare(`SELECT id, name, department_id FROM units WHERE id IN (${unitIdsArr.map(() => '?').join(',')})`)
        .bind(...unitIdsArr)
        .all<{ id: number; name: string; department_id: number | null }>();

      for (const unit of units || []) {
        const randNum = Math.floor(100000 + Math.random() * 900000);
        const ticketNo = `PR-${cleanCode}-${randNum}`;

        const jobRes = await db
          .prepare(
            `INSERT INTO job_requests (ticket_no, client_name, client_email, title, description, unit, unit_id, department_id, status, current_step_name, start_date, deadline, project_id, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'staff_processing', 'Staff Processing', ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
          )
          .bind(
            ticketNo,
            `Mega Project (${cleanCode})`,
            user.email,
            `[${cleanCode}] ${title.trim()} — ${unit.name} Deliverables`,
            `Direct Mega Project assignment initiated by Director ${user.name}.\n\nScope of Work:\n${description?.trim() || 'Please assign unit team members and deliver required tasks.'}`,
            unit.name,
            unit.id,
            unit.department_id,
            start_date || new Date().toISOString().split('T')[0],
            target_deadline || null,
            projectId
          )
          .run();

        const jobId = jobRes.meta.last_row_id as number;

        // Log to workflow_logs
        await db
          .prepare(
            `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
             VALUES (?, 'PROJECT_DELEGATED', ?, ?, 'Director Initiative', 'Staff Processing', ?)`
          )
          .bind(
            jobId,
            user.id,
            user.name,
            `Director ${user.name} created Mega Project "${cleanCode}" and assigned to unit ${unit.name}`
          )
          .run();
      }
    }

    return c.json({
      success: true,
      message: `Mega Project "${cleanCode}" created with ${unitIdsArr.length} unit assignments.`,
      project_id: projectId,
    });
  } catch (err: any) {
    console.error('Error creating project:', err);
    return c.json({ error: err.message || 'Failed to create project.' }, 500);
  }
});

// PUT /api/projects/:id/status - Update project status & status note (Director & Admin only)
projectsRouter.put('/:id/status', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const id = Number(c.req.param('id'));

  // Only Director or Admin can update Mega Project master status
  if (user.role !== 'director' && user.role !== 'admin') {
    return c.json({ error: 'Permission denied. Only Director or Admin can change Mega Project status.' }, 403);
  }

  try {
    const { status, status_note } = await c.req.json();

    const allowedStatuses = ['active', 'pending', 'completed', 'on_hold', 'cancelled'];
    if (!status || !allowedStatuses.includes(status)) {
      return c.json({ error: `Invalid status. Allowed values: ${allowedStatuses.join(', ')}` }, 400);
    }

    await db
      .prepare(
        `UPDATE projects 
         SET status = ?, status_note = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .bind(status, status_note?.trim() || null, id)
      .run();

    return c.json({
      success: true,
      message: `Project status successfully updated to "${status}".`,
    });
  } catch (err: any) {
    console.error('Error updating project status:', err);
    return c.json({ error: err.message || 'Failed to update project status.' }, 500);
  }
});

// PUT /api/projects/:id - Edit project metadata (Director, Admin)
projectsRouter.put('/:id', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const id = Number(c.req.param('id'));

  if (user.role !== 'director' && user.role !== 'admin') {
    return c.json({ error: 'Permission denied. Only Director or Admin can edit Mega Project details.' }, 403);
  }

  try {
    const { title, description, start_date, target_deadline, unit_ids, status, status_note } = await c.req.json();

    if (!title || !title.trim()) {
      return c.json({ error: 'Project title is required.' }, 400);
    }

    const assignedJson = Array.isArray(unit_ids) ? JSON.stringify(unit_ids.map(Number)) : undefined;

    let updateQuery = `
      UPDATE projects 
      SET title = ?, 
          description = ?, 
          start_date = ?, 
          target_deadline = ?,
          status = COALESCE(?, status),
          status_note = COALESCE(?, status_note),
          updated_at = CURRENT_TIMESTAMP
    `;
    const bindParams: any[] = [
      title.trim(),
      description?.trim() || null,
      start_date || null,
      target_deadline || null,
      status || null,
      status_note !== undefined ? status_note : null,
    ];

    if (assignedJson !== undefined) {
      updateQuery += `, assigned_unit_ids = ?`;
      bindParams.push(assignedJson);
    }

    updateQuery += ` WHERE id = ?`;
    bindParams.push(id);

    await db.prepare(updateQuery).bind(...bindParams).run();

    return c.json({
      success: true,
      message: 'Project details updated successfully.',
    });
  } catch (err: any) {
    console.error('Error editing project:', err);
    return c.json({ error: err.message || 'Failed to edit project.' }, 500);
  }
});

// Helper: Permanently delete a Mega Project auto-generated deliverable ticket and its R2 attachments
async function deleteDeliverableTicket(db: D1Database, r2: R2Bucket | undefined, jobId: number) {
  try {
    const { results: attRows } = await db
      .prepare('SELECT r2_key FROM job_attachments WHERE job_request_id = ?')
      .bind(jobId)
      .all<{ r2_key: string }>();
    if (r2 && attRows && attRows.length > 0) {
      await Promise.all(
        attRows.filter((r) => Boolean(r.r2_key)).map((r) => r2.delete(r.r2_key).catch(() => {}))
      );
    }
    await db.prepare('DELETE FROM job_attachments WHERE job_request_id = ?').bind(jobId).run();
  } catch {
    // Ignore if job_attachments table has not been initialized yet
  }

  await db.batch([
    db.prepare('DELETE FROM job_tasks WHERE job_request_id = ?').bind(jobId),
    db.prepare('DELETE FROM staff_reports WHERE job_request_id = ?').bind(jobId),
    db.prepare('DELETE FROM workflow_logs WHERE job_request_id = ?').bind(jobId),
    db.prepare('DELETE FROM job_requests WHERE id = ?').bind(jobId),
  ]);
}

// POST /api/projects/:id/units - Add participating unit(s) to an existing Mega Project (Director & Admin only)
projectsRouter.post('/:id/units', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const projectId = Number(c.req.param('id'));

  if (user.role !== 'director' && user.role !== 'admin') {
    return c.json({ error: 'Permission denied. Only Director or Admin can add units to a Mega Project.' }, 403);
  }

  try {
    const body = await c.req.json();
    const incomingIds: number[] = Array.isArray(body.unit_ids)
      ? body.unit_ids.map((n: any) => Number(n)).filter((n: number) => !isNaN(n) && n > 0)
      : [];

    if (incomingIds.length === 0) {
      return c.json({ error: 'Please select at least one unit to add.' }, 400);
    }

    const project = await db.prepare('SELECT * FROM projects WHERE id = ?').bind(projectId).first<any>();
    if (!project) {
      return c.json({ error: 'Mega Project not found.' }, 404);
    }

    let currentUnitIds: number[] = [];
    try {
      if (project.assigned_unit_ids) {
        currentUnitIds = JSON.parse(project.assigned_unit_ids);
      }
    } catch {
      currentUnitIds = [];
    }

    const newUnitIds = incomingIds.filter((uid) => !currentUnitIds.includes(uid));
    if (newUnitIds.length === 0) {
      return c.json({ error: 'Selected unit(s) are already part of this Mega Project.' }, 400);
    }

    const { results: units } = await db
      .prepare(`SELECT id, name, department_id FROM units WHERE id IN (${newUnitIds.map(() => '?').join(',')})`)
      .bind(...newUnitIds)
      .all<{ id: number; name: string; department_id: number | null }>();

    if (!units || units.length === 0) {
      return c.json({ error: 'Selected unit(s) not found.' }, 404);
    }

    const updatedUnitIds = [...currentUnitIds, ...units.map((u) => u.id)];
    await db
      .prepare('UPDATE projects SET assigned_unit_ids = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .bind(JSON.stringify(updatedUnitIds), projectId)
      .run();

    const cleanCode = project.code;
    const actorLabel = user.role === 'director' ? `Director ${user.name}` : `Admin ${user.name}`;

    for (const unit of units) {
      const randNum = Math.floor(100000 + Math.random() * 900000);
      const ticketNo = `PR-${cleanCode}-${randNum}`;

      const jobRes = await db
        .prepare(
          `INSERT INTO job_requests (ticket_no, client_name, client_email, title, description, unit, unit_id, department_id, status, current_step_name, start_date, deadline, project_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'staff_processing', 'Staff Processing', ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`
        )
        .bind(
          ticketNo,
          `Mega Project (${cleanCode})`,
          user.email,
          `[${cleanCode}] ${project.title} — ${unit.name} Deliverables`,
          `Direct Mega Project assignment added by ${actorLabel}.\n\nScope of Work:\n${project.description || 'Please assign unit team members and deliver required tasks.'}`,
          unit.name,
          unit.id,
          unit.department_id,
          project.start_date || new Date().toISOString().split('T')[0],
          project.target_deadline || null,
          projectId
        )
        .run();

      const jobId = jobRes.meta.last_row_id as number;

      await db
        .prepare(
          `INSERT INTO workflow_logs (job_request_id, action, actor_id, actor_name, from_step_name, to_step_name, comment)
           VALUES (?, 'PROJECT_DELEGATED', ?, ?, 'Director Initiative', 'Staff Processing', ?)`
        )
        .bind(
          jobId,
          user.id,
          user.name,
          `${actorLabel} added unit ${unit.name} to Mega Project "${cleanCode}"`
        )
        .run();
    }

    return c.json({
      success: true,
      message: `Added ${units.length} unit(s) (${units.map((u) => u.name).join(', ')}) to Mega Project "${cleanCode}".`,
    });
  } catch (err: any) {
    console.error('Error adding unit to Mega Project:', err);
    return c.json({ error: err.message || 'Failed to add unit to Mega Project.' }, 500);
  }
});

// DELETE /api/projects/:id/units/:unitId - Remove a participating unit from Mega Project (Director & Admin only)
projectsRouter.delete('/:id/units/:unitId', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const projectId = Number(c.req.param('id'));
  const unitId = Number(c.req.param('unitId'));

  if (user.role !== 'director' && user.role !== 'admin') {
    return c.json({ error: 'Permission denied. Only Director or Admin can remove units from a Mega Project.' }, 403);
  }

  try {
    const project = await db.prepare('SELECT * FROM projects WHERE id = ?').bind(projectId).first<any>();
    if (!project) {
      return c.json({ error: 'Mega Project not found.' }, 404);
    }

    let currentUnitIds: number[] = [];
    try {
      if (project.assigned_unit_ids) {
        currentUnitIds = JSON.parse(project.assigned_unit_ids);
      }
    } catch {
      currentUnitIds = [];
    }

    const updatedUnitIds = currentUnitIds.filter((uid) => Number(uid) !== unitId);
    await db
      .prepare('UPDATE projects SET assigned_unit_ids = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .bind(JSON.stringify(updatedUnitIds), projectId)
      .run();

    // Handle linked tickets for this unit under this Mega Project
    const { results: unitJobs } = await db
      .prepare('SELECT id, ticket_no FROM job_requests WHERE project_id = ? AND unit_id = ?')
      .bind(projectId, unitId)
      .all<{ id: number; ticket_no: string }>();

    let deletedCount = 0;
    let unlinkedCount = 0;

    for (const job of unitJobs || []) {
      if (String(job.ticket_no || '').startsWith('PR-')) {
        await deleteDeliverableTicket(db, c.env.R2, job.id);
        deletedCount++;
      } else {
        await db.prepare('UPDATE job_requests SET project_id = NULL WHERE id = ?').bind(job.id).run();
        unlinkedCount++;
      }
    }

    return c.json({
      success: true,
      deleted_tickets: deletedCount,
      unlinked_tickets: unlinkedCount,
      message: `Unit removed from Mega Project (${deletedCount} deliverable ticket(s) deleted${unlinkedCount > 0 ? `, ${unlinkedCount} linked task(s) unlinked` : ''}).`,
    });
  } catch (err: any) {
    console.error('Error removing unit from Mega Project:', err);
    return c.json({ error: err.message || 'Failed to remove unit from Mega Project.' }, 500);
  }
});

// DELETE /api/projects/:id/jobs/:jobId - Remove/unlink a single task row from Mega Project (Director & Admin only)
projectsRouter.delete('/:id/jobs/:jobId', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const projectId = Number(c.req.param('id'));
  const jobId = Number(c.req.param('jobId'));

  if (user.role !== 'director' && user.role !== 'admin') {
    return c.json({ error: 'Permission denied. Only Director or Admin can remove tasks from a Mega Project.' }, 403);
  }

  try {
    const job = await db
      .prepare('SELECT id, ticket_no, unit_id FROM job_requests WHERE id = ? AND project_id = ?')
      .bind(jobId, projectId)
      .first<{ id: number; ticket_no: string; unit_id: number | null }>();

    if (!job) {
      return c.json({ error: 'Linked task not found in this Mega Project.' }, 404);
    }

    const isDirectDeliverable = String(job.ticket_no || '').startsWith('PR-');
    if (isDirectDeliverable) {
      await deleteDeliverableTicket(db, c.env.R2, job.id);
    } else {
      await db.prepare('UPDATE job_requests SET project_id = NULL WHERE id = ?').bind(job.id).run();
    }

    return c.json({
      success: true,
      action: isDirectDeliverable ? 'deleted' : 'unlinked',
      message: isDirectDeliverable
        ? `Deliverable ticket #${job.ticket_no} deleted from Mega Project.`
        : `Task #${job.ticket_no} unlinked from Mega Project (task record preserved).`,
    });
  } catch (err: any) {
    console.error('Error removing job from Mega Project:', err);
    return c.json({ error: err.message || 'Failed to remove task from Mega Project.' }, 500);
  }
});

// DELETE /api/projects/:id - Delete project
projectsRouter.delete('/:id', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const id = Number(c.req.param('id'));

  if (user.role !== 'director' && user.role !== 'admin') {
    return c.json({ error: 'Permission denied. Only Director or Admin can delete Mega Projects.' }, 403);
  }

  try {
    // Unlink any jobs before deleting project
    await db.prepare('UPDATE job_requests SET project_id = NULL WHERE project_id = ?').bind(id).run();
    await db.prepare('DELETE FROM projects WHERE id = ?').bind(id).run();

    return c.json({
      success: true,
      message: 'Project deleted successfully.',
    });
  } catch (err: any) {
    console.error('Error deleting project:', err);
    return c.json({ error: err.message || 'Failed to delete project.' }, 500);
  }
});

export default projectsRouter;
