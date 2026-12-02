import { Hono } from 'hono';
import { D1Database } from '@cloudflare/workers-types';
import { AuthUser } from '../auth';

type Env = {
  Bindings: {
    DB: D1Database;
  };
  Variables: {
    user: AuthUser;
  };
};

const directorRouter = new Hono<Env>();

// GET /api/director/stats — Executive Dashboard aggregated KPIs & breakdowns with Year & Month filtering
directorRouter.get('/stats', async (c) => {
  try {
    const db = c.env.DB;
    const year = c.req.query('year') || '2026';
    const month = c.req.query('month') || 'all';

    let dateFilter = '';
    const dateParams: any[] = [];

    if (year !== 'all') {
      dateFilter += ` AND (created_at LIKE ? OR start_date LIKE ? OR substr(created_at, 1, 4) = ? OR substr(start_date, 1, 4) = ?)`;
      dateParams.push(`${year}-%`, `${year}-%`, year, year);
    }

    if (month !== 'all') {
      const formattedMonth = month.padStart(2, '0');
      dateFilter += ` AND (created_at LIKE ? OR start_date LIKE ? OR substr(created_at, 6, 2) = ? OR substr(start_date, 6, 2) = ?)`;
      dateParams.push(`%-${formattedMonth}-%`, `%-${formattedMonth}-%`, formattedMonth, formattedMonth);
    }

    // Helper query runner
    const countQuery = async (whereClause: string, extraBinds: any[] = []) => {
      const sql = `SELECT COUNT(*) as count FROM job_requests WHERE 1=1 ${whereClause} ${dateFilter}`;
      const binds = [...extraBinds, ...dateParams];
      const res = binds.length > 0
        ? await db.prepare(sql).bind(...binds).first<{ count: number }>()
        : await db.prepare(sql).first<{ count: number }>();
      return res?.count || 0;
    };

    // 1. Overall KPIs
    const total = await countQuery('');
    const completed = await countQuery(`AND status = 'completed'`);
    const processing = await countQuery(`AND status = 'staff_processing'`);
    const pending = await countQuery(`AND status IN ('manager_approval', 'pending')`);
    const onHoldProjects = await countQuery(`AND status = 'on_hold'`);
    const cancelledProjects = await countQuery(`AND status IN ('cancelled', 'rejected')`);
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    // 2. Canonical Operational Units list & breakdown (strictly from units table)
    const { results: canonicalUnits } = await db.prepare(`
      SELECT u.id, u.name, u.department_id, d.name as department_name 
      FROM units u
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.name NOT IN ('Administrator', 'Admin', 'IT Support', 'Executive Management')
      ORDER BY u.name ASC
    `).all<{ id: number; name: string; department_id: number | null; department_name: string | null }>();

    const unitList = canonicalUnits || [];

    const unitBreakdown = await Promise.all(
      unitList.map(async (u) => {
        // Build unit matching condition for single-unit and multi-unit projects
        // Use INSTR() instead of LIKE '%...%' to avoid SQLite/D1 50-byte LIKE pattern length limit
        // (e.g. long unit names like "Content, PR & Media Management")
        const isGraphicWeb = u.id === 5 || u.name.toLowerCase().includes('graphic');
        const needleUnit = u.name.toLowerCase();
        const needleTargetId = `"target_unit_id":${u.id}`;
        const needleTargetIdStr = `"target_unit_id":"${u.id}"`;
        const needleTargetName = `"target_unit_name":"${u.name}"`.toLowerCase();
        const needleUnitAssignmentKey = `"${u.name}":{`.toLowerCase();

        const unitFilterSql = ` AND (
          unit_id = ? 
          OR LOWER(COALESCE(unit, '')) = ? 
          OR INSTR(LOWER(COALESCE(unit, '')), ?) > 0
          OR INSTR(COALESCE(additional_data, ''), ?) > 0
          OR INSTR(COALESCE(additional_data, ''), ?) > 0
          OR INSTR(LOWER(COALESCE(additional_data, '')), ?) > 0
          OR INSTR(LOWER(COALESCE(additional_data, '')), ?) > 0
          ${isGraphicWeb ? "OR LOWER(COALESCE(unit, '')) = 'graphic' OR INSTR(LOWER(COALESCE(unit, '')), 'graphic') > 0" : ''}
        )`;
        const unitBinds = [u.id, needleUnit, needleUnit, needleTargetId, needleTargetIdStr, needleTargetName, needleUnitAssignmentKey];

        const statsSql = `
          SELECT 
            COUNT(DISTINCT id) as total_projects,
            COUNT(DISTINCT CASE WHEN status = 'completed' THEN id END) as completed_projects,
            COUNT(DISTINCT CASE WHEN status = 'staff_processing' THEN id END) as active_projects,
            COUNT(DISTINCT CASE WHEN status IN ('manager_approval', 'pending') THEN id END) as pending_projects,
            COUNT(DISTINCT CASE WHEN status = 'on_hold' THEN id END) as on_hold_projects,
            COUNT(DISTINCT CASE WHEN status IN ('cancelled', 'rejected') THEN id END) as cancelled_projects
          FROM job_requests
          WHERE 1=1 ${unitFilterSql} ${dateFilter}
        `;
        const allBinds = [...unitBinds, ...dateParams];
        const row = await db.prepare(statsSql).bind(...allBinds).first<{
          total_projects: number;
          completed_projects: number;
          active_projects: number;
          pending_projects: number;
          on_hold_projects: number;
          cancelled_projects: number;
        }>();

        const tot = row?.total_projects || 0;
        const dn = row?.completed_projects || 0;
        const active = row?.active_projects || 0;
        const pend = row?.pending_projects || 0;
        const onHold = row?.on_hold_projects || 0;
        const canc = row?.cancelled_projects || 0;
        const holdOrRejected = onHold + canc;

        const uStaff = await db.prepare(`
          SELECT COUNT(DISTINCT id) as count FROM users 
          WHERE (unit_id = ? OR unit = ? ${isGraphicWeb ? "OR unit = 'Graphic' OR unit LIKE '%Graphic%'" : ''}) 
            AND role = 'staff'
        `).bind(u.id, u.name).first<{ count: number }>();

        return {
          unit_id: u.id,
          unit_name: u.name,
          department_id: u.department_id,
          department_name: u.department_name,
          total_projects: tot,
          completed_projects: dn,
          active_projects: active,
          pending_projects: pend,
          on_hold_projects: onHold,
          cancelled_projects: canc,
          hold_rejected_projects: holdOrRejected,
          staff_count: uStaff?.count || 0,
          completion_rate: tot > 0 ? Math.round((dn / tot) * 100) : 0,
        };
      })
    );

    // 3. Status Distribution for Donut Chart
    const statusDistribution = [
      { label: 'Completed', value: completed, color: '#10b981' },
      { label: 'Staff Processing', value: processing, color: '#3b82f6' },
      { label: 'Pending Approval', value: pending, color: '#f59e0b' },
      { label: 'On Hold / Cancelled', value: onHoldProjects + cancelledProjects, color: '#ef4444' },
    ];

  // 4. Executive SLA Health
  const today = new Date().toISOString().split('T')[0];
  const overdueCount = await countQuery(
    `AND status NOT IN ('completed', 'cancelled', 'rejected') AND deadline IS NOT NULL AND deadline != '' AND deadline < ?`,
    [today]
  );

  const onTimeCount = Math.max(0, completed);
  const slaComplianceRate = total > 0 ? Math.max(0, Math.round(((total - overdueCount) / total) * 100)) : 100;

  const slaHealth = {
    sla_compliance_rate: slaComplianceRate,
    on_time_count: onTimeCount,
    overdue_count: overdueCount,
    active_count: processing,
  };

  // 5. Top Client / Department Resource Utilization
  const clientSql = `
    SELECT client_name, client_email, COUNT(*) as project_count,
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count
    FROM job_requests
    WHERE client_name IS NOT NULL AND client_name != '' ${dateFilter}
    GROUP BY client_name, client_email
    ORDER BY project_count DESC
    LIMIT 5
  `;
  const { results: topClients } = dateParams.length > 0
    ? await db.prepare(clientSql).bind(...dateParams).all<{ client_name: string; client_email: string; project_count: number; completed_count: number }>()
    : await db.prepare(clientSql).all<{ client_name: string; client_email: string; project_count: number; completed_count: number }>();

  const clientDemand = (topClients || []).map((c) => ({
    client_name: c.client_name,
    client_email: c.client_email,
    project_count: c.project_count,
    completed_count: c.completed_count,
    percentage_share: total > 0 ? Math.round((c.project_count / total) * 100) : 0,
  }));

    // 6. Structured Applicant Organization & Department Utilization Analytics
    const orgSql = `
      SELECT id, status, unit, additional_data
      FROM job_requests
      WHERE 1=1 ${dateFilter}
    `;
    const { results: orgRows } = dateParams.length > 0
      ? await db.prepare(orgSql).bind(...dateParams).all<{ id: number; status: string; unit: string | null; additional_data: string | null }>()
      : await db.prepare(orgSql).all<{ id: number; status: string; unit: string | null; additional_data: string | null }>();

    const extractCdiUnits = (rawUnit: string | null, addData: any): string[] => {
      const unitsFound = new Set<string>();
      if (addData?.unit_assignments && typeof addData.unit_assignments === 'object' && Object.keys(addData.unit_assignments).length > 0) {
        Object.keys(addData.unit_assignments).forEach((k) => {
          const clean = String(k || '').trim();
          if (clean) unitsFound.add(clean);
        });
      } else if (Array.isArray(addData?.selected_services) && addData.selected_services.length > 0) {
        addData.selected_services.forEach((s: any) => {
          const clean = String(s?.target_unit_name || s?.name || '').trim();
          if (clean) unitsFound.add(clean);
        });
      } else if (rawUnit) {
        rawUnit.split(',').forEach((uPart) => {
          const clean = uPart.trim();
          if (clean) unitsFound.add(clean);
        });
      }
      return Array.from(unitsFound);
    };

    type OrgBucket = {
      company: string;
      sector: string | null;
      division: string | null;
      department: string | null;
      total_projects: number;
      completed_projects: number;
      active_projects: number;
      pending_projects: number;
      departments: Set<string>;
      unitCounts: Record<string, number>;
    };

    const companyMap = new Map<string, OrgBucket>();
    const divisionMap = new Map<string, OrgBucket>();
    const departmentMap = new Map<string, OrgBucket>();
    let totalTaggedRequests = 0;
    let untaggedRequests = 0;

    (orgRows || []).forEach((row) => {
      let addData: any = {};
      try {
        if (row.additional_data) {
          addData = typeof row.additional_data === 'string' ? JSON.parse(row.additional_data) : row.additional_data;
        }
      } catch {}

      const company = String(addData?.client_company || addData?.applicant_organization?.company || '').trim();
      const rawSector = String(addData?.client_sector || addData?.applicant_organization?.sector || '').trim();
      const sector = rawSector && rawSector.toLowerCase() !== 'n/a' ? rawSector : null;
      const division = String(addData?.client_division || addData?.applicant_organization?.division || '').trim() || null;
      const department = String(addData?.client_department || addData?.applicant_organization?.department || '').trim() || null;

      if (!company && !department) {
        untaggedRequests += 1;
        return;
      }

      totalTaggedRequests += 1;
      const resolvedCompany = company || 'Unspecified Organization';
      const resolvedDivision = division || 'General Division';
      const resolvedDepartment = department || resolvedDivision;
      const cdiUnits = extractCdiUnits(row.unit, addData);

      const isCompleted = row.status === 'completed';
      const isActive = row.status === 'staff_processing';
      const isPending = row.status === 'manager_approval' || row.status === 'pending';

      const applyToBucket = (
        map: Map<string, OrgBucket>,
        key: string,
        init: { company: string; sector: string | null; division: string | null; department: string | null }
      ) => {
        let bucket = map.get(key);
        if (!bucket) {
          bucket = {
            ...init,
            total_projects: 0,
            completed_projects: 0,
            active_projects: 0,
            pending_projects: 0,
            departments: new Set<string>(),
            unitCounts: {},
          };
          map.set(key, bucket);
        }
        bucket.total_projects += 1;
        if (isCompleted) bucket.completed_projects += 1;
        else if (isActive) bucket.active_projects += 1;
        else if (isPending) bucket.pending_projects += 1;

        if (resolvedDepartment) bucket.departments.add(resolvedDepartment.toLowerCase());
        cdiUnits.forEach((uName) => {
          bucket!.unitCounts[uName] = (bucket!.unitCounts[uName] || 0) + 1;
        });
      };

      applyToBucket(companyMap, resolvedCompany.toLowerCase(), {
        company: resolvedCompany,
        sector: null,
        division: null,
        department: null,
      });

      applyToBucket(divisionMap, `${resolvedCompany.toLowerCase()}||${resolvedDivision.toLowerCase()}`, {
        company: resolvedCompany,
        sector,
        division: resolvedDivision,
        department: null,
      });

      applyToBucket(departmentMap, `${resolvedCompany.toLowerCase()}||${resolvedDivision.toLowerCase()}||${resolvedDepartment.toLowerCase()}`, {
        company: resolvedCompany,
        sector,
        division: division,
        department: resolvedDepartment,
      });
    });

    const formatBucket = (b: OrgBucket) => ({
      company: b.company,
      sector: b.sector,
      division: b.division,
      department: b.department,
      total_projects: b.total_projects,
      completed_projects: b.completed_projects,
      active_projects: b.active_projects,
      pending_projects: b.pending_projects,
      departments_count: b.departments.size,
      completion_rate: b.total_projects > 0 ? Math.round((b.completed_projects / b.total_projects) * 100) : 0,
      percentage_share: totalTaggedRequests > 0 ? Math.round((b.total_projects / totalTaggedRequests) * 100) : 0,
      cdi_units_used: Object.entries(b.unitCounts)
        .map(([unit, count]) => ({ unit, count }))
        .sort((a, b2) => b2.count - a.count),
    });

    const orgByCompany = Array.from(companyMap.values())
      .map(formatBucket)
      .sort((a, b) => b.total_projects - a.total_projects);

    const orgByDivision = Array.from(divisionMap.values())
      .map(formatBucket)
      .sort((a, b) => b.total_projects - a.total_projects);

    const orgByDepartment = Array.from(departmentMap.values())
      .map(formatBucket)
      .sort((a, b) => b.total_projects - a.total_projects);

    const organizationAnalytics = {
      summary: {
        total_tagged_requests: totalTaggedRequests,
        untagged_requests: untaggedRequests,
        unique_companies: orgByCompany.length,
        unique_divisions: orgByDivision.length,
        unique_departments: orgByDepartment.length,
      },
      by_company: orgByCompany,
      by_division: orgByDivision,
      by_department: orgByDepartment,
    };

    return c.json({
      selected_year: year,
      selected_month: month,
      kpis: {
        total_projects: total,
        completed_projects: completed,
        active_projects: processing,
        pending_approval: pending,
        on_hold_projects: onHoldProjects,
        cancelled_projects: cancelledProjects,
        on_hold_cancelled: onHoldProjects + cancelledProjects,
        completion_rate: completionRate,
      },
      unit_breakdown: unitBreakdown,
      status_distribution: statusDistribution,
      sla_health: slaHealth,
      client_demand: clientDemand,
      organization_analytics: organizationAnalytics,
    });
  } catch (err: any) {
    console.error('Error computing director stats:', err);
    return c.json({ error: err?.message || 'Failed to compute director statistics' }, 500);
  }
});

