export interface MiHubSupportingDoc {
  name: string;
  url: string;
}

export interface MiHubEventPayload {
  ticket_no: string;
  job_request_id: number;
  ccirequest_url: string;
  event_title: string;
  description: string;
  venue: string;
  start_date: string; // YYYY-MM-DD
  start_time: string; // HH:mm
  start_datetime: string; // YYYY-MM-DDTHH:mm:00+08:00
  end_date: string; // YYYY-MM-DD
  end_time: string; // HH:mm
  end_datetime: string; // YYYY-MM-DDTHH:mm:00+08:00
  event_category: string;
  banner_image_url: string;
  requestor_name: string;
  requestor_email: string;
  pic_name: string;
  pic_email: string;
  internal_attendees: string;
  expected_attendance: number;
  photographer: boolean;
  emcee: boolean;
  social_media_coverage: boolean;
  press_media_release: boolean;
  artwork: string;
  equipment_logistics: string;
  additional_remarks: string;
  slt_mexco_approved: 'Yes' | 'No';
  supporting_documents: MiHubSupportingDoc[];
}

export const MIHUB_EVENT_CATEGORIES = [
  'Seminar',
  'Workshop',
  'Training',
  'Meeting',
  'Townhall',
  'Visit',
  'Ceremony',
  'Exhibition',
  'Speaking Engagement',
  'Internal Event',
  'Agreement',
  'Launching Event',
  'Others',
];

export const DEFAULT_MIHUB_FORM_URL =
  'https://mimosmy.sharepoint.com/sites/MI-HUB/_layouts/15/listforms.aspx?cid=NjI1ZjBhMmYtZDIzNC00OGQyLWI1OTItNGJlNTRiYTMxZTY3&nav=MzQ3MjgwYWMtMTJjMS00MDExLWFhNzAtNzc3NDBkOGVhYTM5';

export const MIHUB_POWER_AUTOMATE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    ticket_no: { type: 'string' },
    job_request_id: { type: 'integer' },
    ccirequest_url: { type: 'string' },
    event_title: { type: 'string' },
    description: { type: 'string' },
    venue: { type: 'string' },
    start_date: { type: 'string' },
    start_time: { type: 'string' },
    start_datetime: { type: 'string' },
    end_date: { type: 'string' },
    end_time: { type: 'string' },
    end_datetime: { type: 'string' },
    event_category: { type: 'string' },
    banner_image_url: { type: 'string' },
    requestor_name: { type: 'string' },
    requestor_email: { type: 'string' },
    pic_name: { type: 'string' },
    pic_email: { type: 'string' },
    internal_attendees: { type: 'string' },
    expected_attendance: { type: 'integer' },
    photographer: { type: 'boolean' },
    emcee: { type: 'boolean' },
    social_media_coverage: { type: 'boolean' },
    press_media_release: { type: 'boolean' },
    artwork: { type: 'string' },
    equipment_logistics: { type: 'string' },
    additional_remarks: { type: 'string' },
    slt_mexco_approved: { type: 'string' },
    supporting_documents: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          url: { type: 'string' },
        },
      },
    },
  },
};

/**
 * Normalizes flexible human time inputs ("9am", "9.30 pagi", "2:30 PM", "14:00", "9:00 AM - 5:00 PM")
 * into 24-hour "HH:mm" format for SharePoint ISO-8601 DateTime fields.
 */
