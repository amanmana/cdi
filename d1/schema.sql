-- CDI System Cloudflare D1 Database Schema

-- Password Reset Tokens Table
CREATE TABLE IF NOT EXISTS password_resets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  used INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Departments Table
CREATE TABLE IF NOT EXISTS departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  manager_id INTEGER,
  description TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (manager_id) REFERENCES users(id)
);

-- Users Table
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'client', -- admin, director, manager, staff, client
  unit_id INTEGER,                     -- Foreign Key to units(id)
  unit TEXT,                           -- Associated unit/company name
  department_id INTEGER,               -- Foreign Key to departments(id)
  is_unit_head INTEGER DEFAULT 0,      -- 1 if Unit Head, 0 otherwise
  phone TEXT,                          -- Contact Phone number
  company TEXT,                        -- Company name (e.g. MIMOS Berhad)
  sector TEXT,                         -- Sector name
  division TEXT,                       -- Division name
  department TEXT,                     -- Department / Unit name
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (unit_id) REFERENCES units(id),
  FOREIGN KEY (department_id) REFERENCES departments(id)
);

-- Service Units Table
CREATE TABLE IF NOT EXISTS units (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  department_id INTEGER,               -- Foreign Key to departments(id)
  public_label TEXT,                   -- Custom public display label for clients
  is_public INTEGER DEFAULT 1,         -- 1 = visible on public request form, 0 = hidden
  head_id INTEGER,                     -- Foreign Key to users(id) (Unit Head)
  form_schema TEXT,                    -- JSON string representing custom dynamic fields
  routing_target TEXT DEFAULT 'manager', -- 'manager', 'head_unit', 'staff'
  suggested_staff_id INTEGER,          -- Pre-assigned staff ID if routing_target = 'staff'
  suggested_staff_name TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (department_id) REFERENCES departments(id),
  FOREIGN KEY (head_id) REFERENCES users(id)
);

-- Custom Client Service Buttons (Client-Facing Intake Buttons without Adding Separate Units)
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
  routing_target TEXT DEFAULT 'manager', -- 'manager', 'head_unit', 'staff'
  is_active INTEGER DEFAULT 1,
  form_schema TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (department_id) REFERENCES departments(id),
  FOREIGN KEY (target_unit_id) REFERENCES units(id)
);

-- Acting Manager Delegations Table
CREATE TABLE IF NOT EXISTS delegations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  manager_id INTEGER NOT NULL,
  delegate_id INTEGER NOT NULL,
  unit_id INTEGER,                     -- Foreign Key to units(id)
  unit TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- active, expired, cancelled
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (manager_id) REFERENCES users(id),
  FOREIGN KEY (delegate_id) REFERENCES users(id),
  FOREIGN KEY (unit_id) REFERENCES units(id)
);

-- Job Requests Table
CREATE TABLE IF NOT EXISTS job_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_no TEXT UNIQUE NOT NULL,
  client_name TEXT NOT NULL,
  client_email TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  unit_id INTEGER,                     -- Foreign Key to units(id)
  unit TEXT NOT NULL,
  department_id INTEGER,               -- Foreign Key to departments(id)
  status TEXT NOT NULL DEFAULT 'manager_approval', -- manager_approval, staff_processing, completed, rejected, on_hold, cancelled
  current_step_name TEXT DEFAULT 'Manager Review',
  assigned_staff_ids TEXT,                         -- Comma-separated user IDs
  start_date TEXT,
  deadline TEXT,
  additional_data TEXT,                             -- JSON string for dynamic fields
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (unit_id) REFERENCES units(id),
  FOREIGN KEY (department_id) REFERENCES departments(id)
);

-- Sub-Tasks Table for Designers / Staff
CREATE TABLE IF NOT EXISTS job_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_request_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  assigned_to_user_id INTEGER NOT NULL,
  assigned_by_user_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, in_progress, completed
  due_date TEXT,
  completed_at TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (job_request_id) REFERENCES job_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (assigned_to_user_id) REFERENCES users(id),
  FOREIGN KEY (assigned_by_user_id) REFERENCES users(id)
);

-- Staff Progress Reports Table
CREATE TABLE IF NOT EXISTS staff_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_request_id INTEGER NOT NULL,
  staff_id INTEGER NOT NULL,
  report_text TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (job_request_id) REFERENCES job_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (staff_id) REFERENCES users(id)
);

-- Audit History / Workflow Log Table
CREATE TABLE IF NOT EXISTS workflow_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_request_id INTEGER NOT NULL,
  action TEXT NOT NULL,
  actor_id INTEGER,
  actor_name TEXT,
  from_step_name TEXT,
  to_step_name TEXT,
  comment TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (job_request_id) REFERENCES job_requests(id) ON DELETE CASCADE
);

-- Project Reference Attachments (Cloudflare R2 metadata + External Share Links)
CREATE TABLE IF NOT EXISTS job_attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_request_id INTEGER NOT NULL,
  r2_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,          -- 'image' | 'document' | 'link'
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  external_url TEXT,
  uploaded_by_user_id INTEGER,
  uploaded_by_name TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (job_request_id) REFERENCES job_requests(id) ON DELETE CASCADE
);

-- System Settings Table
CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
