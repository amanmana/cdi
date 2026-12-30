import { Hono } from 'hono';
import { D1Database, R2Bucket } from '@cloudflare/workers-types';
import { AuthUser, createToken, createImpersonationToken, verifyPassword, verifyToken, hashPassword } from '../auth';
import { sendGmail } from '../utils/mailer';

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

const auth = new Hono<Env>();

auth.post('/login', async (c) => {
  const { email, password, turnstileToken } = await c.req.json();
  if (!email || !password) {
    return c.json({ error: 'Please enter both email and password.' }, 400);
  }

  // Verify Turnstile Security
  const turnstileSecret = (c.env as any).TURNSTILE_SECRET_KEY;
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
      console.error('Turnstile verification failed on login:', verifyData);
      return c.json({ error: 'Security verification (Turnstile) failed. Please try again.' }, 403);
    }
  }

  const user = await c.env.DB
    .prepare(`
      SELECT u.id, u.name, u.email, u.password_hash, u.role, u.unit_id, u.phone, u.avatar_url,
             u.company, u.sector, u.division, u.department,
             COALESCE(u.department_id, un.department_id, d.id) as department_id,
             u.is_unit_head,
             COALESCE(un.name, u.unit) as unit,
             d.id as managed_department_id,
             COALESCE(dept.name, d.name, un.name) as department_name
      FROM users u 
      LEFT JOIN units un ON (u.unit_id = un.id OR u.unit = un.name) 
      LEFT JOIN departments d ON d.manager_id = u.id
      LEFT JOIN departments dept ON (u.department_id = dept.id OR un.department_id = dept.id)
      WHERE u.email = ?
    `)
    .bind(email)
    .first<any>();

  if (!user) {
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  if ((user.role as string) === 'archived') {
    return c.json({ error: 'Your account has been deactivated. Please contact the System Administrator.' }, 403);
  }

  const isValid = await verifyPassword(password, user.password_hash);
  if (!isValid) {
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  const today = new Date().toISOString().split('T')[0];
  const delegation = await c.env.DB
    .prepare(
      `SELECT d.*, m.department_id as manager_department_id, COALESCE(un.name, m.unit) as manager_unit, m.role as manager_role
       FROM delegations d
       JOIN users m ON d.manager_id = m.id
       LEFT JOIN units un ON (m.unit_id = un.id OR m.unit = un.name)
       WHERE d.delegate_id = ? AND d.status = 'active' AND d.start_date <= ? AND d.end_date >= ?
       LIMIT 1`
    )
    .bind(user.id, today, today)
    .first<any>();

  // Fetch all units where user is designated as Unit Head OR Department Manager / Acting Manager
  let isDesignatedHead = Boolean(user.is_unit_head);
  let managedUnits: string[] = [];
  let managedUnitIds: number[] = [];
  try {
    const headUnits = await c.env.DB
      .prepare('SELECT id, name FROM units WHERE head_id = ?')
      .bind(user.id)
      .all<any>();
    if (headUnits && headUnits.results && headUnits.results.length > 0) {
      isDesignatedHead = true;
      managedUnits = headUnits.results.map((u: any) => u.name);
      managedUnitIds = headUnits.results.map((u: any) => u.id);
    }

    // Include all units under manager's department
    const deptId = user.managed_department_id || user.department_id || (delegation ? delegation.manager_department_id : null);
    if ((user.role === 'manager' || delegation) && deptId) {
      const deptUnits = await c.env.DB
        .prepare('SELECT id, name FROM units WHERE department_id = ?')
        .bind(deptId)
        .all<any>();
      if (deptUnits && deptUnits.results) {
        for (const du of deptUnits.results) {
          if (!managedUnits.includes(du.name)) managedUnits.push(du.name);
          if (!managedUnitIds.includes(du.id)) managedUnitIds.push(du.id);
        }
      }
    }

    if (user.is_unit_head && user.unit && !managedUnits.includes(user.unit)) {
      managedUnits.push(user.unit);
    }
    if (user.is_unit_head && user.unit_id && !managedUnitIds.includes(user.unit_id)) {
      managedUnitIds.push(user.unit_id);
    }
  } catch (err) {
    console.error('Error fetching managed units:', err);
  }

  const isUnitHead = user.role !== 'manager' && isDesignatedHead;

  const fullUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    unit: user.unit,
    company: user.company || null,
    sector: user.sector || null,
    division: user.division || null,
    department: user.department || null,
    unit_id: user.unit_id,
    avatar_url: user.avatar_url || null,
    phone: user.phone || null,
    department_id: user.department_id || (delegation ? delegation.manager_department_id : null),
    department_name: user.department_name,
    managed_department_id: user.managed_department_id,
    is_unit_head: isUnitHead,
    managed_units: managedUnits,
    managed_unit_ids: managedUnitIds,
    is_acting_manager: !!delegation,
    acting_manager_unit: delegation ? delegation.manager_unit : null,
    acting_manager_department_id: delegation ? delegation.manager_department_id : null,
  };

  const authUser: AuthUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    unit: user.unit,
    phone: user.phone || null,
    avatar_url: user.avatar_url || null,
  };

  const token = await createToken(authUser);

  return c.json({
    success: true,
    user: fullUser,
    token,
  });
});