// GET /api/director/projects — Drill-deep detailed project listing with Year & Month filtering
directorRouter.get('/projects', async (c) => {
  const db = c.env.DB;
  const unit = c.req.query('unit');
  const status = c.req.query('status');
  const search = c.req.query('search');
  const year = c.req.query('year');
  const month = c.req.query('month');
  const client = c.req.query('client');
  const scope = c.req.query('scope'); // 'all', 'single', 'multi'
  const orgCompany = c.req.query('org_company');
  const orgDivision = c.req.query('org_division');
  const orgDepartment = c.req.query('org_department');

  let query = `
    SELECT j.id, j.ticket_no, j.title, j.client_name, j.client_email, j.status, j.current_step_name,
           j.unit_id, COALESCE(un.name, j.unit) as unit_name, j.unit as raw_unit, j.additional_data, j.start_date, j.deadline, j.assigned_staff_ids, j.created_at
    FROM job_requests j
    LEFT JOIN units un ON (j.unit_id = un.id OR j.unit = un.name)
    WHERE 1=1
  `;
  const params: any[] = [];

  if (unit && unit !== 'all') {
    const unitRow = await db.prepare(`
      SELECT id, name FROM units 
      WHERE id = ? OR LOWER(TRIM(name)) = LOWER(TRIM(?))
      LIMIT 1
    `).bind(Number(unit) || 0, unit).first<{ id: number; name: string }>();

    if (unitRow) {
      const isGraphicWeb = unitRow.id === 5 || unitRow.name.toLowerCase().includes('graphic');
      const needleUnit = unitRow.name.toLowerCase();
      const needleTargetId = `"target_unit_id":${unitRow.id}`;
      const needleTargetIdStr = `"target_unit_id":"${unitRow.id}"`;
      const needleTargetName = `"target_unit_name":"${unitRow.name}"`.toLowerCase();
      const needleUnitAssignmentKey = `"${unitRow.name}":{`.toLowerCase();

      query += ` AND (
        j.unit_id = ? 
        OR LOWER(COALESCE(j.unit, '')) = ? 
        OR INSTR(LOWER(COALESCE(j.unit, '')), ?) > 0
        OR INSTR(COALESCE(j.additional_data, ''), ?) > 0
        OR INSTR(COALESCE(j.additional_data, ''), ?) > 0
        OR INSTR(LOWER(COALESCE(j.additional_data, '')), ?) > 0
        OR INSTR(LOWER(COALESCE(j.additional_data, '')), ?) > 0
        ${isGraphicWeb ? "OR LOWER(COALESCE(j.unit, '')) = 'graphic' OR INSTR(LOWER(COALESCE(j.unit, '')), 'graphic') > 0" : ''}
      )`;
      params.push(unitRow.id, needleUnit, needleUnit, needleTargetId, needleTargetIdStr, needleTargetName, needleUnitAssignmentKey);
    } else {
      const needleUnit = unit.toLowerCase();
      query += ` AND (LOWER(COALESCE(j.unit, '')) = ? OR LOWER(COALESCE(un.name, '')) = ? OR INSTR(LOWER(COALESCE(j.unit, '')), ?) > 0)`;
      params.push(needleUnit, needleUnit, needleUnit);
    }
  }

  if (scope === 'single') {
    query += ` AND (j.ticket_no NOT LIKE 'MU%' AND (j.unit NOT LIKE '%,%' OR j.unit IS NULL))`;
  } else if (scope === 'multi') {
    query += ` AND (j.ticket_no LIKE 'MU%' OR j.unit LIKE '%,%' OR j.additional_data LIKE '%"selected_services":%' OR j.additional_data LIKE '%"unit_assignments":%')`;
  }

  if (client && client !== 'all') {
    query += ` AND (LOWER(TRIM(j.client_name)) = LOWER(TRIM(?)) OR LOWER(TRIM(j.client_email)) = LOWER(TRIM(?)))`;
    params.push(client, client);
  }

  if (status && status !== 'all') {
    if (status === 'active') {
      query += ` AND j.status = 'staff_processing'`;
    } else if (status === 'pending') {
      query += ` AND j.status IN ('manager_approval', 'pending')`;
    } else if (status === 'on_hold') {
      query += ` AND j.status = 'on_hold'`;
    } else if (status === 'cancelled') {
      query += ` AND j.status IN ('cancelled', 'rejected')`;
    } else {
      query += ` AND j.status = ?`;
      params.push(status);
    }
  }

  if (year && year !== 'all') {
    query += ` AND (j.created_at LIKE ? OR j.start_date LIKE ? OR substr(j.created_at, 1, 4) = ? OR substr(j.start_date, 1, 4) = ?)`;
    params.push(`${year}-%`, `${year}-%`, year, year);
  }

  if (month && month !== 'all') {
    const formattedMonth = month.padStart(2, '0');
    query += ` AND (j.created_at LIKE ? OR j.start_date LIKE ? OR substr(j.created_at, 6, 2) = ? OR substr(j.start_date, 6, 2) = ?)`;
    params.push(`%-${formattedMonth}-%`, `%-${formattedMonth}-%`, formattedMonth, formattedMonth);
  }

  if (search && search.trim()) {
    query += ` AND (
      INSTR(LOWER(COALESCE(j.ticket_no, '')), ?) > 0
      OR INSTR(LOWER(COALESCE(j.title, '')), ?) > 0
      OR INSTR(LOWER(COALESCE(j.client_name, '')), ?) > 0
    )`;
    const searchNeedle = search.trim().toLowerCase();
    params.push(searchNeedle, searchNeedle, searchNeedle);
  }

  query += ` ORDER BY j.created_at DESC`;

  const stmt = db.prepare(query);
  const { results: projects } = params.length > 0 ? await stmt.bind(...params).all() : await stmt.all();

  // Attach staff details to each project
  const enriched = await Promise.all(
    (projects || []).map(async (p: any) => {
      let staffNames: string[] = [];
      if (p.assigned_staff_ids) {
        const ids = p.assigned_staff_ids.split(',').map((id: string) => Number(id.trim())).filter(Boolean);
        if (ids.length > 0) {
          const placeholders = ids.map(() => '?').join(',');
          const { results: staffRows } = await db.prepare(`SELECT name FROM users WHERE id IN (${placeholders})`).bind(...ids).all<{ name: string }>();
          staffNames = (staffRows || []).map(r => r.name);
        }
      }

      let parsedAdditionalData: any = {};
      try {
        if (p.additional_data) parsedAdditionalData = typeof p.additional_data === 'string' ? JSON.parse(p.additional_data) : p.additional_data;
      } catch (e) {}

      const isMultiUnit = p.ticket_no?.startsWith('MU') || (p.raw_unit && p.raw_unit.includes(',')) || Boolean(parsedAdditionalData?.unit_assignments && Object.keys(parsedAdditionalData.unit_assignments).length > 1);

      return {
        ...p,
        additional_data: parsedAdditionalData,
        is_multi_unit: isMultiUnit,
        assigned_staff_names: staffNames,
      };
    })
  );

  // Filter by Applicant Organization hierarchy (Company / Division / Department) if requested
  const finalProjects = (orgCompany || orgDivision || orgDepartment)
    ? enriched.filter((p: any) => {
        const ad = p.additional_data || {};
        const pComp = String(ad.client_company || ad.applicant_organization?.company || '').trim().toLowerCase();
        const pDiv = String(ad.client_division || ad.applicant_organization?.division || '').trim().toLowerCase();
        const pDept = String(ad.client_department || ad.applicant_organization?.department || '').trim().toLowerCase();

        if (orgCompany && orgCompany !== 'all') {
          const targetComp = orgCompany.trim().toLowerCase();
          if (targetComp === 'unspecified organization') {
            if (pComp) return false;
          } else if (pComp !== targetComp) {
            return false;
          }
        }
        if (orgDivision && orgDivision !== 'all') {
          const targetDiv = orgDivision.trim().toLowerCase();
          if (targetDiv === 'general division') {
            if (pDiv) return false;
          } else if (pDiv !== targetDiv) {
            return false;
          }
        }
        if (orgDepartment && orgDepartment !== 'all') {
          const targetDept = orgDepartment.trim().toLowerCase();
          const effectiveDept = pDept || pDiv || 'general division';
          if (effectiveDept !== targetDept) return false;
        }
        return true;
      })
    : enriched;

  let clientProfile = null;
  if (client && client !== 'all') {
    const userRow = await db.prepare(`
      SELECT name, email, unit, phone, role FROM users 
      WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) OR LOWER(TRIM(email)) = LOWER(TRIM(?))
      LIMIT 1
    `).bind(client, client).first<{ name: string; email: string; unit: string; phone?: string; role: string }>();

    const firstReq = await db.prepare(`
      SELECT client_name, client_email, unit FROM job_requests 
      WHERE LOWER(TRIM(client_name)) = LOWER(TRIM(?)) OR LOWER(TRIM(client_email)) = LOWER(TRIM(?))
      LIMIT 1
    `).bind(client, client).first<{ client_name: string; client_email: string; unit: string }>();

    clientProfile = {
      name: userRow?.name || firstReq?.client_name || client,
      email: userRow?.email || firstReq?.client_email || 'Not specified',
      company: userRow?.unit || firstReq?.unit || 'Corporate Client',
      phone: userRow?.phone || 'Not specified',
      role: userRow?.role || 'Client User',
    };
  }

  return c.json({ projects: finalProjects, client_profile: clientProfile });
});

export default directorRouter;
