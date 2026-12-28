import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Sparkles, GitBranch, Calendar } from 'lucide-react';
import { Footer } from '../components/Footer';
import { useAuth } from '../context/AuthContext';

interface ChangelogEntry {
  version: string;
  date: string;
  items: string[];
}

const changelogsData: ChangelogEntry[] = [
  {
    version: '1.18.0',
    date: '2026-12-28',
    items: [
      'Feature: Admin "Login As User" Impersonation & Audit Trail — Added a dedicated Admin page (/portal/impersonate) allowing System Administrators to securely log in as any Staff, Unit Head, Manager, or Director for live troubleshooting, complete with a persistent amber "Viewing as ..." top banner, instant one-click "Log Out As" return to Admin, 2-hour scoped JWT tokens, and full impersonation_logs auditing.',
      'Feature: MI-HUB SharePoint Integration (Corporate Event) — Built end-to-end Corporate Event sync from ccirequest.com to MIMOS MI-HUB SharePoint Calendar via Power Automate M365 Shared Mailbox trigger, including 19-field smart mapping, 24-hour wall-clock datetime handling, One-Time Sync Lock with Admin override, automatic Note/Report logging, and automatic Person In-Charge / Head Unit staff assignment on sync.',
      'Feature: Cloudflare Workers AI ("✨ AI Polish") — Added free-tier Cloudflare Workers AI rewriting on Work Title, Job/Task Title, Work Details & Outcome Summary, and Requirements/Description fields (supporting Bahasa Melayu / informal input polished into official English, with instant Undo).',
      'Feature: Smart Workflow Email Notifications & Recipient Previews — Upgraded email delivery to official domain noreply@ccirequest.com (Resend SPF/DKIM/DMARC), implemented role-accurate routing emails on client submission (Manager, Head of Unit, or Direct Staff), added automatic emails on Manager Approval (to Unit Head) and Unit Head Assignment (to Staff), and added live email recipient preview boxes inside Approve Request, Assign Staff Team, Invite Team Members, and Request Unit Assistance modals.',
      'Fix: Microsoft Outlook Email Header Compatibility — Upgraded all 7 system HTML email templates to table-based solid bgcolor headers so white titles render clearly in Outlook Desktop, Outlook Web, Gmail, and Apple Mail.',
      'Admin & UX: @mimos.my Email Domain Restriction Toggle & 2-Tab Profile — Added an Admin toggle in Settings (Email Notifications) to enable or pause @mimos.my-only client email validation during testing, and redesigned My Profile (/portal/profile) into two clear tabs (Profile & Email | Security & Password).',
      'Workflow & Multi-Unit Fixes: Parallel Team Controls & Clean Staff Unassignment — Enabled Request Unit Assistance and Invite/Manage Team buttons for ready units in active Multi-Unit projects even while other units await assignment, allowed Admins to cleanly unassign the last staff member in a Multi-Unit track, and automatically cleaned up pending/in-progress sub-tasks when staff are unassigned.',
    ],
  },
  {
    version: '1.17.0',
    date: '2026-12-10',
    items: [
      'Feature: Internal Project Attachments Suite (Cloudflare R2) — Added a dedicated Project Attachments card right below Project Timeline on Request Details, supporting Images (JPG, PNG, WebP up to 2 MB with automatic client-side WebP compression to max 1600px), Documents (PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, CSV up to 5 MB), and Drag & Drop uploads.',
      'Feature: External Cloud & Video Share Links — Added a third "+ Link" attachment option allowing internal members to share cloud storage folders, large videos, or design links (Google Drive, OneDrive, SharePoint, Figma, Canva, YouTube, Vimeo, WeTransfer, Dropbox) with automatic provider badges and zero R2 storage footprint (up to 10 files + 10 links per project).',
      'UI/UX: Image Thumbnail Gallery & Full-Screen Lightbox — Built a responsive 3-column square thumbnail grid with hover zoom/delete controls and an interactive full-screen Lightbox viewer with Previous/Next navigation, file metadata, and one-click download.',
      'Workflow: Creation-Time Attachments & Full Activity Audit — Integrated file and link attachments directly into internal project creation modals (Create Internal Job & Create Inter-Unit Request), with every upload (ATTACHMENT_ADDED) and deletion (ATTACHMENT_DELETED) automatically logged in Activity History.',
      'Admin: R2 Storage Manager & Safe Bulk Cleanup — Added a new "R2 Storage" tab in System Settings (/portal/settings) featuring a live 10 GB Free Tier usage meter, image/document breakdowns, per-project storage leaderboard, and safe one-click cleanup for completed/cancelled projects while preserving all D1 project records and audit logs.',
      'Infrastructure: Resend Email Provider Readiness & Cascading R2 Cleanup — Upgraded mailer utility to support authenticated Resend API delivery with automatic plain-text fallback and Google Apps Script fallback, and updated project deletion to automatically clean up linked Cloudflare R2 objects.',
    ],
  },
  {
    version: '1.16.0',
    date: '2026-11-06',
    items: [
      'Feature: Interactive Kanban Whiteboard Suite — Deployed responsive drag-and-drop card physics with card tilt on active hold, animated dynamic drop gaps, vertical/column reordering with backend persistence, full view fullscreen modal, and dual Fit Screen / Scrollable viewport modes.',
      'Admin: Self-Service Kanban Enablement & Tabbed Settings — Redesigned Admin Settings (/portal/settings) into 5 focused tabs (General Settings, Email Notifications, Deadline Notice, Unit Kanban Whiteboards, Database Maintenance) and added self-service checkboxes for Admins to enable Kanban Whiteboards for any unit on demand.',
      'Security & Governance: Strict Origin Manager Timeline Ownership — Restricted project timeline modifications (Edit Timeline) strictly to the Origin Department Manager (e.g. Faizal for Social Media / Corporate Event requests) and System Admin, preventing collaborating managers from altering client deadlines without origin consent.',
      'Workflow: Department-Scoped Inter-Unit & Direct Work Assignment — Updated Inter-Unit and Direct Work task creation modals so Department Managers (e.g. Hazmi) can assign any staff member across all units within their department with automatic unit attribution.',
      'Data Integrity: Executive Role Badge & Assistance Creator Fixes — Corrected executive roles (Manager/Admin) across Cross-Unit Assistance requests and audit logs (#92), ensuring accurate organizational hierarchy throughout tickets.',
      'UI/UX: Workspace Clutter Reduction — Removed redundant secondary unit pill rows in cross-unit collaboration cards and improved role badge displays for department managers across all assistance modals.',
      'Stability: React Lifecycle & Hook Ordering Hardening — Resolved React Minified error #310 by eliminating conditional hook execution in job request detail views for bulletproof stability across all render states.',
    ],
  },
  {
    version: '1.15.0',
    date: '2026-11-03',
    items: [
      'Feature: Dedicated Unit Workspaces & Social Media Hub — Replaced generic Weekly Reports with personalized unit workspaces in the navigation (e.g. "📱 Social Media" for unit staff, "🎨 Graphic", and "🏢 Unit Workspaces" for Director/Manager/Admin).',
      'Feature: Interactive Kanban Board with Lead Controls — Deployed custom workflow stages where Head Units and Admins can dynamically Add, Edit, Reorder, and Delete board columns tailored to unit operations.',
      'Workflow: Staff Card Movement & Self-Service Handoff — Allowed assigned staff members to move their own task cards between workflow columns with real-time stage persistence.',
      'UX/Visual Standards: Red vs Green Task Color Indicators — Applied strict high-visibility color coding across all workspace views: RED (🔴 Belum Siap) for pending/in-progress tasks, and GREEN (🟢 Siap) for completed/published tasks.',
      'Feature: Interactive Content Calendar (Job by Date) — Visual monthly scheduling calendar mapping both official Job Requests and Direct Work Tasks by deadline and execution date.',
      'Feature: Unit Analytics & Metrics Dashboard — Real-time data visualization covering completion rates, Social Media content pillar distribution, content categories, and staff workload distribution.',
      'Integration: Consolidated Weekly Reports Suite — Embedded the entire automated weekly work reporting, date filtering, print, and copy-all suite into Tab 4 of the Unit Workspace.',
      'Executive: Instant Unit Switcher for Director & Managers — Provided a top-level dropdown enabling executive leadership to toggle and audit any unit workspace with a single click.',
    ],
  },
  {
    version: '1.14.0',
    date: '2026-11-03',
    items: [
      'UI/UX: Form Builder Layout Redesign (Vertical Hierarchy) — Relocated "My Units" from the narrow 1/3-width sidebar to a dedicated top selector card stacked vertically above the builder, expanding the workbench to 100% full screen width.',
      'UX Architecture: Dedicated Public Intake vs Internal Staff Tabs — Separated form configuration into two clean workspaces: Tab 1 for 🌐 Client Intake Form (Public Portal) and Tab 2 for 🏢 Internal Staff Task Form (+ Add Task), eliminating scope confusion.',
      'UX: Scoped Form Previews & Intuitive Field Sharing — Each tab now features its own isolated field list and live preview (client portal view vs purple staff task modal view), with a simple one-click checkbox to share fields across forms.',
      'UI/UX: Unified Split Button on Job Requests — Replaced crowded side-by-side buttons with a modern Split Button for Unit Heads and Managers/Admins, keeping 1-click speed for adding direct tasks while offering an intuitive dropdown for Inter-Unit requests.',
      'Workflow: Default Task Status to "In Progress" — Updated the "Add Direct Work Task" modal to default Task Status to "In Progress" (staff_processing) instead of Completed, matching the standard task initiation flow.',
      'Feature: Multi-Select Staff Assignment for Head Units — Upgraded the staff assignment field to interactive multi-select checkbox chips (Myself, team members), allowing Head Units to assign work to multiple collaborators simultaneously with backend multi-ID support.',
      'UI: Expanded Modal Dimensions — Widened both "Add Direct Work Task" and "Inter-Unit Request" modals to max-w-2xl with internal max-h-[92vh] scrolling for a more spacious and comfortable editing experience.',
      'Feature: Universal Dynamic Custom Form Schema for All Units — Extended custom form builder support across all units (Social Media, Graphic, Web, 3D/Video, Writer, Rapid Prototyping Lab, Event Management) with safe JSON storage in additional_data.',
    ],
  },
  {
    version: '1.13.0',
    date: '2026-11-03',
    items: [
      'UI/UX: Unified Split Button on Job Requests — Replaced crowded side-by-side buttons with a modern Split Button for Unit Heads and Managers/Admins, keeping 1-click speed for adding direct tasks while offering an intuitive dropdown for Inter-Unit requests.',
      'Feature: Universal Dynamic Custom Form Schema for All Units — Extended the Form Builder so any Unit Head (Social Media, Graphic, Web, 3D/Video, Writer, Rapid Prototyping, Event Management, etc.) can configure specialized custom form fields for their respective unit.',
      'Architecture: Field Usage Scope (Public, Internal, Both) — Form fields can now be targeted to "Client Intake Only (Public)", "Internal Staff Only (Add Task)", or "Both Forms", giving units full flexibility without creating separate forms or database migrations.',
      'Workflow: Dynamic Direct Task Specifications Modal — When unit members or unit heads log tasks via "Add Task", unit-specific specifications are dynamically fetched and rendered with interactive input controls (Text, Textarea, Select, Radio, Checkboxes, Dates, Numbers).',
      'Data Integrity & Storage: Safe JSON Extension in additional_data — All custom field answers are stored inside job_requests.additional_data without altering database tables or breaking backward compatibility with existing jobs.',
      'Builder: Real-Time Multi-Scope Live Preview — Head Units can now toggle live previews between "Public Intake" and "Internal Staff" views in the Form Builder to test validation and field appearances instantly.',
    ],
  },
  {
    version: '1.12.0',
    date: '2026-11-02',
    items: [
      'Feature: Cross-Unit Staff Assistance & Collaboration — Assigned staff can now request support from another specialized unit directly within an active job (e.g. 3D/Video requesting a Writer for scriptwriting) without creating a separate ticket.',
      'Workflow: Target Unit Head Endorsement & Assignment — Cross-unit assistance requests route straight to the Target Unit Head with 1-click "Accept & Assign Suggested Staff", custom staff reassignment options, or decline with written feedback.',
      'Architecture: Head Unit Dynamic Form Builder Delegation — Transferred ownership of unit "Additional Requirements" form schema builder from Department Managers to Head Units and Admins, distributing administrative workload and empowering units to tailor their intake requirements.',
      'Security & Scoping: Form Builder Route Guarding & API Access Control — Head Units are strictly scoped to edit form schemas for their own unit(s) via a dedicated "Form" navigation menu; Managers are redirected and restricted via backend authorization checks on PUT /api/admin/units/:id.',
      'Fix: Public Job Request Validation & Dynamic Fallbacks — Resolved blocking validation issue on public submission where empty options in schema fields prevented completion; introduced graceful text fallback rendering and option validation in the form builder.',
      'Fix: Inter-Unit Assistance Parameter Normalization — Resolved "Invalid parameters" error during unit head review by standardizing request_item_id and request_id parameters across client and server.',
      'UI/UX: Workspace Cleanliness & Hover State Contrast — Eliminated redundant "Request Unit Assistant" buttons, corrected button rollover text contrast, and removed duplicate divider lines on the collaboration workbench.',
    ],
  },
  {
    version: '1.11.0',
    date: '2026-10-30',
    items: [
      'Feature: Strict Head Unit Scoping — Head Units are now strictly scoped to their respective units when assigning staff to jobs. A Head Unit (e.g. Jimmy - Rapid Prototyping Lab) only sees and assigns staff within their unit (Rohaizam & Jimmy), avoiding clutter from other department units.',
      'Architecture: Multi-Unit Head Support — Added support for a single Head of Unit managing multiple service units simultaneously (e.g. Safari heading both Graphic and Web units) without altering relational schema.',
      'Admin: Shared Head Unit Configuration — System Administrators can now assign Safari (or any unit head) as Head of Unit across multiple units in Configure Unit Settings without overwriting the user\'s primary unit membership.',
      'Workflow & Authorization: Multi-Unit Head Permissions — Unit heads managing multiple units can review, accept, reject, and assign team members for all units under their purview, including Inter-Unit collaboration requests.',
      'UX: Multi-Unit Badges & Profile Indicators — Enhanced user management badges and profile pages to clearly reflect all units headed by each user (e.g. "Head: Graphic, Web").',
      'Preserved Manager & Superuser Oversight — Full department-wide visibility is preserved for Department Managers, Acting Managers, Directors, and System Administrators.',
    ],
  },
  {
    version: '1.10.0',
    date: '2026-10-30',
    items: [
      'Feature: Inter-Unit Job Collaboration (Agile Peer Handoff) — Cross-unit staff can now iteratively hand off deliverables, draft files, and notes directly to one another without requiring Unit Head re-approval at every cycle.',
      'Feature: Collaborative Handoff & Revision Loop — Introduced dedicated peer-to-peer actions: "Hand Over Work to Collaborator" and "Request Check / Revision" with real-time audit logging and turn notifications.',
      'UX: Real-Time Turn Indicator & Waiting States — Dynamic turn indicators across Job Lists and Job Details clearly distinguish between active turn holders ("⚡ Your Turn - Action Required") and downstream collaborators ("⏳ Waiting for Handover").',
      'UX: Action Guarding & Fail-Safe Controls — Downstream staff cannot prematurely mark jobs as done while waiting for upstream drafts; streamlined primary handoff buttons prevent accidental workflow termination.',
      'Workflow: Intelligent Auto-Yield on Peer Completion — When a collaborator finalizes their portion (e.g., Graphic Designer completes visual layout), the turn automatically yields back to the pending team member with a prominent "Finalize & Complete My Part" action.',
      'Feature: Unit Head Pre-Assignment in Inter-Unit Requests — Requesters can assign designated staff from their own unit directly upon ticket creation, populating origin staff automatically.',
      'Fix: Inter-Unit Job Visibility for Assigned Staff — Adjusted database query filters so origin unit staff immediately see incoming cross-unit requests in their active workbench while awaiting target unit assignment.',
    ],
  },
  {
    version: '1.9.1',
    date: '2026-10-29',
    items: [
      'Fix: User Deletion Foreign Key Constraints — Fixed SQLite foreign key constraint failure during permanent staff/user deletion by cleanly unlinking child job tasks, unit head references, and comma-separated assignment lists.',
      'Feature: Force Permanent Delete & Deactivated Accounts Tab — Added support for Force Hard Delete with full error banners, and dedicated "Deactivated" section in User Management with 1-click reactivation.',
      'Developer UX: Interactive All-Users Testing List on Sign In — Replaced static demo buttons with a dynamic, searchable, categorized list of all registered system users directly on the login page.',
      'Role Badges & Filtering: Quick-filter tabs for Director, Admin, Manager, Head Unit, Staff, and Client with real-time user count indicators.',
      'Live Search & Quick Fill: Instant search filter by staff name, email, role, or unit/department, with 1-click filling of credentials for seamless cross-role testing.',
    ],
  },
  {
    version: '1.9.0',
    date: '2026-10-29',
    items: [
      'Feature: Mega Projects Architecture (Project-as-a-Base) — Unified cross-department workspace enabling Directors & Admins to launch organization-wide projects (e.g. #MTP2026) with collective progress monitoring.',
      'Feature: Multi-Unit Automated Task Delegation — Instantly generates deliverables tickets for each selected unit upon project launch, routing work directly to Unit Heads and Managers.',
      'Feature: Dynamic Progress Calculation (0% - 100%) — Collective project completion tracked automatically based on the ratio of finished unit tasks, with seamless recalculation when revision tasks are introduced.',
      'Workflow: Executive Status Override & Notes — Directors, Admins, and Managers can set project status (Active, Pending Review, Completed, On Hold, Cancelled) and document third-party review notes (e.g. Finance budget approval).',
      'UX: Executive Presentation View (/portal/projects/:id) — Clean, presentation-ready briefing screen showcasing macro KPI progress, unit-by-unit status breakdown, and deliverables registry for top management reporting.',
      'UX: Direct Project Linking in Work Logs — Added "Link to Mega Project" combobox in both "+ Add My Task" and "Inter-Unit Request" modals to associate independent unit tasks directly to mega projects.',
      'Integration: Director Dashboard Mega Projects Portfolio — Embedded live interactive project cards directly into the Director Executive Dashboard.',
      'UX: Wide-Screen Desktop Layout Alignment — Adjusted main portal container to be comfortably left-aligned adjacent to the sidebar while maintaining an optimal max-w-7xl readable width without awkward center gaps.',
      'Fix: D1 Database Preset Conflict — Fixed SQL syntax conflict in system_settings preset storage and added department_id resolution for self-initiated task logs.',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-10-28',
    items: [
      'Responsive Mobile Navigation: Added full slide-over drawer navigation with hamburger toggle, rendered via React Portals to ensure seamless 100vh access across smartphones and tablets.',
      'Mobile UX: Added quick profile cards, role badges, full role-based portal links, and one-tap sign out inside mobile navigation drawer.',
      'Mobile Layout Optimization: Adjusted protected layout spacing to p-4 sm:p-6 md:p-10 for comfortable reading and table viewing on small touch screens.',
      'Cloudflare R2 Media Integration: Connected media uploads to Cloudflare R2 bucket (cdi-media) with client-side image compression prior to upload.',
      'User Avatar Support: User profile pictures / avatars are now rendered in navbar, dropdowns, and drawers replacing single-letter placeholders.',
      'Workflow Clarification: Differentiated "Head Unit Approval" (distinct amber badge) for Inter-Unit requests versus "Manager Approval" for client job requests.',
      'Role Permissions Fix: Restricted client job request approvals strictly to Managers, removing unauthorized approval actions from Head Unit views.',
      'Reporting Cleanliness: Excluded System Admin task data from Manager and Director executive reports.',
      'Public Request Form: Removed auto-selected default unit box so clients deliberately pick their intended service unit, and standardized unit subtitle labels.',
      'Portal Branding: Updated official header branding to "Corporate Communication & Identity Portal".',
      'System Cleanup: Removed obsolete DEV panel for a cleaner, production-ready environment.',
    ],
  },
  {
    version: '1.7.0',
    date: '2026-10-21',
    items: [
      'Feature: Inter-Unit Job Requests (Direct Head-to-Head) — Dedicated collaboration channel enabling Unit Heads (Ketua Unit) to submit job requests directly to the Unit Head of another department.',
      'Feature: Automated "IU" Ticket Generation & Scoping — Distinct "IU" ticket numbering (e.g. #IU123456) with priority levels, deadline targeting, and cross-department routing metadata.',
      'Workflow: Unit Head Acceptance & Team Assignment — Target Unit Heads have full authorization to review incoming inter-unit requests, Accept & Assign tasks directly to their unit staff, or reject with reason.',
      'UX: Inter-Unit Visual Badges & Collaboration Banner — Added "INTER-UNIT" badges in job lists and a prominent gradient collaboration banner in the Job Details view detailing requester and recipient units.',
      'UX: Direct Unit Selection Tabs — Clean, wrap-around Unit Group tabs in Staff Assignment modals for effortless multi-unit staff allocation without side-scrolling.',
      'UX: "Add My Task" Staff Direct Logging — Redesigned staff self-logging button to "+ Add My Task" with smart suggestions for clients and projects.',
      'Feature: Mandatory Target Deadline Field — Added required completion deadline input to the public job request form with past-date prevention.',
      'Feature: Dynamic Deadline Proximity Alert & Admin Threshold — Real-time interactive warning alert for clients requesting short-notice jobs with fully customizable notice days threshold and alert message configured by Admins.',
    ],
  },
  {
    version: '1.6.0',
    date: '2026-10-21',
    items: [
      'Feature: Multi-Unit Department Scope — Reorganized organization structure into Departments (Design Department covering Graphic & Web Units; Corp. Comm. covering Social Media & Writer Units).',
      'Feature: Cross-Unit Staff Assignment — Department Managers can view all department job requests and assign tasks to staff across any sub-unit within their department.',
      'Feature: Direct 4-Unit Selection with Department Tags — Public Job Request form directly displays 4 core units with Department tags on top for rapid client selection.',
      'Feature: Custom Public Display Labels — Admins can set customer-facing unit labels for public requests (e.g. "Graphic Design", "Web Development & Portal", "Social Media Management", "Copywriting & Content").',
      'Feature: Unit Visibility Toggles — Admin setting to hide internal or dormant units (e.g., Administrator, Industrial Design 3D) from public job request submission.',
      'Feature: Unit Head Delegation — Designated Unit Heads (Ketua Unit) receive assignments from Managers and coordinate project tasks & staff invitations.',
      'Feature: Departments & Org Structure Admin Panel — New dedicated admin management view to create/edit departments, assign managers, configure units, and designate unit heads.',
      'Feature: User Email & Profile Editing — Enabled users across all roles to edit their registered email address and profile details directly from My Profile & Security.',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-10-21',
    items: [
      'Feature: Global Email Feature Switch — Added master ON/OFF toggle in System Settings allowing Admins to disable email dispatch during testing/development.',
      'Security: Secret Key Rotation — Migrated Cloudflare Turnstile Secret Key to environment secrets with production validation.',
      'Layout: Director Dashboard Grid Optimization — Reorganized executive KPI cards into a balanced 2-row, 3-column layout.',
      'Feature: Expanded KPI Summary Cards — Added dedicated "On Hold" and "Cancelled" metric cards across Admin, Manager, and Client dashboards.',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-10-20',
    items: [
      'Feature: Top Navigation Notification Bell — Real-time notification system with unread count badges and popover dropdown exclusively for Staff.',
      'Feature: Dynamic "NEW" Job Badges — Pulsing visual indicator for newly assigned, unopened jobs that auto-clears once viewed.',
      'Fix: Shared Read State Sync — Unified opened_jobs state synchronization across job tables, detail views, and bell notifications.',
      'Feature: All Jobs Tab — Added "ALL JOBS" tab filter to view both active processing requests and historical records.',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-10-20',
    items: [
      'Feature: Status Reason Card — Prominent callout card on Job Request Detail page showing explicit hold reasons, cancellation notes, or rejection comments.',
      'Feature: Client On Hold Email Notifications — Automated email dispatch to clients when requests are placed on hold with reason details.',
      'Feature: Interactive KPI Drill-downs — Clickable dashboard summary cards that instantly filter the job requests list.',
      'Improvement: Executive Dashboard Timeframe — Defaulted metrics and charts to current operational year (2026).',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-08-11',
    items: [
      'Feature: Selective Team Invitation Emails — Automated email dispatch with instructions and deadlines sent only to newly assigned staff members.',
      'Feature: Dynamic Email Templates — Context-aware email content tailored to whether the assigner is a Manager or a Staff Lead.',
      'Feature: Manager Delegation Workflow — Temporary manager delegation functionality allowing designated staff to act as interim managers.',
      'Feature: External Client Projects Analytics — Direct tracking of project counts per external client with one-click drill-downs.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-07-30',
    items: [
      'Feature: Dynamic Unit Form Builder — Customizable form schema builder per unit with custom fields (text, textarea, select, radio, checkbox, date).',
      'Feature: Live Form Preview — Interactive real-time preview of customized forms as clients see them.',
      'Feature: Weekly Staff Reports — Comprehensive reporting system with task logging and submission workflow.',
      'Feature: Database Backup & Restore — JSON backup export and restore with schema validation.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-07-28',
    items: [
      'Initial Release: Complete Corporate Communication & Identity (CDI) Request Management System.',
      'Public Portal: Public job request submission with Cloudflare Turnstile anti-bot protection and unique ticket tracking (#INTxxxxxx, #PRxxxxxx).',
      'Workflow Engine: Multi-stage approval lifecycle (Manager Approval -> Staff Processing -> Review -> Completed).',
      'Role-based Access Control: Comprehensive permissions for Admin, Director, Manager, Staff, and Client roles.',
      'Cloudflare Edge Infrastructure: Built on Cloudflare Workers, D1 distributed SQL database, and Vite React frontend.',
    ],
  },
];

export const ChangelogsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate(user ? '/portal' : '/');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50/40 via-slate-50 to-slate-50 antialiased flex flex-col justify-between">
      <div className="max-w-4xl w-full mx-auto px-4 py-8 md:py-12">
        {/* Back Button */}
        <div className="mb-6">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-blue-600 transition-colors bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-2xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{user ? 'Back to Portal' : 'Back to Home'}</span>
          </button>
        </div>

        {/* Title Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">
            Changelogs
          </h1>
          <p className="text-xs md:text-sm text-slate-500 font-medium mt-1">
            Track of major updates, enhancements, and releases
          </p>
        </div>

        {/* Main Content Container matching Image 2 reference */}
        <div className="bg-white rounded-3xl p-6 md:p-10 border border-slate-100 shadow-xl shadow-slate-200/50 space-y-8">
          <div>
            <h2 className="text-base md:text-lg font-bold text-slate-900">
              Corporate Communication & Identity (CDI) Portal
            </h2>
            <p className="text-xs text-slate-400 font-medium mt-0.5">
              Production Release History
            </p>
          </div>

          <div className="space-y-7">
            {changelogsData.map((log) => (
              <div key={log.version} className="space-y-2.5">
                {/* Version Title format matching image: = 7.6.5 - 2026-04-03 = */}
                <div className="font-mono text-sm md:text-base font-bold text-slate-900 flex items-center gap-2">
                  <span>= {log.version} - {log.date} =</span>
                  {log.version === changelogsData[0].version && (
                    <span className="font-sans text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 tracking-wider">
                      Latest Release
                    </span>
                  )}
                </div>

                {/* Box Panel with monospace bullet list */}
                <div className="bg-slate-50/70 rounded-2xl p-4 md:p-5 border border-slate-200/80 font-mono text-xs md:text-[13px] text-slate-800 leading-relaxed shadow-2xs">
                  <ul className="space-y-2 list-none p-0 m-0">
                    {log.items.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-slate-400 select-none">-</span>
                        <span className="flex-1">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Reusable Footer */}
        <Footer className="max-w-4xl mx-auto" />
      </div>
    </div>
  );
};