export function parseTimeTo24h(raw?: string | null, fallback = '09:00'): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return fallback;

  // If a range was entered (e.g. "9:00 AM - 5:00 PM"), extract the first segment
  const firstSegment = cleaned.split(/\s*(?:-|to|hingga|sampai|–)\s*/)[0].trim();

  // Match hours, optional minutes, optional am/pm or Malay time cues
  const match = firstSegment.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|pagi|tengahari|tengah\s*hari|petang|malam)?/i);
  if (!match) return fallback;

  let hour = parseInt(match[1], 10);
  const minute = match[2] ? parseInt(match[2], 10) : 0;
  const period = (match[3] || '').toLowerCase().replace(/\./g, '').trim();

  if (isNaN(hour) || isNaN(minute) || minute > 59 || hour > 24) return fallback;

  if (period === 'pm' || period === 'petang' || period === 'malam') {
    if (hour < 12) hour += 12;
  } else if (period === 'am' || period === 'pagi') {
    if (hour === 12) hour = 0;
  } else if (period === 'tengahari' || period === 'tengah hari') {
    if (hour < 12 && hour >= 1 && hour <= 3) hour += 12;
  }

  if (hour === 24) hour = 0;

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function normalizeDateYmd(raw?: string | null, fallbackDate?: string): string {
  if (raw && typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      return trimmed.slice(0, 10);
    }
    const dmy = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
  }
  if (fallbackDate && /^\d{4}-\d{2}-\d{2}/.test(fallbackDate)) {
    return fallbackDate.slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * Formats SharePoint wall-clock DateTime as timezone-naive ISO string ("YYYY-MM-DDTHH:mm:00")
 * so SharePoint Online stores the exact 24-hour local event time without subtracting 8 hours to UTC.
 */
export function combineIsoMalaysiaDateTime(dateYmd: string, time24h: string): string {
  const safeDate = normalizeDateYmd(dateYmd);
  const safeTime = /^\d{2}:\d{2}$/.test(time24h) ? time24h : '09:00';
  return `${safeDate}T${safeTime}:00`;
}

function mapEventCategoryToMiHub(rawCategory?: string | string[] | null): string {
  const list = Array.isArray(rawCategory)
    ? rawCategory
    : typeof rawCategory === 'string'
    ? rawCategory.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  if (list.length === 0) return 'Seminar';

  const first = list[0];
  const lower = first.toLowerCase();

  if (lower.includes('seminar')) return 'Seminar';
  if (lower.includes('workshop')) return 'Workshop';
  if (lower.includes('training')) return 'Training';
  if (lower.includes('meeting')) return 'Meeting';
  if (lower.includes('visit')) return 'Visit';
  if (lower.includes('townhall')) return 'Townhall';
  if (lower.includes('exhibition')) return 'Exhibition';
  if (lower.includes('launching') || lower.includes('ceremony')) return 'Ceremony';
  if (lower.includes('speaking')) return 'Speaking Engagement';
  if (lower.includes('internal')) return 'Internal Event';
  if (lower.includes('agreement')) return 'Agreement';

  return first;
}

/**
 * Checks whether a job request is a client-submitted Corporate Event request (Single-Unit or Multi-Unit).
 * Excludes Mega Project internal sub-deliverables (#PR-...), Direct Work Tasks, Internal Jobs, Operational Duties, and Inter-Unit requests.
 */
export function isCorporateEventRequest(request: any): boolean {
  if (!request) return false;

  const ticketNo = String(request.ticket_no || '').toUpperCase();
  const clientName = String(request.client_name || '').trim();
  const addData = request.additional_data || {};

  // Exclude non-client internal / Mega Project deliverables
  if (
    ticketNo.startsWith('PR-') ||
    clientName.startsWith('Mega Project (') ||
    Boolean(addData.is_direct_task) ||
    Boolean(addData.is_self_initiated) ||
    Boolean(addData.is_internal_job) ||
    Boolean(addData.is_operational_duty) ||
    Boolean(addData.is_inter_unit)
  ) {
    return false;
  }

  const checkStr = (val?: string | null) =>
    typeof val === 'string' &&
    (val.toLowerCase().includes('corporate event') ||
      val.toLowerCase().includes('events mangement') ||
      val.toLowerCase().includes('event management'));

  if (Number(request.unit_id) === 15) return true;
  if (checkStr(request.unit)) return true;

  if (Array.isArray(addData.target_unit_ids) && addData.target_unit_ids.map(Number).includes(15)) {
    return true;
  }
  if (Array.isArray(addData.target_units) && addData.target_units.some((u: string) => checkStr(u))) {
    return true;
  }
  if (Array.isArray(addData.selected_services)) {
    const matched = addData.selected_services.some(
      (s: any) =>
        Number(s?.unit_id) === 15 ||
        Number(s?.target_unit_id) === 15 ||
        checkStr(s?.name) ||
        checkStr(s?.target_unit_name) ||
        checkStr(s?.display_label)
    );
    if (matched) return true;
  }
  if (addData.unit_assignments && typeof addData.unit_assignments === 'object') {
    const matched = Object.entries(addData.unit_assignments).some(
      ([k, v]: [string, any]) => checkStr(k) || checkStr(v?.service_name) || Number(v?.unit_id) === 15
    );
    if (matched) return true;
  }
  return false;
}

/**
 * Builds the 19-field MI-HUB SharePoint Event Request payload from a ccirequest.com JobRequest.
 */
export function buildMiHubPayload(
  request: any,
  staffDetails: any[] = [],
  attachments: any[] = [],
  origin = typeof window !== 'undefined' ? window.location.origin : 'https://ccirequest.com'
): MiHubEventPayload {
  const addData = request?.additional_data || {};
  const selectedServices: any[] = Array.isArray(addData.selected_services) ? addData.selected_services : [];

  // Locate the Corporate Event service object (for Multi-Unit or Single-Unit)
  const corpEventService = selectedServices.find(
    (s) =>
      Number(s?.unit_id) === 15 ||
      Number(s?.target_unit_id) === 15 ||
      String(s?.name || '').toLowerCase().includes('corporate event') ||
      String(s?.target_unit_name || '').toLowerCase().includes('corporate event')
  );

  const unitAssignments: Record<string, any> = addData.unit_assignments || {};
  const corpEventAssignment = Object.entries(unitAssignments).find(([k, v]: [string, any]) => {
    const kl = k.toLowerCase();
    return kl.includes('corporate event') || Number(v?.unit_id) === 15;
  })?.[1];

  // Merge Corporate Event fields from all possible locations
  const fields: Record<string, any> = {
    ...(addData.custom_fields && typeof addData.custom_fields === 'object' ? addData.custom_fields : {}),
    ...(corpEventAssignment?.custom_fields && typeof corpEventAssignment.custom_fields === 'object'
      ? corpEventAssignment.custom_fields
      : {}),
    ...(corpEventService?.fields && typeof corpEventService.fields === 'object' ? corpEventService.fields : {}),
  };

  // Also grab direct top-level Corporate Event keys if stored flat in additional_data
  const knownKeys = [
    'venue',
    'start_date',
    'time',
    'end_date',
    'end_time_',
    'event_category',
    'attendees_',
    'expected_no__of_attendees',
    'guest_category',
    'guest_origin',
    'are_you_expecting_vip_s__to_attend_this_event_',
    'if_yes_please_state_the_name_s__of_vip_s_',
    'supporting_event_equipments',
    'logistics_arrangement',
    'master_of_ceremony_needed_',
    'flow_manager_needed_',
    'is_this_event_requested_or_and_approved_by_slt_mexco_',
    'status',
  ];
  for (const key of knownKeys) {
    if (fields[key] === undefined && addData[key] !== undefined) {
      fields[key] = addData[key];
    }
  }

  // Collect all participating unit/service names for smart Multi-Unit auto-detection
  const allUnitNames: string = [
    String(request?.unit || ''),
    ...(Array.isArray(addData.target_units) ? addData.target_units.map(String) : []),
    ...Object.keys(unitAssignments),
    ...selectedServices.map((s) => `${s?.name || ''} ${s?.target_unit_name || ''} ${s?.display_label || ''}`),
  ]
    .join(' | ')
    .toLowerCase();

  const hasPhotography = allUnitNames.includes('photo') || allUnitNames.includes('video');
  const hasSocialMedia = allUnitNames.includes('social media') || allUnitNames.includes('socmed');
  const hasPressOrWriter =
    allUnitNames.includes('press') ||
    allUnitNames.includes('media release') ||
    allUnitNames.includes('public relations') ||
    allUnitNames.includes('writer');

  // Auto-extract Graphic / Digital Design scope for the Artwork field in Multi-Unit jobs
  const graphicService = selectedServices.find((s) => {
    const label = `${s?.name || ''} ${s?.target_unit_name || ''} ${s?.display_label || ''}`.toLowerCase();
    return label.includes('graphic') || label.includes('digital design') || label.includes('design');
  });
  const artworkScope = graphicService?.scope
    ? `[${graphicService.display_label || graphicService.name || 'Graphic Design'}] ${graphicService.scope}`
    : '';

  // Description: combine overall description & Corporate Event scope without duplication
  const mainDesc = String(request?.description || '').trim();
  const ceScope = String(corpEventService?.scope || corpEventAssignment?.scope || '').trim();
  const descriptionParts = [mainDesc];
  if (ceScope && ceScope !== mainDesc) {
    descriptionParts.push(`Corporate Event Scope:\n${ceScope}`);
  }
  const combinedDescription = descriptionParts.filter(Boolean).join('\n\n');

  // Dates & Times
  const startDate = normalizeDateYmd(fields.start_date, request?.start_date || request?.deadline);
  const endDate = normalizeDateYmd(fields.end_date, startDate);
  const startTime = parseTimeTo24h(fields.time, '09:00');
  const endTime = parseTimeTo24h(fields.end_time_, '17:00');

  // Equipment & Logistics
  const eqList = Array.isArray(fields.supporting_event_equipments)
    ? fields.supporting_event_equipments.join(', ')
    : String(fields.supporting_event_equipments || '').trim();
  const logList = Array.isArray(fields.logistics_arrangement)
    ? fields.logistics_arrangement.join(', ')
    : String(fields.logistics_arrangement || '').trim();
  const eqLogisticsParts = [];
  if (eqList) eqLogisticsParts.push(`Supporting Equipment: ${eqList}`);
  if (logList) eqLogisticsParts.push(`Logistics Arrangement: ${logList}`);

  // Additional Remarks
  const remarksParts: string[] = [];
  if (request?.ticket_no) remarksParts.push(`CCI Ticket Ref: #${request.ticket_no}`);
  if (fields.status) remarksParts.push(`Classification Status: ${fields.status}`);
  if (fields.attendees_) {
    const att = Array.isArray(fields.attendees_) ? fields.attendees_.join(', ') : fields.attendees_;
    remarksParts.push(`Attendees Type: ${att}`);
  }
  if (fields.guest_category) {
    const gc = Array.isArray(fields.guest_category) ? fields.guest_category.join(', ') : fields.guest_category;
    remarksParts.push(`Guest Category: ${gc}`);
  }
  if (fields.guest_origin) {
    const go = Array.isArray(fields.guest_origin) ? fields.guest_origin.join(', ') : fields.guest_origin;
    remarksParts.push(`Guest Origin: ${go}`);
  }
  if (fields.are_you_expecting_vip_s__to_attend_this_event_) {
    const vipText =
      fields.are_you_expecting_vip_s__to_attend_this_event_ === 'Yes' && fields.if_yes_please_state_the_name_s__of_vip_s_
        ? `Yes — ${fields.if_yes_please_state_the_name_s__of_vip_s_}`
        : fields.are_you_expecting_vip_s__to_attend_this_event_;
    remarksParts.push(`External VIP(s): ${vipText}`);
  }
  if (fields.flow_manager_needed_) {
    remarksParts.push(`Flow Manager Needed: ${fields.flow_manager_needed_}`);
  }
  remarksParts.push(`Source Portal: ${origin}/portal/job-requests/${request?.id}`);

  // Person In-Charge: prefer assigned Corporate Event staff if available, else fallback to requestor
  const assignedEventStaff =
    staffDetails.find((s) => String(s?.unit || '').toLowerCase().includes('event')) || staffDetails[0] || null;

  // Attachments & Banner Image
  const normalizedDocs: MiHubSupportingDoc[] = (Array.isArray(attachments) ? attachments : [])
    .filter((a) => a && (a.url || a.file_url || a.external_url || a.share_url))
    .map((a) => {
      const rawUrl = a.external_url || a.url || a.file_url || a.share_url;
      const absoluteUrl = rawUrl.startsWith('http') ? rawUrl : `${origin}${rawUrl}`;
      return {
        name: a.file_name || a.original_name || a.filename || a.label || 'Attachment',
        url: absoluteUrl,
      };
    });

  const firstImageDoc = (Array.isArray(attachments) ? attachments : []).find(
    (a) =>
      a?.file_type === 'image' ||
      String(a?.content_type || a?.mime_type || '').startsWith('image/') ||
      /\.(png|jpe?g|webp|gif)$/i.test(String(a?.file_name || a?.original_name || a?.filename || ''))
  );
  const bannerUrlRaw = firstImageDoc?.url || firstImageDoc?.file_url || firstImageDoc?.external_url || '';
  const bannerImageUrl = bannerUrlRaw
    ? bannerUrlRaw.startsWith('http')
      ? bannerUrlRaw
      : `${origin}${bannerUrlRaw}`
    : '';

  const expectedAttendance = parseInt(String(fields.expected_no__of_attendees || '0').replace(/[^0-9]/g, ''), 10) || 0;
  const sltRaw = String(fields.is_this_event_requested_or_and_approved_by_slt_mexco_ || 'No').trim();
  const sltApproved: 'Yes' | 'No' = sltRaw.toLowerCase() === 'yes' ? 'Yes' : 'No';

  return {
    ticket_no: String(request?.ticket_no || ''),
    job_request_id: Number(request?.id || 0),
    ccirequest_url: `${origin}/portal/job-requests/${request?.id}`,
    event_title: String(request?.title || '').trim(),
    description: combinedDescription,
    venue: String(fields.venue || '').trim(),
    start_date: startDate,
    start_time: startTime,
    start_datetime: combineIsoMalaysiaDateTime(startDate, startTime),
    end_date: endDate,
    end_time: endTime,
    end_datetime: combineIsoMalaysiaDateTime(endDate, endTime),
    event_category: mapEventCategoryToMiHub(fields.event_category),
    banner_image_url: bannerImageUrl,
    requestor_name: String(request?.client_name || '').trim(),
    requestor_email: String(request?.client_email || '').trim(),
    pic_name: String(assignedEventStaff?.name || request?.client_name || '').trim(),
    pic_email: String(assignedEventStaff?.email || request?.client_email || '').trim(),
    internal_attendees: '',
    expected_attendance: expectedAttendance,
    photographer: hasPhotography,
    emcee: String(fields.master_of_ceremony_needed_ || '').toLowerCase() === 'yes',
    social_media_coverage: hasSocialMedia,
    press_media_release: hasPressOrWriter,
    artwork: artworkScope,
    equipment_logistics: eqLogisticsParts.join('\n'),
    additional_remarks: remarksParts.join('\n'),
    slt_mexco_approved: sltApproved,
    supporting_documents: normalizedDocs,
  };
}