auth.post('/register', async (c) => {
  const { name, email, password, role, unit, company, sector, division, department, organization, phone, turnstileToken, unit_id } = await c.req.json();
  if (!name || !email || !password) {
    return c.json({ error: 'Please fill in name, email, and password.' }, 400);
  }

  // Verify Turnstile
  const turnstileSecret = (c.env as any).TURNSTILE_SECRET_KEY;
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
      console.error('Turnstile verification failed on register:', verifyData);
      return c.json({ error: 'Security verification (Turnstile) failed. Please try again.' }, 403);
    }
  }

  const existing = await c.env.DB
    .prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first();

  if (existing) {
    return c.json({ error: 'This email is already registered in the system.' }, 400);
  }

  const pwdHash = await hashPassword(password);
  const userRole = role || 'client';
  const resolvedCompany = company || organization?.company || unit || null;
  const resolvedSector = sector || organization?.sector || null;
  const resolvedDivision = division || organization?.division || null;
  const resolvedDept = department || organization?.department || null;
  const companyVal = resolvedCompany || null;

  const res = await c.env.DB
    .prepare('INSERT INTO users (name, email, password_hash, role, unit_id, unit, phone, company, sector, division, department, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime("now"))')
    .bind(name, email, pwdHash, userRole, unit_id || null, companyVal, phone || null, resolvedCompany, resolvedSector, resolvedDivision, resolvedDept)
    .run();

  const newUser: AuthUser & { company?: string | null; sector?: string | null; division?: string | null; department?: string | null } = {
    id: res.meta.last_row_id as number,
    name,
    email,
    role: userRole,
    unit: companyVal,
    phone: phone || null,
    company: resolvedCompany,
    sector: resolvedSector,
    division: resolvedDivision,
    department: resolvedDept,
  };

  const token = await createToken(newUser);

  return c.json({
    success: true,
    user: newUser,
    token,
  });
});

