import { useEffect, useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Search, Trash2, Plus, X, UserCheck, Calendar, CheckCircle2, ArrowLeftRight, AlertCircle, FolderKanban, Sparkles, UserPlus, ChevronDown, Sliders, MessageSquare, Camera, Briefcase, Palette, Check, Mail } from 'lucide-react';
import { OrgSelector, OrgSelection } from '../components/OrgSelector';
import { AttachmentFilePicker, PendingShareLink } from '../components/AttachmentFilePicker';
import { AiRewriteButton } from '../components/AiRewriteButton';
import { prepareAttachmentForUpload } from '../utils/imageCompressor';

export const JobRequestsList: React.FC = () => {
  const { token, user } = useAuth();
  const [searchParams] = useSearchParams();
  const [requests, setRequests] = useState<any[]>([]);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [activeTab, setActiveTab] = useState<'all' | 'current' | 'history'>('current');
  const [loading, setLoading] = useState(true);
  const [unitsList, setUnitsList] = useState<any[]>([]);
  const [selectedUnitFilter, setSelectedUnitFilter] = useState('All');
  const [newJobAttachments, setNewJobAttachments] = useState<File[]>([]);
  const [newJobLinks, setNewJobLinks] = useState<PendingShareLink[]>([]);
  const [interUnitAttachments, setInterUnitAttachments] = useState<File[]>([]);
  const [interUnitLinks, setInterUnitLinks] = useState<PendingShareLink[]>([]);

  const uploadInitialAttachments = async (
    jobId: number | string,
    files: File[],
    links: PendingShareLink[] = []
  ) => {
    if (!jobId || !token) return;
    for (const rawFile of files) {
      try {
        const prepared = await prepareAttachmentForUpload(rawFile);
        const formData = new FormData();
        formData.append('file', prepared.file, prepared.file.name);
        await fetch(`/api/job-requests/${jobId}/attachments`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
      } catch (attErr) {
        console.warn('Initial attachment upload skipped/failed:', rawFile.name, attErr);
      }
    }
    for (const lnk of links) {
      try {
        await fetch(`/api/job-requests/${jobId}/attachments/link`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(lnk),
        });
      } catch (lnkErr) {
        console.warn('Initial share link save skipped/failed:', lnk.url, lnkErr);
      }
    }
  };

  // Track opened job IDs per user to remove NEW badge once viewed
  const [openedJobIds, setOpenedJobIds] = useState<number[]>([]);

  // Re-load opened jobs from localStorage when user.id becomes available
  useEffect(() => {
    if (user?.id) {
      try {
        const stored = localStorage.getItem(`opened_jobs_${user.id}`);
        setOpenedJobIds(stored ? JSON.parse(stored) : []);
      } catch {
        setOpenedJobIds([]);
      }
    }
  }, [user?.id]);

  const markJobAsOpened = (id: number) => {
    setOpenedJobIds((prev) => {
      if (prev.includes(id)) return prev;
      const updated = [...prev, id];
      try {
        localStorage.setItem(`opened_jobs_${user?.id}`, JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });
  };

  // Create Internal Job state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [staffMembers, setStaffMembers] = useState<any[]>([]);
  const [newWorkNature, setNewWorkNature] = useState<'deliverable' | 'operational'>('deliverable');
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newClientName, setNewClientName] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newOrgSelection, setNewOrgSelection] = useState<OrgSelection>({
    company: '',
    sector: '',
    division: '',
    department: '',
  });
  const [newProject, setNewProject] = useState('');
  const [newProjectId, setNewProjectId] = useState<string>('');
  const [newStatus, setNewStatus] = useState<'staff_processing' | 'completed'>('staff_processing');
  const [newUnit, setNewUnit] = useState('');
  const [selectedStaffIds, setSelectedStaffIds] = useState<number[]>([]);
  const [newStartDate, setNewStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [newDeadline, setNewDeadline] = useState(new Date().toISOString().split('T')[0]);

  // Self-Initiated Task Modal State
  const [showSelfModal, setShowSelfModal] = useState(false);
  const [selfWorkNature, setSelfWorkNature] = useState<'deliverable' | 'operational'>('deliverable');
  const [selfTitle, setSelfTitle] = useState('');
  const [selfClientName, setSelfClientName] = useState('');
  const [selfOrgSelection, setSelfOrgSelection] = useState<OrgSelection>({
    company: '',
    sector: '',
    division: '',
    department: '',
  });
  const [selfProject, setSelfProject] = useState('');
  const [selfProjectId, setSelfProjectId] = useState<string>('');
  const [selfStartDate, setSelfStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [selfDeadline, setSelfDeadline] = useState(new Date().toISOString().split('T')[0]);
  const [selfStatus, setSelfStatus] = useState('staff_processing');
  const [selfDescription, setSelfDescription] = useState('');
  const [selfCustomFields, setSelfCustomFields] = useState<Record<string, any>>({});
  const [selfAssigneeIds, setSelfAssigneeIds] = useState<number[]>([]);
  const [submittingSelf, setSubmittingSelf] = useState(false);

  // Inter-Unit Request State (for Unit Heads)
  const [showInterUnitModal, setShowInterUnitModal] = useState(false);
  const [interUnitTitle, setInterUnitTitle] = useState('');
  const [interUnitClientName, setInterUnitClientName] = useState('');
  const [interUnitOrgSelection, setInterUnitOrgSelection] = useState<OrgSelection>({
    company: '',
    sector: '',
    division: '',
    department: '',
  });
  const [interUnitDescription, setInterUnitDescription] = useState('');
  const [interUnitTargetUnit, setInterUnitTargetUnit] = useState('');
  const [interUnitTargetUnits, setInterUnitTargetUnits] = useState<string[]>([]);
  const [interUnitPriority, setInterUnitPriority] = useState('normal');
  const [interUnitStartDate, setInterUnitStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [interUnitDeadline, setInterUnitDeadline] = useState('');
  const [interUnitOriginStaffId, setInterUnitOriginStaffId] = useState<number | ''>('');
  const [interUnitParentJobId, setInterUnitParentJobId] = useState('');
  const [interUnitProjectId, setInterUnitProjectId] = useState<string>('');
  const [interUnitSubmitting, setInterUnitSubmitting] = useState(false);
  const [interUnitError, setInterUnitError] = useState('');

  const handleOpenDirectTaskModal = () => {
    setSelfWorkNature('deliverable');
    setSelfTitle('');
    setSelfClientName('');
    setSelfOrgSelection({ company: '', sector: '', division: '', department: '' });
    setSelfProject('');
    setSelfProjectId('');
    setSelfDescription('');
    setSelfStatus('staff_processing');
    setSelfStartDate(new Date().toISOString().split('T')[0]);
    setSelfDeadline(new Date().toISOString().split('T')[0]);
    setSelfCustomFields({});
    setSelfAssigneeIds(user?.id ? [Number(user.id)] : []);
    setShowSelfModal(true);
  };

  const handleOpenInterUnitModal = () => {
    setInterUnitTitle('');
    setInterUnitClientName('');
    setInterUnitOrgSelection({ company: '', sector: '', division: '', department: '' });
    setInterUnitDescription('');
    setInterUnitTargetUnit('');
    setInterUnitTargetUnits([]);
    setInterUnitPriority('normal');
    setInterUnitStartDate(new Date().toISOString().split('T')[0]);
    setInterUnitDeadline('');
    setInterUnitOriginStaffId('');
    setInterUnitParentJobId('');
    setInterUnitProjectId('');
    setInterUnitError('');
    setShowInterUnitModal(true);
  };

  // Mega Projects List for Dropdowns
  const [megaProjectsList, setMegaProjectsList] = useState<{ id: number; code: string; title: string; status: string }[]>([]);

  // User's Unit & Custom Form Schema
  const userUnitName = (user as any)?.acting_manager_unit || user?.unit;
  const userUnitId = (user as any)?.acting_manager_unit_id || user?.unit_id;
  const myUnitObj = unitsList.find(
    (u: any) =>
      (userUnitId && Number(u.id) === Number(userUnitId)) ||
      (userUnitName && u.name?.toLowerCase().trim() === userUnitName.toLowerCase().trim())
  );
  const unitInternalFields = useMemo(() => {
    const seen = new Set<string>();
    return (myUnitObj?.form_schema || []).filter((f: any) => {
      const isEligible = f.scope === 'internal' || f.scope === 'both';
      if (!isEligible) return false;
      const key = (f.label || f.id || '').toLowerCase().trim();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [myUnitObj]);
  const userDeptId = (user as any)?.managed_department_id || user?.department_id || (user as any)?.acting_manager_department_id;
  const managedUnits: string[] = (user as any)?.managed_units || [];
  const managedUnitIds: number[] = (user as any)?.managed_unit_ids || [];

  const unitStaffList = staffMembers.filter((s: any) => {
    // 1. If Manager or Acting Manager: include all staff in their department or managed units
    if (user?.role === 'manager' || user?.is_acting_manager) {
      if (userDeptId && s.department_id && String(s.department_id) === String(userDeptId)) {
        return true;
      }
      if (managedUnits.length > 0 && s.unit && managedUnits.some((mu: string) => mu.toLowerCase().trim() === s.unit.toLowerCase().trim())) {
        return true;
      }
      if (managedUnitIds.length > 0 && s.unit_id && managedUnitIds.includes(Number(s.unit_id))) {
        return true;
      }
      return false;
    }

    // 2. Unit Head with multiple managed units
    if (managedUnits.length > 0) {
      if (s.unit && managedUnits.some((mu: string) => mu.toLowerCase().trim() === s.unit.toLowerCase().trim())) {
        return true;
      }
      if (managedUnitIds.length > 0 && s.unit_id && managedUnitIds.includes(Number(s.unit_id))) {
        return true;
      }
    }

    // 3. Regular Unit Head / Staff
    if (userUnitId && s.unit_id && Number(s.unit_id) === Number(userUnitId)) return true;
    if (userUnitName && s.unit && s.unit.toLowerCase().trim() === userUnitName.toLowerCase().trim()) return true;
    return false;
  });

  // Head Units strictly under this Manager's department (or all operational Unit Heads for Admin)
  const managerUnitHeads = useMemo(() => {
    const excludedNames = ['administrator', 'admin', 'it support', 'executive management'];
    const relevantUnits = unitsList.filter((u: any) => {
      if (!u?.name || excludedNames.includes(u.name.toLowerCase().trim())) return false;
      if (user?.role === 'admin') return true;
      if (userDeptId && u.department_id && String(u.department_id) === String(userDeptId)) return true;
      if (managedUnitIds.length > 0 && u.id && managedUnitIds.includes(Number(u.id))) return true;
      if (managedUnits.length > 0 && managedUnits.some((mu) => mu.toLowerCase().trim() === u.name.toLowerCase().trim())) return true;
      return false;
    });

    const headMap = new Map<number, { id: number; name: string; unit: string; avatar_url?: string }>();

    // Primary source: units.head_id from relevant units
    relevantUnits.forEach((u: any) => {
      const hId = Number(u.head_id);
      if (!hId || hId === Number(user?.id)) return;
      const staffMatch = staffMembers.find((s: any) => Number(s.id) === hId);
      const existing = headMap.get(hId);
      if (existing) {
        if (!existing.unit.includes(u.name)) {
          existing.unit = `${existing.unit}, ${u.name}`;
        }
      } else {
        headMap.set(hId, {
          id: hId,
          name: staffMatch?.name || u.head_name || `Head of ${u.name}`,
          unit: u.name,
          avatar_url: staffMatch?.avatar_url,
        });
      }
    });

    // Secondary fallback: unitStaffList members flagged is_unit_head
    unitStaffList.forEach((s: any) => {
      const sId = Number(s.id);
      if (!sId || sId === Number(user?.id) || !Boolean(s.is_unit_head)) return;
      if (!headMap.has(sId)) {
        headMap.set(sId, {
          id: sId,
          name: s.name,
          unit: s.unit || '',
          avatar_url: s.avatar_url,
        });
      }
    });

    return Array.from(headMap.values());
  }, [unitsList, staffMembers, unitStaffList, user, userDeptId, managedUnits, managedUnitIds]);

  // Manage Presets State
  const [showManagePresetsModal, setShowManagePresetsModal] = useState(false);
  const [presetsTab, setPresetsTab] = useState<'client' | 'project'>('client');
  const [presetClients, setPresetClients] = useState<string[]>([]);
  const [presetProjects, setPresetProjects] = useState<string[]>([]);
  const [newPresetValue, setNewPresetValue] = useState('');
  const [loadingPresets, setLoadingPresets] = useState(false);

  const fetchPresets = async () => {
    setLoadingPresets(true);
    try {
      const res = await fetch('/api/job-requests/presets', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (Array.isArray(data.clients)) setPresetClients(data.clients);
      if (Array.isArray(data.projects)) setPresetProjects(data.projects);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingPresets(false);
    }
  };

  const fetchMegaProjects = async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/projects', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.projects)) {
        setMegaProjectsList(data.projects);
      }
    } catch (err) {
      console.error('Failed to fetch mega projects list:', err);
    }
  };

  useEffect(() => {
    fetchPresets();
    fetchMegaProjects();
  }, [token]);

  useEffect(() => {
    const tab = searchParams.get('tab');
    const status = searchParams.get('status');
    if (tab === 'all') {
      setActiveTab('all');
    } else if (tab === 'history' || status === 'completed' || status === 'rejected') {
      setActiveTab('history');
    } else if (tab === 'current' || status === 'manager_approval' || status === 'staff_processing' || status === 'on_hold') {
      setActiveTab('current');
    }
  }, [searchParams]);

  const handleDeletePreset = async (type: 'client' | 'project', value: string) => {
    try {
      const res = await fetch('/api/job-requests/presets/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ type, value }),
      });
      const data = await res.json();
      if (data.success) {
        if (type === 'client') {
          setPresetClients((prev) => prev.filter((item) => item !== value));
        } else {
          setPresetProjects((prev) => prev.filter((item) => item !== value));
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddPreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetValue.trim()) return;
    try {
      const res = await fetch('/api/job-requests/presets/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ type: presetsTab, value: newPresetValue.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setNewPresetValue('');
        fetchPresets();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateSelfTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selfTitle.trim()) {
      alert('Work title is required.');
      return;
    }

    if (selfWorkNature === 'deliverable') {
      for (const field of unitInternalFields) {
        if (field.required) {
          const val = selfCustomFields[field.id];
          if (val === undefined || val === '' || (Array.isArray(val) && val.length === 0)) {
            alert(`Please complete required field: ${field.label}`);
            return;
          }
        }
      }
    }

    if (selfDeadline && selfStartDate && selfDeadline < selfStartDate) {
      alert('Dateline / Deadline cannot be earlier than Execution Date.');
      return;
    }

    setSubmittingSelf(true);
    try {
      const isOperational = selfWorkNature === 'operational';
      const payloadCustomFields = isOperational
        ? { work_nature: 'operational_duty', is_operational_duty: true }
        : { ...selfCustomFields, work_nature: 'deliverable' };

      const derivedClientName = selfOrgSelection.department
        ? selfOrgSelection.company
          ? `${selfOrgSelection.department} (${selfOrgSelection.company})`
          : selfOrgSelection.department
        : selfOrgSelection.company || '';

      const finalClientName = isOperational ? '' : (selfClientName.trim() || derivedClientName);

      const res = await fetch('/api/job-requests/self-initiated', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: selfTitle.trim(),
          description: selfDescription.trim(),
          client_name: finalClientName,
          client_company: isOperational ? null : (selfOrgSelection.company || null),
          client_sector: isOperational ? null : (selfOrgSelection.sector || null),
          client_division: isOperational ? null : (selfOrgSelection.division || null),
          client_department: isOperational ? null : (selfOrgSelection.department || null),
          applicant_organization: !isOperational && selfOrgSelection.company ? selfOrgSelection : null,
          project_name: isOperational ? '' : selfProject.trim(),
          project_id: !isOperational && selfProjectId ? Number(selfProjectId) : null,
          status: selfStatus,
          start_date: selfStartDate,
          deadline: selfDeadline || selfStartDate || null,
          custom_fields_data: payloadCustomFields,
          assigned_staff_ids: isOperational
            ? (user?.id ? [Number(user.id)] : [])
            : (selfAssigneeIds.length > 0 ? selfAssigneeIds : (user?.id ? [Number(user.id)] : [])),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setShowSelfModal(false);
        setSelfWorkNature('deliverable');
        setSelfTitle('');
        setSelfClientName('');
        setSelfOrgSelection({ company: '', sector: '', division: '', department: '' });
        setSelfProject('');
        setSelfProjectId('');
        setSelfDescription('');
        setSelfStatus('staff_processing');
        setSelfStartDate(new Date().toISOString().split('T')[0]);
        setSelfDeadline(new Date().toISOString().split('T')[0]);
        setSelfCustomFields({});
        setSelfAssigneeIds([]);
        fetchRequests();
      } else {
        alert(data.error || `Server responded with status ${res.status}. Please try again.`);
      }
    } catch (err: any) {
      console.error('Error submitting self-initiated task:', err);
      alert(err?.message || 'Network error while connecting to server.');
    } finally {
      setSubmittingSelf(false);
    }
  };

  const handleCreateInterUnitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!interUnitTitle.trim()) {
      setInterUnitError('Job title is required.');
      return;
    }
    const finalTargetUnits = interUnitTargetUnits.length > 0
      ? interUnitTargetUnits
      : (interUnitTargetUnit ? [interUnitTargetUnit] : []);

    if (finalTargetUnits.length === 0) {
      setInterUnitError('Please select at least one target unit.');
      return;
    }
    if (!interUnitOriginStaffId) {
      setInterUnitError('Please select an assigned staff member from your department / unit.');
      return;
    }
    const todayStr = new Date().toISOString().split('T')[0];
    if (interUnitDeadline && interUnitDeadline < todayStr) {
      setInterUnitError('Target deadline cannot be in the past (must be today or later).');
      return;
    }
    setInterUnitSubmitting(true);
    setInterUnitError('');
    try {
      const res = await fetch('/api/job-requests/inter-unit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: interUnitTitle.trim(),
          description: interUnitDescription.trim(),
          client_name: interUnitClientName.trim() || null,
          client_company: interUnitOrgSelection.company || null,
          client_sector: interUnitOrgSelection.sector || null,
          client_division: interUnitOrgSelection.division || null,
          client_department: interUnitOrgSelection.department || null,
          applicant_organization: interUnitOrgSelection.company ? interUnitOrgSelection : null,
          target_unit: finalTargetUnits[0],
          target_units: finalTargetUnits,
          priority: interUnitPriority,
          start_date: interUnitStartDate,
          deadline: interUnitDeadline || null,
          origin_staff_id: interUnitOriginStaffId ? Number(interUnitOriginStaffId) : null,
          parent_job_id: interUnitParentJobId ? Number(interUnitParentJobId) : null,
          project_id: interUnitProjectId ? Number(interUnitProjectId) : null,
        }),
      });

      let data: any = {};
      try {
        data = await res.json();
      } catch (jsonErr) {
        data = { error: `HTTP ${res.status}: ${res.statusText}` };
      }

      if (res.ok && data.success) {
        if (data.id && (interUnitAttachments.length > 0 || interUnitLinks.length > 0)) {
          await uploadInitialAttachments(data.id, interUnitAttachments, interUnitLinks);
        }
        setShowInterUnitModal(false);
        setInterUnitTitle('');
        setInterUnitClientName('');
        setInterUnitOrgSelection({ company: '', sector: '', division: '', department: '' });
        setInterUnitDescription('');
        setInterUnitTargetUnit('');
        setInterUnitTargetUnits([]);
        setInterUnitPriority('normal');
        setInterUnitOriginStaffId('');
        setInterUnitParentJobId('');
        setInterUnitProjectId('');
        setInterUnitDeadline('');
        setInterUnitAttachments([]);
        setInterUnitLinks([]);
        fetchRequests();
        fetchPresets();
      } else {
        setInterUnitError(data.error || `Error ${res.status}: Failed to submit request.`);
      }
    } catch (err: any) {
      console.error(err);
      setInterUnitError('Network error: ' + (err?.message || 'Unable to connect to server.'));
    } finally {
      setInterUnitSubmitting(false);
    }
  };

  const isManagerOrAdmin = user?.role === 'admin' || user?.role === 'manager' || user?.is_acting_manager;

  const fetchRequests = () => {
    setLoading(true);
    const query = new URLSearchParams();
    if (search) query.append('search', search);

    fetch(`/api/job-requests?${query.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setRequests(data);
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  const fetchUnits = () => {
    fetch('/api/admin/units', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => {
        if (res.ok) return res.json();
        return fetch('/api/public/units').then((r) => r.json());
      })
      .then((data) => {
        if (Array.isArray(data)) {
          const filtered = data.filter((u: any) => u.name !== 'Administrator');
          setUnitsList(filtered);
        }
      })
      .catch((err) => console.error(err));
  };

  const fetchTeam = () => {
    if (!token) return;
    fetch('/api/admin/team', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.staffMembers) setStaffMembers(data.staffMembers);
      })
      .catch((err) => console.error(err));
  };

  const urlSearchVal = searchParams.get('search') || '';
  useEffect(() => {
    setSearch(urlSearchVal);
  }, [urlSearchVal]);

  useEffect(() => {
    fetchRequests();
    fetchUnits();
    if (isManagerOrAdmin || user?.is_unit_head) {
      fetchTeam();
    }
  }, [token, search, user?.is_unit_head]);

  const handleOpenCreateModal = () => {
    const today = new Date().toISOString().split('T')[0];
    setNewWorkNature('deliverable');
    setNewTitle('');
    setNewDescription('');
    setNewClientName('');
    setNewClientEmail('');
    setNewOrgSelection({ company: '', sector: '', division: '', department: '' });
    setNewProject('');
    setNewProjectId('');
    setNewStatus('staff_processing');
    setNewUnit(user?.acting_manager_unit || user?.unit || (unitsList[0]?.name || 'Graphic & Web'));
    setSelectedStaffIds(user?.id ? [Number(user.id)] : []);
    setNewStartDate(today);
    setNewDeadline(today);
    setIsCreateModalOpen(true);
  };

  const handleToggleStaffSelect = (staffId: number) => {
    if (selectedStaffIds.includes(staffId)) {
      setSelectedStaffIds(selectedStaffIds.filter((id) => id !== staffId));
    } else {
      setSelectedStaffIds([...selectedStaffIds, staffId]);
    }
  };

  const handleCreateInternalJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      alert('Please enter a work title.');
      return;
    }
    const todayStr = new Date().toISOString().split('T')[0];
    if (newDeadline && newDeadline < todayStr) {
      alert('Dateline / Deadline cannot be in the past (must be today or later).');
      return;
    }
    if (newStartDate && newDeadline && newDeadline < newStartDate) {
      alert('Dateline / Deadline cannot be earlier than Execution Date.');
      return;
    }

    const isOperational = newWorkNature === 'operational';
    const derivedClientName = newOrgSelection.department
      ? newOrgSelection.company
        ? `${newOrgSelection.department} (${newOrgSelection.company})`
        : newOrgSelection.department
      : newOrgSelection.company || '';
    const finalClientName = isOperational ? '' : (newClientName.trim() || derivedClientName);

    setCreating(true);
    try {
      const res = await fetch('/api/job-requests/create-internal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: newTitle.trim(),
          description: newDescription.trim(),
          client_name: finalClientName,
          client_email: newClientEmail.trim() || user?.email || 'internal@cdi.app',
          client_company: isOperational ? null : (newOrgSelection.company || null),
          client_sector: isOperational ? null : (newOrgSelection.sector || null),
          client_division: isOperational ? null : (newOrgSelection.division || null),
          client_department: isOperational ? null : (newOrgSelection.department || null),
          applicant_organization: !isOperational && newOrgSelection.company ? newOrgSelection : null,
          project_name: isOperational ? '' : newProject.trim(),
          project_id: !isOperational && newProjectId ? Number(newProjectId) : null,
          work_nature: newWorkNature,
          status: newStatus,
          unit: newUnit || user?.acting_manager_unit || user?.unit || '',
          assigned_staff_ids: isOperational
            ? (user?.id ? [Number(user.id)] : [])
            : (selectedStaffIds.length > 0 ? selectedStaffIds : (user?.id ? [Number(user.id)] : [])),
          start_date: newStartDate || todayStr,
          deadline: newDeadline || newStartDate || todayStr,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        if (data.id && (newJobAttachments.length > 0 || newJobLinks.length > 0)) {
          await uploadInitialAttachments(data.id, newJobAttachments, newJobLinks);
        }
        setNewJobAttachments([]);
        setNewJobLinks([]);
        setIsCreateModalOpen(false);
        fetchRequests();
        fetchPresets();
      } else {
        alert(data.error || 'Failed to create internal job.');
      }
    } catch (err) {
      console.error(err);
      alert('An error occurred while creating internal job.');
    } finally {
      setCreating(false);
    }
  };

  const currentJobs = requests.filter((r) => r.status !== 'completed' && r.status !== 'rejected');
  const historyJobs = requests.filter((r) => r.status === 'completed' || r.status === 'rejected');

  const fallbackUnits = Array.from(new Set(requests.map((r) => r.unit).filter(Boolean)));
  const finalUnitsList = unitsList.length > 0
    ? unitsList.map(u => ({ id: u.id, name: u.name }))
    : fallbackUnits.map((name, index) => ({ id: index + 100, name }));

  let displayedRequests = activeTab === 'all' ? requests : (activeTab === 'current' ? currentJobs : historyJobs);

  const urlStatus = searchParams.get('status');
  if (urlStatus && urlStatus !== 'all') {
    if (urlStatus === 'unit_head_review') {
      const myUnitNamesLower = new Set<string>(
        [user?.unit, ...managedUnits].filter(Boolean).map((u) => String(u).toLowerCase().trim())
      );
      const myUnitIdsSet = new Set<number>(
        [user?.unit_id, ...managedUnitIds].filter(Boolean).map((id) => Number(id))
      );
      displayedRequests = displayedRequests.filter((r) => {
        if (['completed', 'cancelled', 'rejected'].includes(r.status)) return false;
        const ad = r.additional_data || {};
        const isInter = Boolean(r.ticket_no?.startsWith('IU') || ad.is_inter_unit);
        if (Array.isArray(ad.assistance_requests) && ad.assistance_requests.some((ar: any) => ar?.status === 'pending' && myUnitNamesLower.has(String(ar?.target_unit || '').toLowerCase().trim()))) {
          return true;
        }
        if (ad.unit_assignments && typeof ad.unit_assignments === 'object' && Object.keys(ad.unit_assignments).length > 0) {
          for (const [uName, uMetaRaw] of Object.entries(ad.unit_assignments)) {
            const uMeta: any = uMetaRaw || {};
            const matches = myUnitNamesLower.has(uName.toLowerCase().trim()) || (uMeta.unit_id && myUnitIdsSet.has(Number(uMeta.unit_id)));
            if (!matches) continue;
            const staffArr = Array.isArray(uMeta.assigned_staff_ids) ? uMeta.assigned_staff_ids.filter(Boolean) : [];
            const alreadyAssigned = uMeta.status === 'accepted' || staffArr.length > 0;
            const readyForHU = isInter || uMeta.manager_approved === true || uMeta.routing_target === 'head_unit';
            if (!alreadyAssigned && readyForHU) return true;
          }
          return false;
        }
        if (r.status === 'manager_approval') {
          const stepL = String(r.current_step_name || '').toLowerCase();
          const isDirectHU = ad.routing_target === 'head_unit' || stepL.includes('unit head') || stepL.includes('head unit');
          const hasStaff = Boolean(r.assigned_staff_ids && String(r.assigned_staff_ids).trim().length > 0);
          return (isDirectHU || isInter) && !hasStaff;
        }
        return false;
      });
    } else if (urlStatus === 'pending' || urlStatus === 'manager_approval') {
      displayedRequests = displayedRequests.filter((r) => {
        if (r.status !== 'manager_approval' && r.status !== 'pending') return false;
        const ad = r.additional_data || {};
        const isInter = Boolean(r.ticket_no?.startsWith('IU') || ad.is_inter_unit);
        if (isInter) return false;
        if (ad.unit_assignments && typeof ad.unit_assignments === 'object' && Object.keys(ad.unit_assignments).length > 0) {
          return Object.values(ad.unit_assignments).some((uMeta: any) => (uMeta?.routing_target || 'manager') === 'manager' && !uMeta?.manager_approved && uMeta?.status !== 'accepted');
        }
        const stepL = String(r.current_step_name || '').toLowerCase();
        const isDirectHU = ad.routing_target === 'head_unit' || stepL.includes('unit head') || stepL.includes('head unit');
        return !isDirectHU;
      });
    } else if (urlStatus === 'processing' || urlStatus === 'staff_processing') {
      displayedRequests = displayedRequests.filter((r) => r.status === 'staff_processing');
    } else if (urlStatus === 'completed') {
      displayedRequests = displayedRequests.filter((r) => r.status === 'completed');
    } else {
      displayedRequests = displayedRequests.filter((r) => r.status === urlStatus);
    }
  }

  if (selectedUnitFilter !== 'All') {
    displayedRequests = displayedRequests.filter((r) => {
      const unitObj = finalUnitsList.find(u => u.name === selectedUnitFilter);
      return r.unit === selectedUnitFilter || (unitObj && r.unit_id === unitObj.id);
    });
  }

  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this job request?')) return;
    try {
      const res = await fetch(`/api/job-requests/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        fetchRequests();
      } else {
        alert(data.error || 'Failed to delete job request.');
      }
    } catch (err: any) {
      console.error(err);
      alert(`Error deleting job request: ${err?.message || err}`);
    }
  };

  const isInterUnitJob = (req: any) => {
    if (!req) return false;
    if (req.ticket_no && String(req.ticket_no).startsWith('IU')) return true;
    if (req.request_type === 'inter_unit') return true;
    if (req.additional_data) {
      if (typeof req.additional_data === 'object' && req.additional_data.is_inter_unit) return true;
      if (typeof req.additional_data === 'string' && req.additional_data.includes('is_inter_unit')) {
        try {
          const parsed = JSON.parse(req.additional_data);
          if (parsed.is_inter_unit) return true;
        } catch {}
      }
    }
    return false;
  };

  const renderStatusBadge = (status: string, stepName?: string, isInterUnit?: boolean, req?: any) => {
    if (status === 'completed') {
      return <span className="inline-flex items-center justify-center whitespace-nowrap bg-emerald-500 text-white font-extrabold uppercase rounded-full px-4 py-1.5 text-[10px] tracking-wider shadow-sm">COMPLETED</span>;
    }
    if (status === 'rejected') {
      return <span className="inline-flex items-center justify-center whitespace-nowrap bg-rose-500 text-white font-extrabold uppercase rounded-full px-4 py-1.5 text-[10px] tracking-wider shadow-sm">REJECTED</span>;
    }
    if (status === 'manager_approval') {
      if (isInterUnit) {
        return <span className="inline-flex items-center justify-center whitespace-nowrap bg-teal-600 text-white font-extrabold uppercase rounded-full px-4 py-1.5 text-[10px] tracking-wider shadow-sm">HEAD UNIT APPROVAL</span>;
      }
      if (stepName?.includes('Unit Head') || stepName?.includes('Head Unit')) {
        return <span className="inline-flex items-center justify-center whitespace-nowrap bg-teal-600 text-white font-extrabold uppercase rounded-full px-4 py-1.5 text-[10px] tracking-wider shadow-sm">UNIT HEAD REVIEW</span>;
      }

      // Check if viewing user is a Staff assigned in an already-active unit (e.g. Zainal in Events Mangements)
      if (user && req?.additional_data?.unit_assignments) {
        const myAssignedUnit = Object.entries(req.additional_data.unit_assignments).find(([_, uMeta]: [string, any]) => {
          const staffIds = Array.isArray(uMeta?.assigned_staff_ids)
            ? uMeta.assigned_staff_ids.map(Number)
            : (typeof uMeta?.assigned_staff_ids === 'string'
                ? uMeta.assigned_staff_ids.split(',').map((id: string) => Number(id.trim()))
                : []);
          return staffIds.includes(Number(user.id));
        });

        if (myAssignedUnit) {
          const isMyUnitActive = myAssignedUnit[1]?.status === 'accepted' || myAssignedUnit[1]?.manager_approved === true || myAssignedUnit[1]?.routing_target === 'head_unit';
          if (isMyUnitActive) {
            return <span className="inline-flex items-center justify-center whitespace-nowrap bg-purple-600 text-white font-extrabold uppercase rounded-full px-4 py-1.5 text-[10px] tracking-wider shadow-sm">STAFF PROCESSING</span>;
          }
        }
      }

      // Check if viewing user is a Head of Unit whose unit has already been assigned (e.g. Lau)
      if (user?.is_unit_head && req?.additional_data?.unit_assignments) {
        const myUnits = Object.entries(req.additional_data.unit_assignments).filter(([uName, _]: [string, any]) => {
          return (user.unit && user.unit.toLowerCase().trim() === uName.toLowerCase().trim()) ||
            ((user as any).managed_units && (user as any).managed_units.some((mu: string) => mu.toLowerCase().trim() === uName.toLowerCase().trim()));
        });
        const myUnitsAssigned = myUnits.length > 0 && myUnits.every(([_, uMeta]: [string, any]) => {
          return uMeta.status === 'accepted' || (Array.isArray(uMeta.assigned_staff_ids) && uMeta.assigned_staff_ids.length > 0);
        });
        if (myUnitsAssigned) {
          return <span className="inline-flex items-center justify-center whitespace-nowrap bg-teal-600 text-white font-extrabold uppercase rounded-full px-4 py-1.5 text-[10px] tracking-wider shadow-sm">TEAM ASSIGNED</span>;
        }
      }

      // Check if viewing user is a Manager whose department units have already been approved
      if (req?.additional_data?.unit_assignments && user) {
        const userDeptId = (user as any).managed_department_id || user.department_id;
        const myUnits = Object.entries(req.additional_data.unit_assignments).filter(([uName, uMeta]: [string, any]) => {
          const belongsToMyDept = (userDeptId && Number(uMeta?.department_id) === Number(userDeptId)) ||
            (user.acting_manager_unit && user.acting_manager_unit.toLowerCase().trim() === uName.toLowerCase().trim()) ||
            (user.unit && user.unit.toLowerCase().trim() === uName.toLowerCase().trim());
          return belongsToMyDept;
        });
        const myUnitsApproved = myUnits.length > 0 && myUnits.every(([_, uMeta]: [string, any]) => uMeta.manager_approved === true || uMeta.status === 'accepted');
        if (myUnitsApproved) {
          return <span className="inline-flex items-center justify-center whitespace-nowrap bg-teal-600 text-white font-extrabold uppercase rounded-full px-4 py-1.5 text-[10px] tracking-wider shadow-sm">UNIT HEAD REVIEW</span>;
        }
      }

      // Check for Multi-Unit with partial approvals
      if (req?.additional_data?.unit_assignments) {
        const units = Object.values(req.additional_data.unit_assignments) as any[];
        const hasSomeApproved = units.some((u: any) => u.status === 'accepted' || u.manager_approved === true || u.routing_target === 'head_unit');
        const hasPendingManager = units.some((u: any) => (u.routing_target || 'manager') === 'manager' && !u.manager_approved && u.status !== 'accepted');
        if (hasSomeApproved && hasPendingManager) {
          return <span className="inline-flex items-center justify-center whitespace-nowrap bg-amber-500 text-white font-extrabold uppercase rounded-full px-4 py-1.5 text-[10px] tracking-wider shadow-sm">PARTIAL APPROVAL</span>;
        }
      }

      return <span className="inline-flex items-center justify-center whitespace-nowrap bg-amber-400 text-amber-950 border border-amber-500/60 font-black uppercase rounded-full px-4 py-1.5 text-[10px] tracking-wider shadow-sm shadow-amber-400/25">MANAGER APPROVAL</span>;
    }
    if (status === 'on_hold') {
      return <span className="inline-flex items-center justify-center whitespace-nowrap bg-orange-500 text-white font-extrabold uppercase rounded-full px-4 py-1.5 text-[10px] tracking-wider shadow-sm">PENDING / ON HOLD</span>;
    }
    if (status === 'cancelled') {
      return <span className="inline-flex items-center justify-center whitespace-nowrap bg-slate-700 text-white font-extrabold uppercase rounded-full px-4 py-1.5 text-[10px] tracking-wider shadow-sm">CANCELLED</span>;
    }
    return <span className="inline-flex items-center justify-center whitespace-nowrap bg-purple-600 text-white font-extrabold uppercase rounded-full px-4 py-1.5 text-[10px] tracking-wider shadow-sm">STAFF PROCESSING</span>;
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return null;
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  const activeManagerUnit = user?.acting_manager_unit || user?.unit;
  const filteredStaffMembers = user?.role === 'admin'
    ? staffMembers.filter(s => !newUnit || s.unit === newUnit)
    : staffMembers.filter(s => s.unit === activeManagerUnit);

  return (
    <div className="space-y-6 antialiased">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="bg-slate-100/80 p-1.5 rounded-2xl flex items-center gap-1.5 border border-slate-200/60 shadow-inner w-fit">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-5 py-2.5 rounded-xl text-xs font-black tracking-wider uppercase transition-all duration-200 ${
              activeTab === 'all'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            ALL JOBS ({requests.length})
          </button>
          <button
            onClick={() => setActiveTab('current')}
            className={`px-5 py-2.5 rounded-xl text-xs font-black tracking-wider uppercase transition-all duration-200 ${
              activeTab === 'current'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            CURRENT JOBS ({currentJobs.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-5 py-2.5 rounded-xl text-xs font-black tracking-wider uppercase transition-all duration-200 ${
              activeTab === 'history'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            HISTORY ({historyJobs.length})
          </button>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          {/* Action Buttons: Split Button for Unit Heads and Managers/Admins */}
          {user?.is_unit_head ? (
            /* Split Button for Unit Heads: 1-click Add Task + Dropdown for Inter-Unit */
            <div className="join shadow-md shadow-purple-500/20 shrink-0">
              <button
                type="button"
                onClick={handleOpenDirectTaskModal}
                className="btn join-item bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs h-11 border-none px-4 gap-2 normal-case"
                title="Log direct task for your unit"
              >
                <Plus className="w-4 h-4" />
                <span>Add Task</span>
              </button>
              <div className="dropdown dropdown-end join-item">
                <button
                  tabIndex={0}
                  type="button"
                  className="btn join-item bg-purple-700 hover:bg-purple-800 text-white border-none h-11 px-2.5"
                  title="More actions"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
                <ul
                  tabIndex={0}
                  className="dropdown-content z-50 menu p-2 shadow-2xl bg-white rounded-2xl w-60 border border-slate-100 text-xs mt-1"
                >
                  <li>
                    <button
                      type="button"
                      onClick={handleOpenInterUnitModal}
                      className="font-bold py-2.5 text-indigo-700 hover:text-indigo-900 hover:bg-indigo-50 rounded-xl flex items-center gap-2.5"
                    >
                      <ArrowLeftRight className="w-4 h-4 text-indigo-600 shrink-0" />
                      <div className="text-left">
                        <div className="font-extrabold text-xs">Inter-Unit Request</div>
                        <div className="text-[10px] text-slate-400 font-medium">Request job from another unit</div>
                      </div>
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          ) : user?.role === 'staff' ? (
            /* Single Button for regular Staff */
            <button
              type="button"
              onClick={handleOpenDirectTaskModal}
              className="btn bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs rounded-2xl px-5 h-11 border-none shadow-md shadow-purple-500/25 flex items-center gap-2 shrink-0 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Add My Task</span>
            </button>
          ) : isManagerOrAdmin ? (
            /* Split Button for Manager & Admin */
            <div className="join shadow-md shadow-blue-500/20 shrink-0">
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="btn join-item bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs h-11 border-none px-5 gap-2 normal-case"
              >
                <Plus className="w-4 h-4" />
                <span>Create Internal Job</span>
              </button>
              <div className="dropdown dropdown-end join-item">
                <button
                  tabIndex={0}
                  type="button"
                  className="btn join-item bg-blue-700 hover:bg-blue-800 text-white border-none h-11 px-2.5"
                  title="More actions"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
                <ul
                  tabIndex={0}
                  className="dropdown-content z-50 menu p-2 shadow-2xl bg-white rounded-2xl w-60 border border-slate-100 text-xs mt-1"
                >
                  <li>
                    <button
                      type="button"
                      onClick={handleOpenInterUnitModal}
                      className="font-bold py-2.5 text-indigo-700 hover:text-indigo-900 hover:bg-indigo-50 rounded-xl flex items-center gap-2.5"
                    >
                      <ArrowLeftRight className="w-4 h-4 text-indigo-600 shrink-0" />
                      <div className="text-left">
                        <div className="font-extrabold text-xs">Inter-Unit Request</div>
                        <div className="text-[10px] text-slate-400 font-medium">Request job from another unit</div>
                      </div>
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          ) : null}

          <div className="relative w-full md:w-72">
            <input
              type="text"
              placeholder="Search ID, Ticket, Client or Da..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input input-bordered w-full h-11 bg-white border-slate-200 pl-10 rounded-2xl text-xs font-medium focus:bg-white focus:border-indigo-600 shadow-sm"
            />
            <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
          </div>
        </div>
      </div>

      {/* Pending Cross-Unit Assistance Requests Alert Banner */}
      {(() => {
        const pendingAssistanceJobs = requests.filter((r) => {
          const astList = Array.isArray(r.additional_data?.assistance_requests)
            ? r.additional_data.assistance_requests
            : [];
          return astList.some((ast: any) => {
            if (ast.status !== 'pending') return false;
            // Managers and Directors are not tasked with reviewing assistance requests (strictly between Unit Heads)
            if (user?.role === 'manager' || user?.is_acting_manager || user?.role === 'director') return false;
            if (user?.role === 'admin') return true;
            if (ast.head_id && Number(user?.id) === Number(ast.head_id)) return true;
            if (user?.is_unit_head && user?.unit && user.unit.toLowerCase().trim() === ast.target_unit?.toLowerCase().trim()) return true;
            return false;
          });
        });

        if (pendingAssistanceJobs.length === 0) return null;

        return (
          <div className="bg-gradient-to-r from-amber-500 via-indigo-600 to-blue-600 rounded-3xl p-5 text-white shadow-xl shadow-indigo-500/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-in fade-in duration-300">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider">
                    Cross-Unit Assistance Action Required
                  </span>
                  <span className="bg-white/25 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                    {pendingAssistanceJobs.length} Pending
                  </span>
                </div>
                <p className="text-xs text-white/90 font-medium mt-0.5">
                  Another unit has requested assistance from your unit. Please review and assign staff.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {pendingAssistanceJobs.map((j) => (
                <Link
                  key={j.id}
                  to={`/portal/job-requests/${j.id}`}
                  className="btn btn-sm bg-white text-indigo-700 hover:bg-slate-100 border-none font-extrabold text-xs rounded-xl shadow-md gap-1.5 px-4"
                >
                  <UserPlus className="w-3.5 h-3.5" /> Review #{j.ticket_no}
                </Link>
              ))}
            </div>
          </div>
        );
      })()}

      {urlStatus && (
        <div className={`rounded-2xl px-4 py-2.5 flex items-center justify-between text-xs font-bold border ${
          urlStatus === 'manager_approval' || urlStatus === 'pending'
            ? 'bg-amber-50 border-amber-300 text-amber-950'
            : urlStatus === 'unit_head_review'
            ? 'bg-teal-50 border-teal-300 text-teal-950'
            : urlStatus === 'staff_processing'
            ? 'bg-purple-50 border-purple-200 text-purple-900'
            : urlStatus === 'completed'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : urlStatus === 'on_hold'
            ? 'bg-orange-50 border-orange-200 text-orange-900'
            : 'bg-indigo-50 border-indigo-200 text-indigo-900'
        }`}>
          <span className="flex items-center gap-2">
            <span>Filtered by Status:</span>
            <span className={`font-black px-2.5 py-0.5 rounded-lg uppercase tracking-wider text-[10px] ${
              urlStatus === 'manager_approval' || urlStatus === 'pending'
                ? 'bg-amber-400 text-amber-950 border border-amber-500/50'
                : urlStatus === 'unit_head_review'
                ? 'bg-teal-600 text-white'
                : urlStatus === 'staff_processing'
                ? 'bg-purple-600 text-white'
                : urlStatus === 'completed'
                ? 'bg-emerald-500 text-white'
                : urlStatus === 'on_hold'
                ? 'bg-orange-500 text-white'
                : 'bg-indigo-600 text-white'
            }`}>
              {urlStatus === 'pending' ? 'MANAGER APPROVAL' : urlStatus.replace(/_/g, ' ')}
            </span>
          </span>
          <Link
            to="/portal/job-requests"
            className={`font-extrabold flex items-center gap-1 hover:underline ${
              urlStatus === 'manager_approval' || urlStatus === 'pending'
                ? 'text-amber-900 hover:text-amber-950'
                : urlStatus === 'unit_head_review'
                ? 'text-teal-800 hover:text-teal-950'
                : urlStatus === 'staff_processing'
                ? 'text-purple-700 hover:text-purple-900'
                : urlStatus === 'completed'
                ? 'text-emerald-700 hover:text-emerald-900'
                : urlStatus === 'on_hold'
                ? 'text-orange-700 hover:text-orange-900'
                : 'text-indigo-600 hover:text-indigo-800'
            }`}
          >
            ✕ Clear Status Filter
          </Link>
        </div>
      )}

      {user?.role === 'admin' && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3">
          <button
            onClick={() => setSelectedUnitFilter('All')}
            className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all duration-200 flex items-center gap-2 ${
              selectedUnitFilter === 'All'
                ? 'bg-slate-900 text-white shadow-md shadow-slate-900/10'
                : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200/60 shadow-sm'
            }`}
          >
            <span>ALL UNITS</span>
            <span className={`inline-flex items-center justify-center px-2 py-0.5 text-[9px] font-black rounded-lg ${
              selectedUnitFilter === 'All' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
            }`}>
              {(activeTab === 'all' ? requests : (activeTab === 'current' ? currentJobs : historyJobs)).length}
            </span>
          </button>

          {finalUnitsList.map((unit) => {
            const count = (activeTab === 'all' ? requests : (activeTab === 'current' ? currentJobs : historyJobs)).filter(
              (r) => r.unit === unit.name || r.unit_id === unit.id
            ).length;

            return (
              <button
                key={unit.id}
                onClick={() => setSelectedUnitFilter(unit.name)}
                className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all duration-200 flex items-center gap-2 ${
                  selectedUnitFilter === unit.name
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                    : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200/60 shadow-sm'
                }`}
              >
                <span className="uppercase">{unit.name}</span>
                <span className={`inline-flex items-center justify-center px-2 py-0.5 text-[9px] font-black rounded-lg ${
                  selectedUnitFilter === unit.name ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/50 p-6 md:p-8 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table w-full border-separate border-spacing-y-3">
            <thead>
              <tr className="text-slate-400 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-100">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">CLIENT</th>
                <th className="py-3 px-4">CURRENT STATUS</th>
                {user?.role !== 'client' && <th className="py-3 px-4">ASSIGNED TO</th>}
                <th className="py-3 px-4">TIMELINE</th>
                <th className="py-3 px-4">PROGRESS</th>
                <th className="py-3 px-4 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={user?.role === 'client' ? 6 : 7} className="text-center py-12">
                    <span className="loading loading-spinner loading-md text-indigo-600"></span>
                  </td>
                </tr>
              ) : displayedRequests.length === 0 ? (
                <tr>
                  <td colSpan={user?.role === 'client' ? 6 : 7} className="text-center py-12 text-sm text-slate-400 font-semibold">
                    No job requests found in {activeTab === 'all' ? 'All Jobs' : activeTab === 'current' ? 'Current Jobs' : 'History'}.
                  </td>
                </tr>
              ) : (
                displayedRequests.map((req) => {
                  const totalTasks = req.total_staff || 0;
                  const completedTasks = req.completed_staff || 0;
                  const percent = req.status === 'completed' ? 100 : totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
                  const isUnopenedAssignedToMe = user?.role === 'staff' && (req.status === 'staff_processing' || req.status === 'manager_approval') && req.assigned_staff_ids?.split(',').map((id: string) => Number(id.trim())).includes(Number(user?.id)) && !openedJobIds.includes(req.id);

                  return (
                    <tr key={req.id} className={`transition-colors border-b border-slate-100 ${isUnopenedAssignedToMe ? 'bg-purple-50/50 hover:bg-purple-50/80 border-l-4 border-l-purple-600' : 'hover:bg-slate-50/80'}`}>
                      <td className="py-4 px-4 align-top">
                        <div className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                          <span>#{req.id}</span>
                          {isUnopenedAssignedToMe && (
                            <span className="badge bg-purple-600 border-none text-white font-black text-[9px] uppercase tracking-widest px-2 py-0.5 animate-pulse shadow-sm shadow-purple-500/30">
                              NEW
                            </span>
                          )}
                          {req.ticket_no?.startsWith('SELF') && (
                            <span
                              title="Direct Staff Task Entry"
                              className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-purple-100 text-purple-700 border border-purple-200/80 shadow-sm shrink-0"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                            </span>
                          )}
                          {(req.ticket_no?.startsWith('IU') || req.additional_data?.is_inter_unit) && (
                            <span
                              title="Inter-Unit Job Request"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-black shrink-0"
                            >
                              <ArrowLeftRight className="w-3 h-3 text-indigo-600" />
                              <span>INTER-UNIT</span>
                            </span>
                          )}
                          {req.project_id && (
                            <Link
                              to={`/portal/projects/${req.project_id}`}
                              title="Part of a Mega Project"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-[10px] font-black shrink-0 transition-colors"
                            >
                              <FolderKanban className="w-3 h-3 text-purple-600" />
                              <span>MEGA PROJECT</span>
                            </Link>
                          )}
                          {req.additional_data?.service_name && (
                            <span
                              title={`Custom Client Service: ${req.additional_data.service_name}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-black shrink-0"
                            >
                              <Camera className="w-3 h-3 text-purple-600" />
                              <span>{req.additional_data.service_name.toUpperCase()}</span>
                            </span>
                          )}
                        </div>
                        <Link
                          to={`/portal/job-requests/${req.id}`}
                          onClick={() => markJobAsOpened(req.id)}
                          className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                        >
                          {req.ticket_no}
                        </Link>
                      </td>
                      <td className="py-4 px-4 align-top">
                        <div className="font-bold text-slate-900 text-sm">{req.title}</div>
                        <div className="text-xs text-slate-400 font-medium mt-0.5">
                          {req.additional_data?.is_inter_unit || req.ticket_no?.startsWith('IU') ? (
                            <span className="text-indigo-600 font-bold flex items-center gap-1 flex-wrap">
                              <span>From: {req.additional_data?.requester_name || req.client_name} ({req.additional_data?.requester_unit || 'Unit'})</span>
                              <span>&rarr;</span>
                              <span className="text-slate-800 font-black">{req.unit}</span>
                            </span>
                          ) : (
                            <>{req.client_name} <span className="mx-1">•</span> {req.client_email}</>
                          )}
                        </div>
                        {/* Handoff Turn indicator for Inter-Unit jobs actively in progress */}
                        {(req.additional_data?.is_inter_unit || req.ticket_no?.startsWith("IU")) && req.status === 'staff_processing' && (
                          <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                            {(() => {
                              const handoff = req.additional_data?.handoff;
                              const originStaffId = req.additional_data?.origin_staff_id;
                              const originStaffName = req.additional_data?.origin_staff_name || req.additional_data?.requester_name;
                              const originStaffUnit = req.additional_data?.requester_unit || "Origin Unit";

                              const holderId = handoff?.current_holder_id
                                ? Number(handoff.current_holder_id)
                                : (originStaffId ? Number(originStaffId) : null);
                              const holderName = handoff?.current_holder_name || originStaffName || "Origin Staff";
                              const holderUnit = handoff?.current_holder_unit || originStaffUnit;

                              if (holderId && Number(user?.id) === holderId) {
                                return (
                                  <>
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-black animate-pulse">
                                      <span>⚡ YOUR ACTION REQUIRED</span>
                                      {handoff?.last_action === "REVISION_REQUESTED" && (
                                        <span className="bg-emerald-600 text-white text-[9px] px-1 rounded">Revision</span>
                                      )}
                                      {(!handoff || handoff?.last_action === "INITIAL_DRAFTING") && (
                                        <span className="bg-emerald-600 text-white text-[9px] px-1 rounded">Drafting</span>
                                      )}
                                    </span>
                                    {handoff?.last_note && (
                                      <span
                                        className="inline-flex items-center gap-1 text-[10px] text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200 font-semibold truncate max-w-xs"
                                        title={`Message from ${handoff.last_actor_name || 'Collaborator'}: "${handoff.last_note}"`}
                                      >
                                        <MessageSquare className="w-3 h-3 text-emerald-600 shrink-0" />
                                        <span className="font-extrabold text-emerald-950">
                                          {handoff.last_actor_name ? `${handoff.last_actor_name}:` : 'Note:'}
                                        </span>
                                        <span className="italic truncate font-medium">"{handoff.last_note}"</span>
                                      </span>
                                    )}
                                  </>
                                );
                              }

                              if (holderId) {
                                return (
                                  <>
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold">
                                      <span>🤝 IN COLLABORATION ({holderName} - {holderUnit})</span>
                                    </span>
                                    {handoff?.last_note && (
                                      <span className="text-[10px] text-slate-400 italic truncate max-w-xs" title={handoff.last_note}>
                                        "{handoff.last_note}"
                                      </span>
                                    )}
                                  </>
                                );
                              }

                              return null;
                            })()}
                          </div>
                        )}

                        {/* Cross-Unit Assistance Pending Indicator */}
                        {(() => {
                          const astList = Array.isArray(req.additional_data?.assistance_requests)
                            ? req.additional_data.assistance_requests
                            : [];
                          const pendingAst = astList.find((ast: any) => ast.status === 'pending');
                          if (!pendingAst) return null;

                          const isForMe = Boolean(
                            !(user?.role === 'manager' || user?.is_acting_manager || user?.role === 'director') && (
                              user?.role === 'admin' ||
                              (pendingAst.head_id && Number(user?.id) === Number(pendingAst.head_id)) ||
                              (user?.is_unit_head && user?.unit && user.unit.toLowerCase().trim() === pendingAst.target_unit?.toLowerCase().trim())
                            )
                          );

                          return (
                            <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                                isForMe
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300 animate-pulse'
                                  : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${isForMe ? 'bg-amber-500' : 'bg-slate-400'}`} />
                                <span>Assistance Requested: {pendingAst.target_unit} Unit</span>
                                {isForMe && <span className="bg-amber-600 text-white text-[9px] px-1 rounded font-extrabold">Action Required</span>}
                              </span>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-4 px-4 align-top">
                        {renderStatusBadge(req.status, req.current_step_name, isInterUnitJob(req), req)}
                      </td>
                      {user?.role !== 'client' && (
                        <td className="py-4 px-4 align-top text-xs font-semibold text-slate-700">
                          {req.assigned_staff && req.assigned_staff.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {req.assigned_staff.map((s: any, i: number) => (
                                <span key={s.id} className="inline-flex items-center gap-1 font-bold">
                                  {s.is_done ? (
                                    <span className="text-emerald-500 font-extrabold" title="Completed">✓</span>
                                  ) : (
                                    <span className="text-slate-300 font-extrabold" title="Pending">○</span>
                                  )}
                                  <span className={s.is_done ? 'text-slate-700' : 'text-slate-400 font-medium'}>{s.name}</span>
                                  {i < req.assigned_staff.length - 1 && <span className="text-slate-300">,</span>}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic">No staff assigned</span>
                          )}
                        </td>
                      )}
                      <td className="py-4 px-4 align-top text-xs">
                        {req.start_date || req.deadline ? (
                          <div>
                            {req.start_date && (
                              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                START: {formatDate(req.start_date)}
                              </div>
                            )}
                            {req.deadline && (() => {
                              const cleanDate = String(req.deadline).split('T')[0];
                              const parts = cleanDate.split('-').map(Number);
                              const endDate =
                                parts.length === 3 && !parts.some(isNaN)
                                  ? new Date(parts[0], parts[1] - 1, parts[2])
                                  : new Date(req.deadline);
                              const now = new Date();
                              const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                              const diffDays = isNaN(endDate.getTime())
                                ? null
                                : Math.round((endDate.getTime() - today.getTime()) / 86400000);

                              let colorClass = 'text-slate-800';
                              let badge: { text: string; cls: string } | null = null;

                              if (req.status === 'completed') {
                                colorClass = 'text-emerald-600';
                              } else if (req.status === 'cancelled' || req.status === 'rejected') {
                                colorClass = 'text-slate-400';
                              } else if (diffDays !== null) {
                                if (diffDays < 0) {
                                  colorClass = 'text-rose-600';
                                  badge = { text: 'OVERDUE', cls: 'bg-rose-100 text-rose-700' };
                                } else if (diffDays === 0) {
                                  colorClass = 'text-amber-600';
                                  badge = { text: 'DUE TODAY', cls: 'bg-amber-100 text-amber-800' };
                                } else if (diffDays <= 3) {
                                  colorClass = 'text-amber-600';
                                }
                              }

                              return (
                                <div className="mt-0.5 space-y-1">
                                  <div className={`text-xs font-extrabold ${colorClass}`}>
                                    Due: {formatDate(req.deadline)}
                                  </div>
                                  {badge && (
                                    <span className={`inline-block px-1.5 py-0.5 rounded-md text-[9px] font-black tracking-wider ${badge.cls}`}>
                                      {badge.text}
                                    </span>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        ) : (
                          <span className="text-slate-300 font-bold uppercase text-[10px] tracking-wider italic">
                            NOT SCHEDULED
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-4 align-top text-xs w-36">
                        <div className="font-extrabold text-slate-700 text-[11px] mb-1">{percent}%</div>
                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-2 rounded-full transition-all duration-300 ${
                              percent === 100 ? 'bg-emerald-500' : 'bg-blue-600'
                            }`}
                            style={{ width: `${percent}%` }}
                          ></div>
                        </div>
                      </td>
                      <td className="py-4 px-4 align-top text-right">
                        <div className="flex items-center justify-end gap-3">
                          <Link
                            to={`/portal/job-requests/${req.id}`}
                            onClick={() => markJobAsOpened(req.id)}
                            className="text-indigo-600 hover:text-indigo-800 font-black text-xs uppercase tracking-wider hover:underline"
                          >
                            VIEW DETAILS
                          </Link>
                          {user?.role === 'admin' && (
                            <button
                              onClick={() => handleDelete(req.id)}
                              className="text-rose-400 hover:text-rose-600 p-1"
                              title="Delete Request"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isCreateModalOpen && (
        <div className="fixed inset-0 z-[9999] !mt-0 bg-slate-900/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="bg-slate-900 text-white p-6 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/30 shrink-0">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-lg tracking-tight">Create Internal Job Request</h3>
                  <p className="text-xs text-slate-300 font-medium">Internal job request form / management directive</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="btn btn-sm btn-ghost btn-circle text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Body + Pinned Footer */}
            <form onSubmit={handleCreateInternalJob} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 md:p-8 space-y-4 overflow-y-auto flex-1">
                {/* 1. WORK TITLE */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                      WORK TITLE <span className="text-rose-500">*</span>
                    </label>
                    <AiRewriteButton
                      value={newTitle}
                      onChange={setNewTitle}
                      field="title"
                      context={{ workNature: newWorkNature }}
                      accent="blue"
                      disabled={creating}
                    />
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Corporate Annual Report 2026 / Management Meeting..."
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-blue-600"
                  />
                </div>

                {/* 2. EXECUTION DATE, DATELINE / DEADLINE & TASK STATUS */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                      EXECUTION DATE
                    </label>
                    <input
                      type="date"
                      value={newStartDate}
                      onChange={(e) => {
                        setNewStartDate(e.target.value);
                        if (!newDeadline || newDeadline < e.target.value) {
                          setNewDeadline(e.target.value);
                        }
                      }}
                      className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                      DATELINE / DEADLINE
                    </label>
                    <input
                      type="date"
                      min={newStartDate && newStartDate > new Date().toISOString().split('T')[0] ? newStartDate : new Date().toISOString().split('T')[0]}
                      value={newDeadline}
                      onChange={(e) => setNewDeadline(e.target.value)}
                      className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                      TASK STATUS
                    </label>
                    <select
                      value={newStatus}
                      onChange={(e) => setNewStatus(e.target.value as 'staff_processing' | 'completed')}
                      className="select select-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-blue-600"
                    >
                      <option value="staff_processing">🔵 In Progress</option>
                      <option value="completed">🟢 Completed</option>
                    </select>
                  </div>
                </div>

                {/* 3. WORK CLASSIFICATION & NATURE */}
                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    WORK CLASSIFICATION & NATURE
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {/* Option A: Creative Output */}
                    <button
                      type="button"
                      onClick={() => setNewWorkNature('deliverable')}
                      className={`flex items-start gap-3 p-3 rounded-2xl border text-left transition-all relative cursor-pointer ${
                        newWorkNature === 'deliverable'
                          ? 'bg-blue-50/90 border-blue-500 ring-2 ring-blue-500/20 shadow-xs'
                          : 'bg-slate-50/70 border-slate-200 hover:border-slate-300 hover:bg-slate-100/60'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          newWorkNature === 'deliverable'
                            ? 'bg-blue-600 text-white shadow-xs shadow-blue-500/30'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        <Palette className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0 pr-4">
                        <div className="text-xs font-black tracking-tight text-slate-900">
                          Creative Output
                        </div>
                        <p className="text-[10px] text-slate-500 font-medium leading-tight mt-0.5">
                          Unit deliverables & management directives
                        </p>
                      </div>
                      {newWorkNature === 'deliverable' && (
                        <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center absolute top-3 right-3 shadow-xs">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </button>

                    {/* Option B: Operational & Official Duty */}
                    <button
                      type="button"
                      onClick={() => setNewWorkNature('operational')}
                      className={`flex items-start gap-3 p-3 rounded-2xl border text-left transition-all relative cursor-pointer ${
                        newWorkNature === 'operational'
                          ? 'bg-blue-50/90 border-blue-500 ring-2 ring-blue-500/20 shadow-xs'
                          : 'bg-slate-50/70 border-slate-200 hover:border-slate-300 hover:bg-slate-100/60'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          newWorkNature === 'operational'
                            ? 'bg-blue-600 text-white shadow-xs shadow-blue-500/30'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        <Briefcase className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0 pr-4">
                        <div className="text-xs font-black tracking-tight text-slate-900">
                          Operational & Official Duty
                        </div>
                        <p className="text-[10px] text-slate-500 font-medium leading-tight mt-0.5">
                          Meetings, training, discussions & official duties
                        </p>
                      </div>
                      {newWorkNature === 'operational' && (
                        <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center absolute top-3 right-3 shadow-xs">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </div>
                      )}
                    </button>
                  </div>
                </div>

                {/* GROUP A: CREATIVE OUTPUT FIELDS */}
                {newWorkNature === 'deliverable' && (
                  <>
                    {/* A1. CLIENT NAME */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                          CLIENT NAME
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            fetchPresets();
                            setPresetsTab('client');
                            setShowManagePresetsModal(true);
                          }}
                          className="text-[10px] font-extrabold text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3 text-blue-500" /> Manage List
                        </button>
                      </div>
                      <input
                        type="text"
                        list="client-suggestions-list"
                        placeholder="e.g., En. Ahmad / Requestor Name..."
                        value={newClientName}
                        onChange={(e) => setNewClientName(e.target.value)}
                        className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-blue-600"
                      />
                    </div>

                    {/* A2. APPLICANT ORGANIZATION & DEPARTMENT */}
                    <div>
                      <OrgSelector
                        value={newOrgSelection}
                        onChange={setNewOrgSelection}
                        required={false}
                        title="Applicant Organization & Department"
                        helperText="Specify official company, sector, division, and department for administrative routing"
                      />
                    </div>

                    {/* A3. PROJECT */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                          PROJECT
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            fetchPresets();
                            setPresetsTab('project');
                            setShowManagePresetsModal(true);
                          }}
                          className="text-[10px] font-extrabold text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3 text-blue-500" /> Manage List
                        </button>
                      </div>
                      <input
                        type="text"
                        list="project-suggestions-list"
                        placeholder="Type or select Project..."
                        value={newProject}
                        onChange={(e) => setNewProject(e.target.value)}
                        className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-blue-600"
                      />
                    </div>

                    {/* A4. LINK TO MEGA PROJECT (OPTIONAL) */}
                    <div>
                      <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                        <span>LINK TO MEGA PROJECT (OPTIONAL)</span>
                        <span className="text-[10px] text-blue-600 font-extrabold lowercase">contributes to collective progress</span>
                      </label>
                      <select
                        value={newProjectId}
                        onChange={(e) => setNewProjectId(e.target.value)}
                        className="select select-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-blue-600"
                      >
                        <option value="">-- None (Standalone Unit Work) --</option>
                        {megaProjectsList.map((p) => (
                          <option key={p.id} value={p.id}>
                            #{p.code} — {p.title} ({p.status.toUpperCase()})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* A5. ASSIGN TEAM MEMBERS (Myself + Head Units under this Manager only) */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                          ASSIGN TEAM MEMBERS <span className="text-blue-600 font-extrabold lowercase">({selectedStaffIds.length} selected)</span>
                        </label>
                        <span className="text-[10px] text-slate-400 font-medium">Head Units under your department</span>
                      </div>

                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                        <div className="flex flex-wrap gap-2">
                          {/* Myself (Manager) */}
                          {(() => {
                            const myId = Number(user?.id);
                            const isSelected = selectedStaffIds.includes(myId);
                            return (
                              <label
                                key={myId}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                                  isSelected
                                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm shadow-blue-500/20'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => handleToggleStaffSelect(myId)}
                                  className="checkbox checkbox-xs rounded checkbox-primary"
                                />
                                <span>Myself ({user?.name})</span>
                              </label>
                            );
                          })()}

                          {/* Head Units under Manager's Department */}
                          {managerUnitHeads.map((hu) => {
                            const isSelected = selectedStaffIds.includes(hu.id);
                            return (
                              <label
                                key={hu.id}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                                  isSelected
                                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm shadow-blue-500/20'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => handleToggleStaffSelect(hu.id)}
                                  className="checkbox checkbox-xs rounded checkbox-primary"
                                />
                                <div className={`w-5 h-5 rounded-full overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold ${
                                  isSelected ? 'bg-blue-700 text-white' : 'bg-slate-100 text-blue-700 border border-slate-200'
                                }`}>
                                  {hu.avatar_url ? (
                                    <img src={hu.avatar_url} alt={hu.name} className="w-full h-full object-cover" />
                                  ) : (
                                    hu.name ? hu.name.charAt(0).toUpperCase() : '?'
                                  )}
                                </div>
                                <span>
                                  {hu.name} {hu.unit ? `(${hu.unit})` : ''} ★
                                </span>
                              </label>
                            );
                          })}
                        </div>

                        {managerUnitHeads.filter((hu) => selectedStaffIds.includes(hu.id)).length > 1 && (
                          <p className="text-[11px] font-semibold text-blue-700 bg-blue-50/90 border border-blue-200/80 rounded-xl px-3 py-1.5">
                            Multiple Head Units selected — this directive will launch as a parallel <strong>Multi-Unit</strong> project so each Head Unit can assign and manage their team independently.
                          </p>
                        )}

                        {(() => {
                          const recipients = managerUnitHeads.filter(
                            (hu) => selectedStaffIds.includes(hu.id) && Number(hu.id) !== Number(user?.id)
                          );
                          if (recipients.length === 0) return null;
                          return (
                            <div className="p-2.5 bg-emerald-50/80 rounded-xl border border-emerald-200/80 text-[11px] text-emerald-800 space-y-1">
                              <div className="font-extrabold flex items-center gap-1.5">
                                <Mail className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                                <span>Email notification will be sent to ({recipients.length}):</span>
                              </div>
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {recipients.map((r) => (
                                  <span
                                    key={r.id}
                                    className="inline-flex items-center gap-1 bg-white border border-emerald-200 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-lg"
                                  >
                                    <span>{r.name}</span>
                                    {r.email && <span className="text-slate-500 font-medium">({r.email})</span>}
                                  </span>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </>
                )}

                {/* GROUP B: OPERATIONAL & OFFICIAL DUTY BANNER */}
                {newWorkNature === 'operational' && (
                  <div className="p-3.5 rounded-2xl bg-blue-50/60 border border-blue-100 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-blue-100 flex items-center justify-center shrink-0 text-blue-700 mt-0.5">
                      <Briefcase className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Operational & Official Duty Mode
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                        Record your meetings, training, discussions, or official management duties directly under your own log. Please describe activity details in the <span className="font-bold text-slate-700">Work Details & Outcome Summary</span> section below.
                      </p>
                    </div>
                  </div>
                )}

                {/* WORK DETAILS & OUTCOME SUMMARY (Visible in both Creative Output & Operational Duty) */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                      WORK DETAILS & OUTCOME SUMMARY
                    </label>
                    <AiRewriteButton
                      value={newDescription}
                      onChange={setNewDescription}
                      field="summary"
                      context={{ title: newTitle, workNature: newWorkNature }}
                      accent="blue"
                      disabled={creating}
                    />
                  </div>
                  <textarea
                    rows={3}
                    placeholder="Describe key activities performed and final results..."
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-800 focus:bg-white focus:border-blue-600 focus:outline-none transition-all resize-none"
                  ></textarea>
                </div>

                {/* Optional Reference Attachments for Internal Project Creation */}
                <div className="pt-2 border-t border-slate-100">
                  <AttachmentFilePicker
                    files={newJobAttachments}
                    onChange={setNewJobAttachments}
                    links={newJobLinks}
                    onLinksChange={setNewJobLinks}
                    disabled={creating}
                  />
                </div>

                {/* Shared Datalists (when Create Internal Job modal is open without Direct Task modal) */}
                <datalist id="client-suggestions-list">
                  {presetClients.map((c, idx) => (
                    <option key={idx} value={c} />
                  ))}
                </datalist>
                <datalist id="project-suggestions-list">
                  {presetProjects.map((p, idx) => (
                    <option key={idx} value={p} />
                  ))}
                </datalist>
              </div>

              {/* Pinned Bottom Action Bar */}
              <div className="shrink-0 bg-white/95 backdrop-blur-sm border-t border-slate-100 px-6 md:px-8 py-4 flex items-center justify-end gap-3 shadow-[0_-6px_18px_-8px_rgba(15,23,42,0.1)]">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="btn btn-ghost btn-sm rounded-xl font-bold text-xs text-slate-500 hover:bg-slate-100 px-5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="btn bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl px-6 h-11 border-none shadow-md shadow-blue-500/25 flex items-center gap-2"
                >
                  {creating ? (
                    <>
                      <span className="loading loading-spinner loading-xs"></span>
                      <span>Creating...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Create Internal Job</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LIGHTBOX MODAL FOR SELF-INITIATED STAFF TASK LOGGING */}
      {showSelfModal && (
        <div className="fixed inset-0 z-[9999] !mt-0 bg-slate-900/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-2xl w-full overflow-hidden my-auto max-h-[92vh] flex flex-col">
            {/* Header */}
            <div className="bg-purple-600 p-6 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/20 text-white flex items-center justify-center shrink-0">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base tracking-tight">Add Direct Work Task</h3>
                  <p className="text-[11px] text-purple-100 font-medium">Official Work Record & Activity Log</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSelfModal(false)}
                className="btn btn-sm btn-ghost btn-circle text-purple-100 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Body + Pinned Footer */}
            <form onSubmit={handleCreateSelfTask} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 md:p-8 space-y-4 overflow-y-auto flex-1">
              {/* 1. WORK TITLE */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                    WORK TITLE <span className="text-rose-500">*</span>
                  </label>
                  <AiRewriteButton
                    value={selfTitle}
                    onChange={setSelfTitle}
                    field="title"
                    context={{ workNature: selfWorkNature }}
                    accent="purple"
                    disabled={submittingSelf}
                  />
                </div>
                <input
                  type="text"
                  placeholder="e.g., Monthly CDI Portal Server Maintenance..."
                  value={selfTitle}
                  onChange={(e) => setSelfTitle(e.target.value)}
                  required
                  className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-purple-600"
                />
              </div>

              {/* 2. EXECUTION DATE, DATELINE / DEADLINE & TASK STATUS */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    EXECUTION DATE
                  </label>
                  <input
                    type="date"
                    value={selfStartDate}
                    onChange={(e) => {
                      setSelfStartDate(e.target.value);
                      if (!selfDeadline || selfDeadline < e.target.value) {
                        setSelfDeadline(e.target.value);
                      }
                    }}
                    className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    DATELINE / DEADLINE
                  </label>
                  <input
                    type="date"
                    min={selfStartDate || new Date().toISOString().split('T')[0]}
                    value={selfDeadline}
                    onChange={(e) => setSelfDeadline(e.target.value)}
                    className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-purple-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    TASK STATUS
                  </label>
                  <select
                    value={selfStatus}
                    onChange={(e) => setSelfStatus(e.target.value)}
                    className="select select-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-purple-600"
                  >
                    <option value="staff_processing">🔵 In Progress</option>
                    <option value="completed">🟢 Completed</option>
                  </select>
                </div>
              </div>

              {/* 3. WORK CLASSIFICATION & NATURE (Creative Output vs Operational & Official Duty) */}
              <div>
                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                  WORK CLASSIFICATION & NATURE
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* Option A: Creative Output */}
                  <button
                    type="button"
                    onClick={() => setSelfWorkNature('deliverable')}
                    className={`flex items-start gap-3 p-3 rounded-2xl border text-left transition-all relative cursor-pointer ${
                      selfWorkNature === 'deliverable'
                        ? 'bg-purple-50/90 border-purple-500 ring-2 ring-purple-500/20 shadow-xs'
                        : 'bg-slate-50/70 border-slate-200 hover:border-slate-300 hover:bg-slate-100/60'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        selfWorkNature === 'deliverable'
                          ? 'bg-purple-600 text-white shadow-xs shadow-purple-500/30'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      <Palette className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0 pr-4">
                      <div className="text-xs font-black tracking-tight text-slate-900">
                        Creative Output
                      </div>
                      <p className="text-[10px] text-slate-500 font-medium leading-tight mt-0.5">
                        Unit deliverables & creative work specifications
                      </p>
                    </div>
                    {selfWorkNature === 'deliverable' && (
                      <div className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center absolute top-3 right-3 shadow-xs">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}
                  </button>

                  {/* Option B: Operational & Official Duty */}
                  <button
                    type="button"
                    onClick={() => setSelfWorkNature('operational')}
                    className={`flex items-start gap-3 p-3 rounded-2xl border text-left transition-all relative cursor-pointer ${
                      selfWorkNature === 'operational'
                        ? 'bg-purple-50/90 border-purple-500 ring-2 ring-purple-500/20 shadow-xs'
                        : 'bg-slate-50/70 border-slate-200 hover:border-slate-300 hover:bg-slate-100/60'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        selfWorkNature === 'operational'
                          ? 'bg-purple-600 text-white shadow-xs shadow-purple-500/30'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      <Briefcase className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0 pr-4">
                      <div className="text-xs font-black tracking-tight text-slate-900">
                        Operational & Official Duty
                      </div>
                      <p className="text-[10px] text-slate-500 font-medium leading-tight mt-0.5">
                        Meetings, training, discussions & official duties
                      </p>
                    </div>
                    {selfWorkNature === 'operational' && (
                      <div className="w-5 h-5 rounded-full bg-purple-600 text-white flex items-center justify-center absolute top-3 right-3 shadow-xs">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}
                  </button>
                </div>
              </div>

              {/* GROUP A: CREATIVE OUTPUT FIELDS */}
              {selfWorkNature === 'deliverable' && (
                <>
                  {/* A1. CLIENT NAME (Smart Combobox with Saved Dropdown) */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                        CLIENT NAME
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          fetchPresets();
                          setPresetsTab('client');
                          setShowManagePresetsModal(true);
                        }}
                        className="text-[10px] font-extrabold text-purple-600 hover:text-purple-800 hover:underline flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3 text-purple-500" /> Manage List
                      </button>
                    </div>
                    <input
                      type="text"
                      list="client-suggestions-list"
                      placeholder="e.g., En. Ahmad / Requestor Name..."
                      value={selfClientName}
                      onChange={(e) => setSelfClientName(e.target.value)}
                      className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-purple-600"
                    />
                    <datalist id="client-suggestions-list">
                      {presetClients.map((c, idx) => (
                        <option key={idx} value={c} />
                      ))}
                    </datalist>
                  </div>

                  {/* A2. APPLICANT ORGANIZATION & DEPARTMENT */}
                  <div>
                    <OrgSelector
                      value={selfOrgSelection}
                      onChange={setSelfOrgSelection}
                      required={false}
                      title="Applicant Organization & Department"
                      helperText="Specify official company, sector, division, and department for administrative routing"
                    />
                  </div>

                  {/* A3. PROJECT (Smart Combobox with Saved Dropdown) */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                        PROJECT
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          fetchPresets();
                          setPresetsTab('project');
                          setShowManagePresetsModal(true);
                        }}
                        className="text-[10px] font-extrabold text-purple-600 hover:text-purple-800 hover:underline flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3 text-purple-500" /> Manage List
                      </button>
                    </div>
                    <input
                      type="text"
                      list="project-suggestions-list"
                      placeholder="Type or select Project..."
                      value={selfProject}
                      onChange={(e) => setSelfProject(e.target.value)}
                      className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-purple-600"
                    />
                    <datalist id="project-suggestions-list">
                      {presetProjects.map((p, idx) => (
                        <option key={idx} value={p} />
                      ))}
                    </datalist>
                  </div>

                  {/* A4. LINK TO MEGA PROJECT (OPTIONAL) */}
                  <div>
                    <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                      <span>LINK TO MEGA PROJECT (OPTIONAL)</span>
                      <span className="text-[10px] text-purple-600 font-extrabold lowercase">contributes to collective progress</span>
                    </label>
                    <select
                      value={selfProjectId}
                      onChange={(e) => setSelfProjectId(e.target.value)}
                      className="select select-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-purple-600"
                    >
                      <option value="">-- None (Standalone Unit Work) --</option>
                      {megaProjectsList.map((p) => (
                        <option key={p.id} value={p.id}>
                          #{p.code} — {p.title} ({p.status.toUpperCase()})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* A5. ASSIGN TEAM MEMBERS (MULTI-SELECT FOR HEAD UNIT & MANAGERS) */}
                  {(user?.is_unit_head || user?.role === 'manager' || user?.is_acting_manager || user?.role === 'admin') && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                          ASSIGN TEAM MEMBERS <span className="text-purple-600 font-extrabold lowercase">({selfAssigneeIds.length} selected)</span>
                        </label>
                        <span className="text-[10px] text-slate-400 font-medium">Select 1 or more staff</span>
                      </div>

                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl">
                        <div className="flex flex-wrap gap-2">
                          {/* Myself */}
                          {(() => {
                            const myId = Number(user?.id);
                            const isSelected = selfAssigneeIds.includes(myId);
                            return (
                              <label
                                key={myId}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                                  isSelected
                                    ? 'bg-purple-600 text-white border-purple-600 shadow-sm shadow-purple-500/20'
                                    : 'bg-white text-slate-700 border-slate-200 hover:border-purple-300'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setSelfAssigneeIds([...selfAssigneeIds, myId]);
                                    } else {
                                      setSelfAssigneeIds(selfAssigneeIds.filter((id) => id !== myId));
                                    }
                                  }}
                                  className="checkbox checkbox-xs rounded checkbox-primary"
                                />
                                <span>Myself ({user?.name})</span>
                              </label>
                            );
                          })()}

                          {/* Department / Unit Staff */}
                          {unitStaffList
                            .filter((s: any) => Number(s.id) !== Number(user?.id))
                            .map((s: any) => {
                              const sId = Number(s.id);
                              const isSelected = selfAssigneeIds.includes(sId);
                              return (
                                <label
                                  key={sId}
                                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                                    isSelected
                                      ? 'bg-purple-600 text-white border-purple-600 shadow-sm shadow-purple-500/20'
                                      : 'bg-white text-slate-700 border-slate-200 hover:border-purple-300'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelfAssigneeIds([...selfAssigneeIds, sId]);
                                      } else {
                                        setSelfAssigneeIds(selfAssigneeIds.filter((id) => id !== sId));
                                      }
                                    }}
                                    className="checkbox checkbox-xs rounded checkbox-primary"
                                  />
                                  <div className={`w-5 h-5 rounded-full overflow-hidden shrink-0 flex items-center justify-center text-[10px] font-bold ${
                                    isSelected ? 'bg-purple-700 text-white' : 'bg-slate-100 text-purple-700 border border-slate-200'
                                  }`}>
                                    {s.avatar_url ? (
                                      <img src={s.avatar_url} alt={s.name} className="w-full h-full object-cover" />
                                    ) : (
                                      s.name ? s.name.charAt(0).toUpperCase() : '?'
                                    )}
                                  </div>
                                  <span>
                                    {s.name} {s.unit ? `(${s.unit})` : ''} {Boolean(s.is_unit_head) ? '★' : ''}
                                  </span>
                                </label>
                              );
                            })}
                        </div>

                        {selfStatus !== 'completed' && (() => {
                          const selectedNumIds = selfAssigneeIds.map(Number);
                          const pool = unitStaffList.length > 0 ? unitStaffList : staffMembers;
                          const recipients = pool.filter(
                            (m: any) =>
                              selectedNumIds.includes(Number(m.id)) &&
                              Number(m.id) !== Number(user?.id)
                          );
                          if (recipients.length === 0) return null;
                          return (
                            <div className="mt-2.5 p-2.5 bg-emerald-50/80 rounded-xl border border-emerald-200/80 text-[11px] text-emerald-800 space-y-1">
                              <div className="font-extrabold flex items-center gap-1.5">
                                <Mail className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                                <span>Email notification will be sent to ({recipients.length}):</span>
                              </div>
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {recipients.map((r: any) => (
                                  <span
                                    key={r.id}
                                    className="inline-flex items-center gap-1 bg-white border border-emerald-200 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-lg"
                                  >
                                    <span>{r.name}</span>
                                    {r.email && <span className="text-slate-500 font-medium">({r.email})</span>}
                                  </span>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* A6. Dynamic Unit Internal Custom Fields (Universal for All Units) */}
              {selfWorkNature === 'deliverable' && unitInternalFields.length > 0 && (
                <div className="p-4 rounded-2xl bg-purple-50/60 border border-purple-100 space-y-3">
                  <div className="flex items-center justify-between border-b border-purple-200/60 pb-2">
                    <div className="flex items-center gap-2">
                      <Sliders className="w-3.5 h-3.5 text-purple-600" />
                      <span className="text-[11px] font-black text-purple-950 uppercase tracking-wider">
                        {myUnitObj?.name || 'Unit'} Specifications
                      </span>
                    </div>
                    <span className="text-[9px] text-purple-700 font-extrabold bg-white px-2 py-0.5 rounded-full border border-purple-200 shadow-xs">
                      Internal Form
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
                    {unitInternalFields.map((field: any) => (
                      field.type === 'divider' ? (() => {
                        const dividerTitle =
                          field.label && field.label.toLowerCase() !== 'divider'
                            ? field.label
                            : field.placeholder || '';
                        return (
                          <div key={field.id} className={dividerTitle ? 'sm:col-span-2 pt-2 pb-1 border-b border-purple-200/80' : 'sm:col-span-2 py-1'}>
                            {dividerTitle ? (
                              <div className="text-[11px] font-black text-purple-900 uppercase tracking-wider">
                                {dividerTitle}
                              </div>
                            ) : (
                              <hr className="border-t border-purple-200/80" />
                            )}
                          </div>
                        );
                      })() : (
                      <div
                        key={field.id}
                        className={field.type === 'textarea' ? 'sm:col-span-2' : ''}
                      >
                        <label className="block text-[10px] font-black text-slate-700 uppercase tracking-wider mb-1">
                          {field.label} {field.required && <span className="text-rose-500">*</span>}
                        </label>

                        {field.type === 'select' && (
                          <select
                            value={selfCustomFields[field.id] || ''}
                            onChange={(e) =>
                              setSelfCustomFields((prev) => ({ ...prev, [field.id]: e.target.value }))
                            }
                            required={field.required}
                            className="select select-bordered w-full h-10 bg-white border-purple-200 rounded-xl text-xs font-semibold focus:border-purple-600"
                          >
                            <option value="">-- {field.placeholder || `Select ${field.label}`} --</option>
                            {field.options?.map((opt: string, i: number) => (
                              <option key={i} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        )}

                        {field.type === 'textarea' && (
                          <textarea
                            rows={2}
                            value={selfCustomFields[field.id] || ''}
                            onChange={(e) =>
                              setSelfCustomFields((prev) => ({ ...prev, [field.id]: e.target.value }))
                            }
                            placeholder={field.placeholder || `Enter ${field.label}...`}
                            required={field.required}
                            className="w-full rounded-xl border border-purple-200 bg-white p-2.5 text-xs font-medium text-slate-800 focus:border-purple-600 focus:outline-none resize-none"
                          />
                        )}

                        {field.type === 'checkbox' && (
                          <div className="flex flex-wrap gap-2 pt-0.5">
                            {field.options?.map((opt: string, i: number) => {
                              const currentVals: string[] = Array.isArray(selfCustomFields[field.id])
                                ? selfCustomFields[field.id]
                                : typeof selfCustomFields[field.id] === 'string'
                                ? selfCustomFields[field.id].split(', ').filter(Boolean)
                                : [];
                              const isChecked = currentVals.includes(opt);
                              return (
                                <label
                                  key={i}
                                  className="flex items-center gap-1.5 text-xs text-slate-700 bg-white px-2.5 py-1.5 rounded-xl border border-purple-200 cursor-pointer hover:border-purple-400 shadow-xs"
                                >
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(e) => {
                                      const updated = e.target.checked
                                        ? [...currentVals, opt]
                                        : currentVals.filter((v: string) => v !== opt);
                                      setSelfCustomFields((prev) => ({
                                        ...prev,
                                        [field.id]: updated.join(', '),
                                      }));
                                    }}
                                    className="checkbox checkbox-primary checkbox-xs rounded"
                                  />
                                  <span className="font-bold text-[11px] text-slate-800">{opt}</span>
                                </label>
                              );
                            })}
                          </div>
                        )}

                        {field.type === 'radio' && (
                          <div className="flex flex-wrap gap-2 pt-0.5">
                            {field.options?.map((opt: string, i: number) => (
                              <label
                                key={i}
                                className="flex items-center gap-1.5 text-xs text-slate-700 bg-white px-2.5 py-1.5 rounded-xl border border-purple-200 cursor-pointer hover:border-purple-400 shadow-xs"
                              >
                                <input
                                  type="radio"
                                  name={`direct_task_${field.id}`}
                                  value={opt}
                                  checked={selfCustomFields[field.id] === opt}
                                  onChange={(e) =>
                                    setSelfCustomFields((prev) => ({ ...prev, [field.id]: e.target.value }))
                                  }
                                  className="radio radio-primary radio-xs"
                                />
                                <span className="font-bold text-[11px] text-slate-800">{opt}</span>
                              </label>
                            ))}
                          </div>
                        )}

                        {field.type === 'file' && (
                          <div className="p-2.5 rounded-xl bg-purple-50/70 border border-purple-200/80 text-[11px] font-semibold text-purple-800">
                            📎 Use the <strong>Project Attachments</strong> panel after creating this task to upload files to Cloudflare R2.
                          </div>
                        )}

                        {!['select', 'textarea', 'checkbox', 'radio', 'file', 'divider'].includes(field.type) && (
                          <input
                            type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : field.type === 'time' ? 'time' : 'text'}
                            value={selfCustomFields[field.id] || ''}
                            onChange={(e) =>
                              setSelfCustomFields((prev) => ({ ...prev, [field.id]: e.target.value }))
                            }
                            placeholder={field.placeholder || `Enter ${field.label}...`}
                            required={field.required}
                            className="input input-bordered w-full h-10 bg-white border-purple-200 rounded-xl text-xs font-semibold focus:border-purple-600"
                          />
                        )}
                      </div>
                      )
                    ))}
                  </div>
                </div>
              )}

              {/* Informational banner when Operational & Official Duty is selected */}
              {selfWorkNature === 'operational' && (
                <div className="p-3.5 rounded-2xl bg-purple-50/50 border border-purple-100 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-purple-100 flex items-center justify-center shrink-0 text-purple-700 mt-0.5">
                    <Briefcase className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-800">
                      Operational & Official Duty Mode
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      Unit specifications ({myUnitObj?.name || 'Unit'}) are exempted for meetings, training, discussions, or official administrative duties. Please describe activity details in the <span className="font-bold text-slate-700">Work Details & Outcome Summary</span> section below.
                    </p>
                  </div>
                </div>
              )}

              {/* 6. WORK DETAILS & OUTCOME SUMMARY */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                    WORK DETAILS & OUTCOME SUMMARY
                  </label>
                  <AiRewriteButton
                    value={selfDescription}
                    onChange={setSelfDescription}
                    field="summary"
                    context={{ title: selfTitle, workNature: selfWorkNature }}
                    accent="purple"
                    disabled={submittingSelf}
                  />
                </div>
                <textarea
                  rows={3}
                  placeholder="Describe key activities performed and final results..."
                  value={selfDescription}
                  onChange={(e) => setSelfDescription(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-800 focus:bg-white focus:border-purple-600 focus:outline-none transition-all resize-none"
                ></textarea>
              </div>
              </div>

              {/* Pinned Bottom Action Bar */}
              <div className="shrink-0 bg-white/95 backdrop-blur-sm border-t border-slate-100 px-6 md:px-8 py-4 flex items-center justify-end gap-3 shadow-[0_-6px_18px_-8px_rgba(15,23,42,0.1)]">
                <button
                  type="button"
                  onClick={() => setShowSelfModal(false)}
                  className="btn btn-ghost btn-sm rounded-xl font-bold text-xs text-slate-500 hover:bg-slate-100 px-5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingSelf}
                  className="btn bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs rounded-xl px-6 h-11 border-none shadow-md shadow-purple-500/25 flex items-center gap-2"
                >
                  {submittingSelf ? (
                    <>
                      <span className="loading loading-spinner loading-xs"></span>
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Save Task Log</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* LIGHTBOX MODAL FOR MANAGING SAVED CLIENTS & PROJECTS */}
      {showManagePresetsModal && (
        <div className="fixed inset-0 z-[9999] !mt-0 bg-slate-900/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-md w-full overflow-hidden my-auto">
            {/* Header */}
            <div className="bg-slate-900 p-6 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 text-amber-400 flex items-center justify-center shrink-0 border border-white/10">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base tracking-tight">Manage Saved Dropdown Items</h3>
                  <p className="text-[11px] text-slate-400 font-medium">Remove unwanted or test entries</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowManagePresetsModal(false)}
                className="btn btn-sm btn-ghost btn-circle text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {/* Tab Selector */}
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-2xl gap-1 border border-slate-200/60">
                <button
                  type="button"
                  onClick={() => setPresetsTab('client')}
                  className={`py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                    presetsTab === 'client' ? 'bg-purple-600 text-white shadow-md' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Clients ({presetClients.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPresetsTab('project')}
                  className={`py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                    presetsTab === 'project' ? 'bg-purple-600 text-white shadow-md' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Projects ({presetProjects.length})
                </button>
              </div>

              {/* Add New Item Form */}
              <form onSubmit={handleAddPreset} className="flex gap-2">
                <input
                  type="text"
                  placeholder={`Add new ${presetsTab === 'client' ? 'Client' : 'Project'} name...`}
                  value={newPresetValue}
                  onChange={(e) => setNewPresetValue(e.target.value)}
                  className="input input-bordered input-sm flex-1 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-purple-600 h-10"
                />
                <button
                  type="submit"
                  className="btn bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs rounded-xl px-4 h-10 border-none shadow-md"
                >
                  + Add
                </button>
              </form>

              {/* Items List with Trash Icons */}
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {loadingPresets ? (
                  <div className="text-center py-6">
                    <span className="loading loading-spinner loading-sm text-purple-600"></span>
                  </div>
                ) : (presetsTab === 'client' ? presetClients : presetProjects).length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 font-semibold bg-slate-50 rounded-2xl border border-slate-100">
                    No saved {presetsTab} items found.
                  </div>
                ) : (
                  (presetsTab === 'client' ? presetClients : presetProjects).map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100/80 rounded-2xl border border-slate-200/70 transition-all"
                    >
                      <span className="text-xs font-bold text-slate-800 truncate pr-2">{item}</span>
                      <button
                        type="button"
                        onClick={() => handleDeletePreset(presetsTab, item)}
                        className="btn btn-xs btn-ghost btn-circle text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                        title={`Delete "${item}" from dropdown`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Close Button */}
              <div className="flex justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowManagePresetsModal(false)}
                  className="btn bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs rounded-xl px-6 h-10 border-none"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* INTER-UNIT JOB REQUEST MODAL (FOR UNIT HEADS & MANAGERS) */}
      {showInterUnitModal && (
        <div className="fixed inset-0 z-[9999] !mt-0 bg-slate-900/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 max-w-2xl w-full overflow-hidden my-auto max-h-[92vh] flex flex-col">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-800 p-6 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 text-white flex items-center justify-center shrink-0 border border-white/20 shadow-inner">
                  <ArrowLeftRight className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base tracking-tight">Inter-Unit Job Request</h3>
                  <p className="text-[11px] text-blue-200 font-medium">
                    From {user?.unit || 'Your Unit'} to another department unit
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInterUnitModal(false)}
                className="btn btn-sm btn-ghost btn-circle text-white/80 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Body + Pinned Footer */}
            <form onSubmit={handleCreateInterUnitRequest} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 md:p-8 space-y-4 overflow-y-auto flex-1">
              {interUnitError && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-bold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{interUnitError}</span>
                </div>
              )}

              {/* Target Units Selector (Multi-Select Chips) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                    Target Unit(s) <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] font-bold text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-100">
                    {interUnitTargetUnits.length === 0
                      ? 'Select 1 or more'
                      : `${interUnitTargetUnits.length} unit${interUnitTargetUnits.length > 1 ? 's' : ''} selected`}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-2.5 bg-slate-50 border border-slate-200/90 rounded-2xl">
                  {unitsList
                    .filter((u: any) => {
                      const managedUnits: string[] = (user as any)?.managed_units || [];
                      const userDeptId = (user as any)?.managed_department_id || user?.department_id;

                      // Exclude units in the user's own department or managed units
                      if (managedUnits.length > 0 && managedUnits.some((mu: string) => mu.toLowerCase().trim() === u.name?.toLowerCase().trim())) {
                        return false;
                      }
                      if ((user?.role === 'manager' || user?.is_acting_manager) && userDeptId && u.department_id && String(u.department_id) === String(userDeptId)) {
                        return false;
                      }
                      if (user?.unit && u.name?.toLowerCase().trim() === user.unit.toLowerCase().trim()) {
                        return false;
                      }
                      return true;
                    })
                    .map((u: any) => {
                      const isSelected = interUnitTargetUnits.includes(u.name);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              const updated = interUnitTargetUnits.filter((name) => name !== u.name);
                              setInterUnitTargetUnits(updated);
                              setInterUnitTargetUnit(updated[0] || '');
                            } else {
                              const updated = [...interUnitTargetUnits, u.name];
                              setInterUnitTargetUnits(updated);
                              setInterUnitTargetUnit(updated[0]);
                            }
                          }}
                          className={`flex items-center justify-between p-2.5 rounded-xl border text-left transition-all ${
                            isSelected
                              ? 'bg-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-500/20'
                              : 'bg-white border-slate-200/90 hover:border-indigo-300 text-slate-700 hover:bg-indigo-50/30'
                          }`}
                        >
                          <span className="text-xs font-bold truncate pr-1">{u.name}</span>
                          <span
                            className={`w-4 h-4 rounded-md flex items-center justify-center text-[10px] shrink-0 border font-black ${
                              isSelected
                                ? 'bg-white text-indigo-700 border-white'
                                : 'bg-slate-50 border-slate-300 text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                        </button>
                      );
                    })}
                </div>

                {interUnitTargetUnits.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Selected:</span>
                    {interUnitTargetUnits.map((uName) => (
                      <span
                        key={uName}
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold text-indigo-700 bg-indigo-50 border border-indigo-200/70 px-2.5 py-0.5 rounded-full"
                      >
                        <span>{uName}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const updated = interUnitTargetUnits.filter((name) => name !== uName);
                            setInterUnitTargetUnits(updated);
                            setInterUnitTargetUnit(updated[0] || '');
                          }}
                          className="hover:text-rose-600 font-black ml-0.5"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-[10px] text-slate-400 font-medium mt-1.5">
                  The request will be sent to the Unit Head(s) of the chosen unit(s) for review, acceptance, and staff assignment.
                </p>

                {interUnitTargetUnits.length > 0 && (() => {
                  const headRecipients: Array<{ unit: string; name: string | null; email: string | null }> = interUnitTargetUnits.map((uName) => {
                    const unitObj = unitsList.find((u: any) => u.name?.toLowerCase().trim() === uName.toLowerCase().trim());
                    const headObj =
                      (unitObj?.head_id
                        ? staffMembers.find((m: any) => Number(m.id) === Number(unitObj.head_id))
                        : null) ||
                      staffMembers.find(
                        (m: any) => Boolean(m.is_unit_head) && m.unit?.toLowerCase().trim() === uName.toLowerCase().trim()
                      );
                    return {
                      unit: uName,
                      name: headObj?.name || null,
                      email: headObj?.email || null,
                    };
                  });
                  return (
                    <div className="mt-2 p-2.5 bg-indigo-50/70 border border-indigo-200/80 rounded-xl text-[11px] text-indigo-900 space-y-1">
                      <div className="font-extrabold flex items-center gap-1.5 text-indigo-700">
                        <Mail className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                        <span>Email notification will be sent to Unit Head(s):</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {headRecipients.map((hr) => (
                          <span
                            key={hr.unit}
                            className="inline-flex items-center gap-1 bg-white border border-indigo-200 text-indigo-900 text-[10px] font-bold px-2 py-0.5 rounded-lg"
                          >
                            <span>{hr.name || 'Unassigned Head'}</span>
                            <span className="text-indigo-500 font-semibold">• {hr.unit}</span>
                            {hr.email && <span className="text-slate-500 font-medium">({hr.email})</span>}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Origin Unit Staff Selection (Staff under requester's unit/department) */}
              <div>
                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>
                    Assigned Staff from Your {user?.department_name ? `Department (${user.department_name})` : 'Unit'}{' '}
                    <span className="text-rose-500">*</span>
                  </span>
                  <span className="text-[10px] text-rose-500 font-semibold lowercase">colleague handling this side (mandatory)</span>
                </label>
                <select
                  required
                  value={interUnitOriginStaffId}
                  onChange={(e) => setInterUnitOriginStaffId(e.target.value ? Number(e.target.value) : '')}
                  className="select select-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-indigo-600"
                >
                  <option value="">-- Select Assigned Staff from Your Unit / Department * --</option>
                  {staffMembers
                    .filter((m: any) => {
                      const managedUnits: string[] = (user as any)?.managed_units || [];
                      const userDeptId = (user as any)?.managed_department_id || user?.department_id;

                      // 1. For Manager or Acting Manager: must be within manager's department or managed units
                      if (user?.role === 'manager' || user?.is_acting_manager) {
                        if (userDeptId && m.department_id && String(m.department_id) === String(userDeptId)) {
                          return true;
                        }
                        if (managedUnits.length > 0 && m.unit) {
                          return managedUnits.some((mu: string) => mu.toLowerCase().trim() === m.unit.toLowerCase().trim());
                        }
                        return false;
                      }

                      // 2. For Unit Head with multiple managed units
                      if (managedUnits.length > 0) {
                        return m.unit && managedUnits.some((mu: string) => mu.toLowerCase().trim() === m.unit.toLowerCase().trim());
                      }

                      // 3. For regular unit staff
                      if (!user?.unit) return false;
                      return m.unit?.toLowerCase().trim() === user.unit.toLowerCase().trim();
                    })
                    .map((m: any) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.unit || 'Staff'}) {Boolean(m.is_unit_head) ? '★ (Unit Head)' : ''}
                      </option>
                    ))}
                </select>
                <p className="text-[10px] text-slate-400 font-medium mt-1">
                  Mandatory: Choose the staff member from your department / unit (or yourself) who will collaborate on this task.
                </p>
              </div>

              {/* Title */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                    Job / Task Title <span className="text-rose-500">*</span>
                  </label>
                  <AiRewriteButton
                    value={interUnitTitle}
                    onChange={setInterUnitTitle}
                    field="title"
                    context={{ workNature: 'deliverable' }}
                    accent="purple"
                    disabled={interUnitSubmitting}
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="e.g. Design 3D Booth Assets for Karnival Konvo"
                  value={interUnitTitle}
                  onChange={(e) => setInterUnitTitle(e.target.value)}
                  className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-indigo-600"
                />
              </div>

              {/* Client Name (Optional) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                    CLIENT NAME <span className="text-[10px] font-bold text-slate-400 normal-case">(Optional)</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      fetchPresets();
                      setPresetsTab('client');
                      setShowManagePresetsModal(true);
                    }}
                    className="text-[10px] font-extrabold text-indigo-600 hover:text-indigo-800 hover:underline flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3 text-indigo-500" /> Manage List
                  </button>
                </div>
                <input
                  type="text"
                  list="inter-unit-client-suggestions-list"
                  placeholder="e.g., En. Ahmad / End-Client Name (leave blank if internal collaboration)"
                  value={interUnitClientName}
                  onChange={(e) => setInterUnitClientName(e.target.value)}
                  className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-indigo-600"
                />
                <datalist id="inter-unit-client-suggestions-list">
                  {presetClients.map((c, idx) => (
                    <option key={idx} value={c} />
                  ))}
                </datalist>
              </div>

              {/* Applicant Organization & Department (Optional) */}
              <div>
                <OrgSelector
                  value={interUnitOrgSelection}
                  onChange={setInterUnitOrgSelection}
                  required={false}
                  title="Applicant Organization & Department (Optional)"
                  helperText="Select the end-client organization/department if this inter-unit request supports a client project"
                />
              </div>

              {/* Priority & Deadline */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    Priority Level
                  </label>
                  <select
                    value={interUnitPriority}
                    onChange={(e) => setInterUnitPriority(e.target.value)}
                    className="select select-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-indigo-600"
                  >
                    <option value="low">⚪ Low Priority</option>
                    <option value="normal">🔵 Normal Priority</option>
                    <option value="high">🟠 High Priority</option>
                    <option value="urgent">🔴 Urgent / ASAP</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                    Target Deadline
                  </label>
                  <input
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={interUnitDeadline}
                    onChange={(e) => setInterUnitDeadline(e.target.value)}
                    className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-indigo-600"
                  />
                </div>
              </div>

              {/* Optional Mega Project Link */}
              <div>
                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>Link to Mega Project (Optional)</span>
                  <span className="text-[10px] text-indigo-600 font-extrabold lowercase">contributes to collective progress</span>
                </label>
                <select
                  value={interUnitProjectId}
                  onChange={(e) => setInterUnitProjectId(e.target.value)}
                  className="select select-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-indigo-600"
                >
                  <option value="">-- None (Standalone Unit Work) --</option>
                  {megaProjectsList.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.code} — {p.title} ({p.status.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              {/* Optional Parent Job Reference */}
              <div>
                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                  Related Project / Ticket (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Ticket #, Parent Project ID or Name"
                  value={interUnitParentJobId}
                  onChange={(e) => setInterUnitParentJobId(e.target.value)}
                  className="input input-bordered w-full h-11 bg-slate-50 border-slate-200 rounded-xl text-xs font-semibold focus:bg-white focus:border-indigo-600"
                />
              </div>

              {/* Description & Requirements */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                    Requirements / Description
                  </label>
                  <AiRewriteButton
                    value={interUnitDescription}
                    onChange={setInterUnitDescription}
                    field="summary"
                    context={{ title: interUnitTitle, workNature: 'deliverable' }}
                    accent="purple"
                    disabled={interUnitSubmitting}
                  />
                </div>
                <textarea
                  rows={4}
                  placeholder="Detail what deliverables are needed, dimensions, file formats, guidelines..."
                  value={interUnitDescription}
                  onChange={(e) => setInterUnitDescription(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-800 focus:bg-white focus:border-indigo-600 focus:outline-none transition-all resize-none"
                ></textarea>
              </div>

              <div className="pt-1">
                <AttachmentFilePicker
                  files={interUnitAttachments}
                  onChange={setInterUnitAttachments}
                  links={interUnitLinks}
                  onLinksChange={setInterUnitLinks}
                  disabled={interUnitSubmitting}
                />
              </div>
              </div>

              {/* Pinned Bottom Action Bar */}
              <div className="shrink-0 bg-white/95 backdrop-blur-sm border-t border-slate-100 px-6 md:px-8 py-4 flex items-center justify-end gap-3 shadow-[0_-6px_18px_-8px_rgba(15,23,42,0.1)]">
                <button
                  type="button"
                  onClick={() => setShowInterUnitModal(false)}
                  className="btn btn-ghost btn-sm rounded-xl font-bold text-xs text-slate-500 hover:bg-slate-100 px-5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={interUnitSubmitting}
                  className="btn bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-xl px-6 h-11 border-none shadow-md shadow-indigo-500/25 flex items-center gap-2"
                >
                  {interUnitSubmitting ? (
                    <>
                      <span className="loading loading-spinner loading-xs"></span>
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <>
                      <ArrowLeftRight className="w-4 h-4" />
                      <span>Submit Request</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