auth.get('/me', async (c) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;

  if (!token) {
    return c.json({ user: null });
  }

  const payload = await verifyToken(token);
  if (!payload) {
    return c.json({ user: null });
  }

  const user = await c.env.DB
    .prepare(`
      SELECT u.id, u.name, u.email, u.role, u.unit_id, u.avatar_url,
             u.company, u.sector, u.division, u.department,
             COALESCE(u.department_id, un.department_id, d.id) as department_id,
             u.is_unit_head, u.phone,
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

  if (!user) {
    return c.json({ user: null });
  }

  const today = new Date().toISOString().split('T')[0];
  const delegation = await c.env.DB
    .prepare(
      `SELECT d.*, m.department_id as manager_department_id, COALESCE(un.name, m.unit) as manager_unit, m.role as manager_role
       FROM delegations d
       JOIN users m ON d.manager_id = m.id
       LEFT JOIN units un ON (m.unit_id = un.id OR m.unit = un.name)
       WHERE d.delegate_id = ? AND d.status = 'active' AND d.start_date <= ? AND d.end_date >= ?
       LIMIT 1`
    )
    .bind(user.id, today, today)
    .first<any>();

  // Fetch all units where user is designated as Unit Head OR Department Manager / Acting Manager
  let isDesignatedHead = Boolean(user.is_unit_head);
  let managedUnits: string[] = [];
  let managedUnitIds: number[] = [];
  try {
    const headUnits = await c.env.DB
      .prepare('SELECT id, name FROM units WHERE head_id = ?')
      .bind(user.id)
      .all<any>();
    if (headUnits && headUnits.results && headUnits.results.length > 0) {
      isDesignatedHead = true;
      managedUnits = headUnits.results.map((u: any) => u.name);
      managedUnitIds = headUnits.results.map((u: any) => u.id);
    }

    // Include all units under manager's department
    const deptId = user.managed_department_id || user.department_id || (delegation ? delegation.manager_department_id : null);
    if ((user.role === 'manager' || delegation) && deptId) {
      const deptUnits = await c.env.DB
        .prepare('SELECT id, name FROM units WHERE department_id = ?')
        .bind(deptId)
        .all<any>();
      if (deptUnits && deptUnits.results) {
        for (const du of deptUnits.results) {
          if (!managedUnits.includes(du.name)) managedUnits.push(du.name);
          if (!managedUnitIds.includes(du.id)) managedUnitIds.push(du.id);
        }
      }
    }

    if (user.is_unit_head && user.unit && !managedUnits.includes(user.unit)) {
      managedUnits.push(user.unit);
    }
    if (user.is_unit_head && user.unit_id && !managedUnitIds.includes(user.unit_id)) {
      managedUnitIds.push(user.unit_id);
    }
  } catch (err) {
    console.error('Error fetching managed units in /me:', err);
  }

  const isUnitHead = user.role !== 'manager' && isDesignatedHead;

  return c.json({
    user: {
      ...user,
      is_unit_head: isUnitHead,
      managed_units: managedUnits,
      managed_unit_ids: managedUnitIds,
      is_acting_manager: !!delegation,
      acting_manager_unit: delegation ? delegation.manager_unit : null,
      acting_manager_department_id: delegation ? delegation.manager_department_id : null,
      impersonated_by: payload.impersonated_by || null,
    },
  });
});

auth.post('/update-profile', async (c) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;

  if (!token) {
    return c.json({ error: 'Unauthorized or invalid token.' }, 401);
  }

  const payload = await verifyToken(token);
  if (!payload) {
    return c.json({ error: 'Unauthorized or invalid token.' }, 401);
  }

  const { email, name, phone, company, sector, division, department } = await c.req.json();
  if (!email || !email.trim()) {
    return c.json({ error: 'Email address cannot be empty.' }, 400);
  }

  const cleanEmail = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(cleanEmail)) {
    return c.json({ error: 'Please enter a valid email address.' }, 400);
  }

  // Check if email is already taken by another account
  const existing = await c.env.DB
    .prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?')
    .bind(cleanEmail, payload.id)
    .first();

  if (existing) {
    return c.json({ error: 'This email address is already in use by another account.' }, 400);
  }

  // Get current user details
  const currentUser = await c.env.DB
    .prepare('SELECT id, name, email, role, phone, company, sector, division, department FROM users WHERE id = ?')
    .bind(payload.id)
    .first<any>();

  if (!currentUser) {
    return c.json({ error: 'User not found.' }, 404);
  }

  const newName = name && name.trim() ? name.trim() : currentUser.name;
  const newPhone = phone !== undefined ? (phone && phone.trim() ? phone.trim() : null) : currentUser.phone;
  const newCompany = company !== undefined ? (company && String(company).trim() ? String(company).trim() : null) : currentUser.company;
  const newSector = sector !== undefined ? (sector && String(sector).trim() ? String(sector).trim() : null) : currentUser.sector;
  const newDivision = division !== undefined ? (division && String(division).trim() ? String(division).trim() : null) : currentUser.division;
  const newDepartment = department !== undefined ? (department && String(department).trim() ? String(department).trim() : null) : currentUser.department;

  // Update users table
  await c.env.DB
    .prepare('UPDATE users SET email = ?, name = ?, phone = ?, company = ?, sector = ?, division = ?, department = ? WHERE id = ?')
    .bind(cleanEmail, newName, newPhone, newCompany, newSector, newDivision, newDepartment, payload.id)
    .run();

  // If client role, update historical requests
  if (currentUser.role === 'client' && currentUser.email !== cleanEmail) {
    await c.env.DB
      .prepare('UPDATE job_requests SET client_email = ? WHERE client_email = ?')
      .bind(cleanEmail, currentUser.email)
      .run();
  }

  // Fetch updated user with department & unit details
  const freshUser = await c.env.DB
    .prepare(`
      SELECT u.id, u.name, u.email, u.role, u.unit_id, u.department_id, u.is_unit_head, u.phone, u.avatar_url,
             u.company, u.sector, u.division, u.department,
             COALESCE(un.name, u.unit) as unit,
             d.id as managed_department_id,
             COALESCE(dept.name, un.name) as department_name
      FROM users u
      LEFT JOIN units un ON (u.unit_id = un.id OR u.unit = un.name)
      LEFT JOIN departments d ON d.manager_id = u.id
      LEFT JOIN departments dept ON u.department_id = dept.id
      WHERE u.id = ?
    `)
    .bind(payload.id)
    .first<any>();

  const today = new Date().toISOString().split('T')[0];
  const delegation = await c.env.DB
    .prepare(
      `SELECT d.*, m.department_id as manager_department_id, COALESCE(un.name, m.unit) as manager_unit, m.role as manager_role
       FROM delegations d
       JOIN users m ON d.manager_id = m.id
       LEFT JOIN units un ON (m.unit_id = un.id OR m.unit = un.name)
       WHERE d.delegate_id = ? AND d.status = 'active' AND d.start_date <= ? AND d.end_date >= ?
       LIMIT 1`
    )
    .bind(freshUser.id, today, today)
    .first<any>();

  const finalUser = {
    ...freshUser,
    is_acting_manager: !!delegation,
    acting_manager_unit: delegation ? delegation.manager_unit : null,
    acting_manager_department_id: delegation ? delegation.manager_department_id : null,
  };

  const authUser: AuthUser = {
    id: finalUser.id,
    name: finalUser.name,
    email: finalUser.email,
    role: finalUser.role,
    unit: finalUser.unit,
    phone: finalUser.phone || null,
    avatar_url: finalUser.avatar_url || null,
  };

  const newToken = await createToken(authUser);

  return c.json({
    success: true,
    message: 'Profile and email address updated successfully.',
    user: finalUser,
    token: newToken,
  });
});

// Upload User Avatar (Stored in Cloudflare R2, referenced in D1)
auth.post('/avatar', async (c) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;
  if (!token) return c.json({ error: 'Unauthorized or invalid token.' }, 401);

  const payload = await verifyToken(token);
  if (!payload) return c.json({ error: 'Unauthorized or invalid token.' }, 401);

  try {
    const formData = await c.req.formData();
    const file = formData.get('avatar') as File | null;
    if (!file) {
      return c.json({ error: 'No image file was uploaded.' }, 400);
    }

    // Safety limit: 2MB max (compressed avatars are typically 15-30KB)
    if (file.size > 2 * 1024 * 1024) {
      return c.json({ error: 'Image file exceeds maximum limit of 2MB.' }, 400);
    }

    const arrayBuffer = await file.arrayBuffer();
    const mimeType = file.type || 'image/webp';
    const ext = mimeType.includes('png') ? 'png' : mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : 'webp';
    const filename = `avatar_${payload.id}_${Date.now()}.${ext}`;
    const r2Key = `avatars/${filename}`;

    // Upload to Cloudflare R2 bucket
    await c.env.R2.put(r2Key, arrayBuffer, {
      httpMetadata: {
        contentType: mimeType,
      },
    });

    const avatarUrl = `/api/media/avatar/${filename}`;

    // Update avatar_url in D1 database
    await c.env.DB
      .prepare('UPDATE users SET avatar_url = ? WHERE id = ?')
      .bind(avatarUrl, payload.id)
      .run();

    return c.json({
      success: true,
      avatar_url: avatarUrl,
      message: 'Avatar uploaded and updated successfully.',
    });
  } catch (err: any) {
    console.error('Failed to upload avatar to R2:', err);
    return c.json({ error: 'Failed to upload avatar image.', details: err?.message }, 500);
  }
});

// Remove User Avatar
auth.delete('/avatar', async (c) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;
  if (!token) return c.json({ error: 'Unauthorized or invalid token.' }, 401);

  const payload = await verifyToken(token);
  if (!payload) return c.json({ error: 'Unauthorized or invalid token.' }, 401);

  try {
    // Get current avatar_url to delete from R2 if present
    const userRow = await c.env.DB
      .prepare('SELECT avatar_url FROM users WHERE id = ?')
      .bind(payload.id)
      .first<{ avatar_url: string | null }>();

    if (userRow?.avatar_url && userRow.avatar_url.startsWith('/api/media/avatar/')) {
      const filename = userRow.avatar_url.replace('/api/media/avatar/', '');
      await c.env.R2.delete(`avatars/${filename}`).catch(() => {});
    }

    // Set avatar_url to NULL in D1
    await c.env.DB
      .prepare('UPDATE users SET avatar_url = NULL WHERE id = ?')
      .bind(payload.id)
      .run();

    return c.json({
      success: true,
      avatar_url: null,
      message: 'Avatar removed successfully.',
    });
  } catch (err: any) {
    console.error('Failed to remove avatar:', err);
    return c.json({ error: 'Failed to remove avatar.', details: err?.message }, 500);
  }
});

auth.post('/change-password', async (c) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;

  if (!token) {
    return c.json({ error: 'Unauthorized or invalid token.' }, 401);
  }

  const payload = await verifyToken(token);
  if (!payload) {
    return c.json({ error: 'Unauthorized or invalid token.' }, 401);
  }

  const { currentPassword, newPassword } = await c.req.json();
  if (!currentPassword || !newPassword) {
    return c.json({ error: 'Please fill in all password fields.' }, 400);
  }

  // Get current user password_hash
  const user = await c.env.DB
    .prepare('SELECT id, password_hash FROM users WHERE id = ?')
    .bind(payload.id)
    .first<{ id: number; password_hash: string }>();

  if (!user) {
    return c.json({ error: 'User not found.' }, 404);
  }

  // Verify current password
  const isValid = await verifyPassword(currentPassword, user.password_hash);
  if (!isValid) {
    return c.json({ error: 'Current password is incorrect.' }, 400);
  }

  // Hash new password
  const newHash = await hashPassword(newPassword);

  // Update password_hash
  await c.env.DB
    .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .bind(newHash, user.id)
    .run();

  return c.json({ success: true, message: 'Password updated successfully.' });
});

auth.post('/forgot-password', async (c) => {
  const { email, turnstileToken } = await c.req.json();
  if (!email || !email.trim()) {
    return c.json({ error: 'Please enter your email address.' }, 400);
  }

  const cleanEmail = email.trim().toLowerCase();

  // Verify Turnstile
  const turnstileSecret = (c.env as any).TURNSTILE_SECRET_KEY;
  if (turnstileSecret && turnstileToken && turnstileToken !== 'demo_turnstile_pass_token') {
    const formData = new FormData();
    formData.append('secret', turnstileSecret);
    formData.append('response', turnstileToken);
    const ip = c.req.header('CF-Connecting-IP');
    if (ip) formData.append('remoteip', ip);

    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: formData,
    });
    const verifyData: any = await verifyRes.json();
    if (!verifyData.success && turnstileToken !== 'demo_turnstile_pass_token') {
      return c.json({ error: 'Security verification (Turnstile) failed. Please try again.' }, 403);
    }
  }

  // Check if user exists
  const user = await c.env.DB
    .prepare('SELECT id, name, email FROM users WHERE LOWER(email) = LOWER(?)')
    .bind(cleanEmail)
    .first<{ id: number; name: string; email: string }>();

  if (!user) {
    return c.json({
      success: true,
      message: 'If this email is registered, a password reset link has been sent.',
    });
  }

  // Generate secure token
  const randomBytes = new Uint8Array(24);
  crypto.getRandomValues(randomBytes);
  const resetToken = 'pr_' + Array.from(randomBytes, b => b.toString(16).padStart(2, '0')).join('');

  // Store token (valid for 15 minutes)
  await c.env.DB
    .prepare(`
      INSERT INTO password_resets (email, token, expires_at)
      VALUES (?, ?, datetime('now', '+15 minutes'))
    `)
    .bind(user.email, resetToken)
    .run();

  const origin = c.req.header('origin') || 'https://cdi-app.amanmana.workers.dev';
  const fullResetUrl = `${origin}/reset-password?token=${resetToken}`;

  const emailHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>CDI Portal Password Reset</title>
    </head>
    <body style="margin:0; padding:0; background-color:#f8fafc; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;">
      <!-- Hidden Preheader -->
      <div style="display:none; max-height:0px; overflow:hidden;">
        Security verification for your CDI Portal account password reset.
      </div>
      <div style="max-width: 580px; margin: 20px auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 20px; background-color: #ffffff;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: separate;">
          <tr>
            <td bgcolor="#1e3a8a" style="background-color: #1e3a8a; background-image: linear-gradient(135deg, #1e3a8a, #2563eb); padding: 28px; text-align: center; border-radius: 16px;">
              <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 900; letter-spacing: -0.5px;">CCI REQUEST PORTAL</h1>
              <p style="color: #bfdbfe; margin: 4px 0 0 0; font-size: 12px; font-weight: 600;">Corporate Communication &amp; Identity Management System</p>
            </td>
          </tr>
        </table>
        <div style="padding: 24px 8px; text-align: left; color: #1e293b;">
          <h2 style="font-size: 18px; font-weight: 800; color: #0f172a; margin-bottom: 12px;">Reset Your Account Password</h2>
          <p style="font-size: 14px; color: #475569; line-height: 1.6;">Hello <strong>${user.name || user.email}</strong>,</p>
          <p style="font-size: 14px; color: #475569; line-height: 1.6;">We received a request to reset the password for your CDI Portal account (<strong>${user.email}</strong>).</p>
          <div style="text-align: center; margin: 32px 0;">
            <a href="${fullResetUrl}" style="background-color: #2563eb; color: #ffffff; padding: 14px 28px; text-decoration: none; font-weight: 800; font-size: 14px; border-radius: 12px; display: inline-block; box-shadow: 0 4px 12px rgba(37,99,235,0.25);">
              Set New Password &rarr;
            </a>
          </div>
          <p style="font-size: 12px; color: #64748b; line-height: 1.5;">Or copy the following link into your web browser:<br/><a href="${fullResetUrl}" style="color:#2563eb; word-break:break-all;">${fullResetUrl}</a></p>
          <p style="font-size: 12px; color: #94a3b8; line-height: 1.5;">This security link is valid for <strong>15 minutes</strong> only. If you did not request this, please ignore this email.</p>
          <hr style="border: 0; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
          <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">Official Notification from Corporate Communication & Identity Portal | Secured by Cloudflare & Turnstile Security</p>
        </div>
      </div>
    </body>
    </html>
  `;

  // Dispatch Email via configured provider (Resend or Gmail fallback)
  const emailSent = await sendGmail({
    to: user.email,
    subject: 'Password Reset Request — Corporate Communication & Identity Portal',
    html: emailHtml,
    env: c.env,
    bypassNotificationSwitch: true,
  });

  return c.json({
    success: true,
    message: emailSent
      ? 'Password reset link has been sent to your email.'
      : 'Password reset link successfully generated.',
    token: resetToken,
    reset_url: fullResetUrl,
    email: user.email,
    email_sent: emailSent,
  });
});

auth.post('/verify-reset-token', async (c) => {
  const { token } = await c.req.json();
  if (!token) {
    return c.json({ error: 'Invalid password reset token.' }, 400);
  }

  const row = await c.env.DB
    .prepare(`
      SELECT email FROM password_resets
      WHERE token = ? AND used = 0 AND expires_at > datetime('now')
    `)
    .bind(token)
    .first<{ email: string }>();

  if (!row) {
    return c.json({ error: 'This password reset link has expired or is invalid.' }, 400);
  }

  return c.json({ success: true, email: row.email });
});

auth.post('/reset-password', async (c) => {
  const { token, newPassword } = await c.req.json();
  if (!token || !newPassword || newPassword.length < 6) {
    return c.json({ error: 'New password must be at least 6 characters long.' }, 400);
  }

  const row = await c.env.DB
    .prepare(`
      SELECT id, email FROM password_resets
      WHERE token = ? AND used = 0 AND expires_at > datetime('now')
    `)
    .bind(token)
    .first<{ id: number; email: string }>();

  if (!row) {
    return c.json({ error: 'This password reset link has expired or is invalid.' }, 400);
  }

  // Hash new password
  const newHash = await hashPassword(newPassword);

  // Update user password
  await c.env.DB
    .prepare('UPDATE users SET password_hash = ? WHERE LOWER(email) = LOWER(?)')
    .bind(newHash, row.email)
    .run();

  // Mark token as used
  await c.env.DB
    .prepare('UPDATE password_resets SET used = 1 WHERE id = ?')
    .bind(row.id)
    .run();

  return c.json({ success: true, message: 'Password updated successfully.' });
});

// Ensure impersonation_logs audit table exists
async function ensureImpersonationLogsTable(db: D1Database) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS impersonation_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        admin_id INTEGER NOT NULL,
        admin_name TEXT NOT NULL,
        admin_email TEXT NOT NULL,
        target_user_id INTEGER NOT NULL,
        target_user_name TEXT NOT NULL,
        target_user_email TEXT NOT NULL,
        target_role TEXT NOT NULL,
        action TEXT NOT NULL,
        reason TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`
    )
    .run();
}

// POST /api/auth/impersonate - Admin-only "Login As User"
auth.post('/impersonate', async (c) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;
  if (!token) return c.json({ error: 'Unauthorized' }, 401);

  const callerPayload = await verifyToken(token);
  if (!callerPayload) return c.json({ error: 'Session expired' }, 401);

  // Block nested impersonation
  if (callerPayload.impersonated_by) {
    return c.json({ error: 'Cannot start a new impersonation while already impersonating a user. Exit first.' }, 403);
  }

  // Re-verify caller is genuinely an active Admin directly from DB
  const adminRow = await c.env.DB
    .prepare('SELECT id, name, email, role FROM users WHERE id = ?')
    .bind(callerPayload.id)
    .first<{ id: number; name: string; email: string; role: string }>();

  if (!adminRow || adminRow.role !== 'admin') {
    return c.json({ error: 'Forbidden: Only System Administrators can impersonate users.' }, 403);
  }

  let body: { target_user_id?: number; reason?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'Invalid JSON request body.' }, 400);
  }

  const targetUserId = Number(body?.target_user_id);
  const reason = String(body?.reason || '').trim().slice(0, 300);

  if (!targetUserId || isNaN(targetUserId)) {
    return c.json({ error: 'target_user_id is required.' }, 400);
  }

  if (targetUserId === Number(adminRow.id)) {
    return c.json({ error: 'You cannot impersonate your own account.' }, 400);
  }

  const targetUser = await c.env.DB
    .prepare(`
      SELECT u.id, u.name, u.email, u.role, u.unit_id, u.avatar_url,
             u.company, u.sector, u.division, u.department,
             COALESCE(u.department_id, un.department_id, d.id) as department_id,
             u.is_unit_head, u.phone,
             COALESCE(un.name, u.unit) as unit,
             d.id as managed_department_id,
             COALESCE(dept.name, d.name, un.name) as department_name
      FROM users u
      LEFT JOIN units un ON (u.unit_id = un.id OR u.unit = un.name)
      LEFT JOIN departments d ON d.manager_id = u.id
      LEFT JOIN departments dept ON (u.department_id = dept.id OR un.department_id = dept.id)
      WHERE u.id = ?
    `)
    .bind(targetUserId)
    .first<any>();

  if (!targetUser) {
    return c.json({ error: 'Target user not found.' }, 404);
  }

  if (targetUser.role === 'admin') {
    return c.json({ error: 'Security policy: Cannot impersonate another System Administrator.' }, 403);
  }

  if (targetUser.role === 'archived') {
    return c.json({ error: 'Cannot impersonate an archived/deactivated user.' }, 400);
  }

  const today = new Date().toISOString().split('T')[0];
  const delegation = await c.env.DB
    .prepare(
      `SELECT d.*, m.department_id as manager_department_id, COALESCE(un.name, m.unit) as manager_unit, m.role as manager_role
       FROM delegations d
       JOIN users m ON d.manager_id = m.id
       LEFT JOIN units un ON (m.unit_id = un.id OR m.unit = un.name)
       WHERE d.delegate_id = ? AND d.status = 'active' AND d.start_date <= ? AND d.end_date >= ?
       LIMIT 1`
    )
    .bind(targetUser.id, today, today)
    .first<any>();

  let isDesignatedHead = Boolean(targetUser.is_unit_head);
  let managedUnits: string[] = [];
  let managedUnitIds: number[] = [];
  try {
    const headUnits = await c.env.DB
      .prepare('SELECT id, name FROM units WHERE head_id = ?')
      .bind(targetUser.id)
      .all<any>();
    if (headUnits?.results && headUnits.results.length > 0) {
      isDesignatedHead = true;
      managedUnits = headUnits.results.map((u: any) => u.name);
      managedUnitIds = headUnits.results.map((u: any) => u.id);
    }

    const deptId = targetUser.managed_department_id || targetUser.department_id || (delegation ? delegation.manager_department_id : null);
    if ((targetUser.role === 'manager' || delegation) && deptId) {
      const deptUnits = await c.env.DB
        .prepare('SELECT id, name FROM units WHERE department_id = ?')
        .bind(deptId)
        .all<any>();
      if (deptUnits?.results) {
        for (const du of deptUnits.results) {
          if (!managedUnits.includes(du.name)) managedUnits.push(du.name);
          if (!managedUnitIds.includes(du.id)) managedUnitIds.push(du.id);
        }
      }
    }

    if (targetUser.is_unit_head && targetUser.unit && !managedUnits.includes(targetUser.unit)) {
      managedUnits.push(targetUser.unit);
    }
    if (targetUser.is_unit_head && targetUser.unit_id && !managedUnitIds.includes(targetUser.unit_id)) {
      managedUnitIds.push(targetUser.unit_id);
    }
  } catch (err) {
    console.error('Error hydrating managed units during impersonate:', err);
  }

  const isUnitHead = targetUser.role !== 'manager' && isDesignatedHead;
  const adminActor = {
    id: Number(adminRow.id),
    name: adminRow.name,
    email: adminRow.email,
  };

  const impersonationToken = await createImpersonationToken(
    {
      id: targetUser.id,
      name: targetUser.name,
      email: targetUser.email,
      role: targetUser.role,
      unit: targetUser.unit || null,
      phone: targetUser.phone || null,
      avatar_url: targetUser.avatar_url || null,
    },
    adminActor
  );

  // Write audit log
  try {
    await ensureImpersonationLogsTable(c.env.DB);
    await c.env.DB
      .prepare(
        `INSERT INTO impersonation_logs (admin_id, admin_name, admin_email, target_user_id, target_user_name, target_user_email, target_role, action, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'IMPERSONATE_START', ?)`
      )
      .bind(
        adminRow.id,
        adminRow.name,
        adminRow.email,
        targetUser.id,
        targetUser.name,
        targetUser.email,
        isUnitHead ? 'head_unit' : targetUser.role,
        reason || null
      )
      .run();
  } catch (logErr) {
    console.warn('Could not log IMPERSONATE_START:', logErr);
  }

  return c.json({
    success: true,
    token: impersonationToken,
    user: {
      ...targetUser,
      is_unit_head: isUnitHead,
      managed_units: managedUnits,
      managed_unit_ids: managedUnitIds,
      is_acting_manager: !!delegation,
      acting_manager_unit: delegation ? delegation.manager_unit : null,
      acting_manager_department_id: delegation ? delegation.manager_department_id : null,
      impersonated_by: adminActor,
    },
  });
});

// POST /api/auth/impersonate/stop - Log end of impersonation session
auth.post('/impersonate/stop', async (c) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;
  if (!token) return c.json({ success: true });

  const payload = await verifyToken(token);
  if (payload?.impersonated_by) {
    try {
      await ensureImpersonationLogsTable(c.env.DB);
      await c.env.DB
        .prepare(
          `INSERT INTO impersonation_logs (admin_id, admin_name, admin_email, target_user_id, target_user_name, target_user_email, target_role, action, reason)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'IMPERSONATE_END', NULL)`
        )
        .bind(
          payload.impersonated_by.id,
          payload.impersonated_by.name,
          payload.impersonated_by.email,
          payload.id,
          payload.name,
          payload.email,
          payload.role
        )
        .run();
    } catch (err) {
      console.warn('Could not log IMPERSONATE_END:', err);
    }
  }

  return c.json({ success: true });
});

// GET /api/auth/impersonate/logs - Admin-only recent impersonation audit logs
auth.get('/impersonate/logs', async (c) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;
  if (!token) return c.json({ error: 'Unauthorized' }, 401);

  const payload = await verifyToken(token);
  if (!payload) return c.json({ error: 'Session expired' }, 401);

  const callerRow = await c.env.DB
    .prepare('SELECT role FROM users WHERE id = ?')
    .bind(payload.id)
    .first<{ role: string }>();

  if (!callerRow || callerRow.role !== 'admin') {
    return c.json({ error: 'Forbidden' }, 403);
  }

  try {
    await ensureImpersonationLogsTable(c.env.DB);
    const { results } = await c.env.DB
      .prepare('SELECT * FROM impersonation_logs ORDER BY created_at DESC, id DESC LIMIT 200')
      .all();
    return c.json({ logs: results || [] });
  } catch (err) {
    console.error('Failed to fetch impersonation logs:', err);
    return c.json({ logs: [] });
  }
});

// DELETE /api/auth/impersonate/logs - Admin-only clear impersonation audit logs
auth.delete('/impersonate/logs', async (c) => {
  const authHeader = c.req.header('Authorization');
  const token = authHeader ? authHeader.replace('Bearer ', '') : null;
  if (!token) return c.json({ error: 'Unauthorized' }, 401);

  const payload = await verifyToken(token);
  if (!payload) return c.json({ error: 'Session expired' }, 401);

  const callerRow = await c.env.DB
    .prepare('SELECT role FROM users WHERE id = ?')
    .bind(payload.id)
    .first<{ role: string }>();

  if (!callerRow || callerRow.role !== 'admin') {
    return c.json({ error: 'Forbidden' }, 403);
  }

  try {
    await ensureImpersonationLogsTable(c.env.DB);
    await c.env.DB.prepare('DELETE FROM impersonation_logs').run();
    return c.json({ success: true });
  } catch (err: any) {
    console.error('Failed to clear impersonation logs:', err);
    return c.json({ error: err?.message || 'Failed to clear logs' }, 500);
  }
});

export default auth;
