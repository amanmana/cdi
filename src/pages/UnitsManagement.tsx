import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  FolderGit2,
  Plus,
  Trash2,
  Sliders,
  Edit2,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  CheckCircle2,
  Building2,
  Layers,
  Crown,
  Eye,
  EyeOff,
  Settings2,
  Users,
  Globe,
  Tag,
  Briefcase,
  Sparkles,
  Camera,
  LayoutGrid,
  ExternalLink,
  Search,
  Zap,
  Type,
  AlignLeft,
  Hash,
  Calendar,
  Clock,
  ChevronDown,
  CircleDot,
  CheckSquare,
  Paperclip,
  Minus,
  Copy,
  GripVertical,
} from 'lucide-react';

export interface CustomService {
  id: number;
  name: string;
  display_label: string;
  description: string;
  department_id: number | null;
  target_unit_id: number;
  target_unit_name: string;
  suggested_staff_id: number | string | null;
  suggested_staff_name: string | null;
  routing_target?: 'manager' | 'head_unit' | 'staff';
  is_active: boolean;
  form_schema: SchemaField[];
  department_name?: string;
  unit_display_name?: string;
}

interface SchemaField {
  id: string;
  label: string;
  type: string;
  options?: string[];
  required: boolean;
  placeholder?: string;
  scope?: 'public' | 'internal' | 'both';
  accept_category?: 'all' | 'images' | 'documents';
  max_files?: number;
}

const getFieldScope = (f: SchemaField | any): 'public' | 'internal' | 'both' => {
  return f?.scope || 'public';
};

export const UnitsManagement: React.FC = () => {
  const { token, user } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'director';
  const isHeadUnit = Boolean(user?.is_unit_head);

  // If user is not Admin or Head Unit (e.g. Manager or regular staff), redirect to Dashboard
  if (user && !isAdmin && !isHeadUnit) {
    return <Navigate to="/portal/dashboard" replace />;
  }

  // Navigation tab for Admin
  const [activeTab, setActiveTab] = useState<'public_services' | 'structure' | 'services' | 'builder'>('public_services');

  // Search & Filter state for Public Form Services tab
  const [searchPublicService, setSearchPublicService] = useState('');
  const [filterPublicServiceType, setFilterPublicServiceType] = useState<'all' | 'unit' | 'custom_service'>('all');
  const [filterPublicServiceRoute, setFilterPublicServiceRoute] = useState<'all' | 'manager' | 'head_unit' | 'staff'>('all');
  const [filterPublicServiceDept, setFilterPublicServiceDept] = useState<'all' | string>('all');

  // Main data states
  const [departments, setDepartments] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [customServices, setCustomServices] = useState<CustomService[]>([]);
  const [loading, setLoading] = useState(false);

  // Custom Service modal state
  const [customServiceModalOpen, setCustomServiceModalOpen] = useState(false);
  const [editingCustomService, setEditingCustomService] = useState<CustomService | null>(null);
  const [customServiceForm, setCustomServiceForm] = useState({
    name: '',
    display_label: '',
    description: '',
    department_id: '',
    target_unit_id: '',
    suggested_staff_ids: [] as number[],
    routing_target: 'manager' as 'manager' | 'head_unit' | 'staff',
    is_active: true,
  });
  const [isSavingCustomService, setIsSavingCustomService] = useState(false);
  const [serviceToDelete, setServiceToDelete] = useState<CustomService | null>(null);
  const [deletingService, setDeletingService] = useState(false);

  // Quick unit add / rename
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitDeptId, setNewUnitDeptId] = useState('');
  const [editingUnitId, setEditingUnitId] = useState<number | null>(null);
  const [editingUnitName, setEditingUnitName] = useState('');
  const renameInputRef = useRef<HTMLInputElement>(null);

  // Department modal state
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<any | null>(null);
  const [deptForm, setDeptForm] = useState({ name: '', description: '', manager_id: '' });
  const [isSavingDept, setIsSavingDept] = useState(false);
  const [deptToDelete, setDeptToDelete] = useState<any | null>(null);
  const [deletingDept, setDeletingDept] = useState(false);

  // Unit Configuration modal state
  const [unitConfigModalOpen, setUnitConfigModalOpen] = useState(false);
  const [configuringUnit, setConfiguringUnit] = useState<any | null>(null);
  const [unitConfigForm, setUnitConfigForm] = useState({
    name: '',
    department_id: '',
    public_label: '',
    is_public: true,
    head_id: '',
    routing_target: 'manager',
    suggested_staff_ids: [] as number[],
    suggested_staff_id: '',
    suggested_staff_name: '',
  });
  const [isSavingUnitConfig, setIsSavingUnitConfig] = useState(false);

  // Builder state
  const [selectedUnit, setSelectedUnit] = useState<any>(null);
  const [schemaFields, setSchemaFields] = useState<SchemaField[]>([]);
  const [builderTab, setBuilderTab] = useState<'public' | 'internal'>('public');
  const [fieldLabel, setFieldLabel] = useState('');
  const [fieldType, setFieldType] = useState('text');
  const [fieldOptions, setFieldOptions] = useState('');
  const [fieldRequired, setFieldRequired] = useState(false);
  const [fieldPlaceholder, setFieldPlaceholder] = useState('');
  const [fieldAcceptCategory, setFieldAcceptCategory] = useState<'all' | 'images' | 'documents'>('all');
  const [fieldMaxFiles, setFieldMaxFiles] = useState<number>(3);
  const [shareWithOtherForm, setShareWithOtherForm] = useState(false);
  const [editingFieldIndex, setEditingFieldIndex] = useState<number | null>(null);
  const [draggingFieldIdx, setDraggingFieldIdx] = useState<number | null>(null);
  const [dragOverFieldIdx, setDragOverFieldIdx] = useState<number | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ label?: string; options?: string }>({});
  const fieldLabelInputRef = useRef<HTMLInputElement>(null);
  const fieldOptionsInputRef = useRef<HTMLInputElement>(null);
  const [isSavingSchema, setIsSavingSchema] = useState(false);

  // Unit deletion state
  const [unitToDelete, setUnitToDelete] = useState<any | null>(null);
  const [deletingUnit, setDeletingUnit] = useState(false);

  // Alert/Notification modal
  const [alertModal, setAlertModal] = useState<{
    title?: string;
    message: string;
    type?: 'error' | 'warning' | 'info' | 'success';
  } | null>(null);

  const fetchDepartments = async () => {
    try {
      const res = await fetch('/api/admin/departments', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (Array.isArray(data)) setDepartments(data);
    } catch (err) {
      console.error('Failed to fetch departments:', err);
    }
  };

  const fetchUnits = async () => {
    try {
      const res = await fetch('/api/admin/units', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (Array.isArray(data)) setUnits(data);
    } catch (err) {
      console.error('Failed to fetch units:', err);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (Array.isArray(data)) setUsersList(data);
    } catch (err) {
      console.error('Failed to fetch users:', err);
    }
  };

  const fetchCustomServices = async () => {
    try {
      const res = await fetch('/api/admin/custom-services', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (Array.isArray(data)) setCustomServices(data);
    } catch (err) {
      console.error('Failed to fetch custom services:', err);
    }
  };

  const refreshAll = () => {
    fetchDepartments();
    fetchUnits();
    fetchUsers();
    if (isAdmin) fetchCustomServices();
  };

  const handleOpenAddCustomService = () => {
    setEditingCustomService(null);
    const defaultUnit = units.find((u) => u.name.toLowerCase().includes('event')) || units[0];
    setCustomServiceForm({
      name: '',
      display_label: '',
      description: '',
      department_id: defaultUnit?.department_id ? String(defaultUnit.department_id) : '',
      target_unit_id: defaultUnit ? String(defaultUnit.id) : '',
      suggested_staff_ids: [],
      routing_target: 'manager',
      is_active: true,
    });
    setCustomServiceModalOpen(true);
  };

  const handleOpenEditCustomService = (service: CustomService) => {
    setEditingCustomService(service);
    const parsedStaffIds: number[] = service.suggested_staff_id
      ? String(service.suggested_staff_id)
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => !isNaN(n) && n > 0)
      : [];

    setCustomServiceForm({
      name: service.name,
      display_label: service.display_label || service.name,
      description: service.description || '',
      department_id: service.department_id ? String(service.department_id) : '',
      target_unit_id: String(service.target_unit_id),
      suggested_staff_ids: parsedStaffIds,
      routing_target: service.routing_target || 'manager',
      is_active: service.is_active,
    });
    setCustomServiceModalOpen(true);
  };

  const handleSaveCustomService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customServiceForm.name.trim() || !customServiceForm.target_unit_id) return;
    setIsSavingCustomService(true);
    try {
      const payload = {
        name: customServiceForm.name.trim(),
        display_label: customServiceForm.display_label.trim() || customServiceForm.name.trim(),
        description: customServiceForm.description.trim(),
        department_id: customServiceForm.department_id ? Number(customServiceForm.department_id) : undefined,
        target_unit_id: Number(customServiceForm.target_unit_id),
        suggested_staff_ids: customServiceForm.suggested_staff_ids,
        suggested_staff_id: customServiceForm.suggested_staff_ids.join(',') || null,
        routing_target: customServiceForm.routing_target,
        is_active: customServiceForm.is_active,
      };

      if (editingCustomService) {
        await fetch(`/api/admin/custom-services/${editingCustomService.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(payload),
        });
      } else {
        await fetch('/api/admin/custom-services', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(payload),
        });
      }

      setCustomServiceModalOpen(false);
      fetchCustomServices();
      setAlertModal({
        title: editingCustomService ? 'Service Updated' : 'Service Created',
        message: `Custom service '${payload.name}' has been saved successfully.`,
        type: 'success',
      });
    } catch (err: any) {
      console.error('Failed to save custom service:', err);
      setAlertModal({
        title: 'Error',
        message: 'Failed to save custom service.',
        type: 'error',
      });
    } finally {
      setIsSavingCustomService(false);
    }
  };

  const handleToggleServiceActive = async (service: CustomService) => {
    try {
      await fetch(`/api/admin/custom-services/${service.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ is_active: !service.is_active }),
      });
      fetchCustomServices();
    } catch (err) {
      console.error('Failed to toggle service status:', err);
    }
  };

  const handleDeleteService = async () => {
    if (!serviceToDelete) return;
    setDeletingService(true);
    try {
      await fetch(`/api/admin/custom-services/${serviceToDelete.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      setServiceToDelete(null);
      fetchCustomServices();
      setAlertModal({
        title: 'Service Deleted',
        message: 'The custom service has been removed.',
        type: 'success',
      });
    } catch (err) {
      console.error('Failed to delete custom service:', err);
      setAlertModal({
        title: 'Error',
        message: 'Failed to delete custom service.',
        type: 'error',
      });
    } finally {
      setDeletingService(false);
    }
  };

  const handleOpenServiceBuilder = (service: CustomService) => {
    const serviceObj = {
      ...service,
      is_custom_service: true,
      name: `[Service] ${service.name}`,
    };
    setSelectedUnit(serviceObj);
    const existing = service.form_schema || [];
    const normalized = existing.map((f: any) => ({
      ...f,
      scope: getFieldScope(f),
    }));
    setSchemaFields(normalized);
    resetFieldForm();
    setActiveTab('builder');
  };

  useEffect(() => {
    if (token) {
      refreshAll();
    }
  }, [token]);

  // Filter accessible units for Head Unit vs Admin
  const accessibleUnits = useMemo(() => {
    if (isAdmin) return units;
    if (isHeadUnit) {
      const filtered = units.filter((u) => {
        if (u.head_id && user?.id && Number(u.head_id) === Number(user.id)) return true;
        if (user?.unit_id && u.id && Number(u.id) === Number(user.unit_id)) return true;
        if (user?.unit && u.name && u.name.toLowerCase().trim() === user.unit.toLowerCase().trim()) return true;
        const managedUnits: string[] = (user as any)?.managed_units || [];
        if (managedUnits.some((m) => m.toLowerCase().trim() === u.name.toLowerCase().trim())) return true;
        const managedUnitIds: number[] = (user as any)?.managed_unit_ids || [];
        if (managedUnitIds.includes(u.id)) return true;
        return false;
      });
      return filtered;
    }
    return [];
  }, [units, user, isAdmin, isHeadUnit]);

  // Toggle unit public visibility directly
  const handleToggleUnitPublic = async (unit: any) => {
    try {
      const nextPublic = (unit.is_public === 0 || unit.is_public === false) ? 1 : 0;
      const res = await fetch(`/api/admin/units/${unit.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: unit.name,
          department_id: unit.department_id ? Number(unit.department_id) : null,
          public_label: unit.public_label || null,
          is_public: nextPublic,
          head_id: unit.head_id ? Number(unit.head_id) : null,
          routing_target: unit.routing_target || 'manager',
          suggested_staff_id: unit.suggested_staff_id || null,
        }),
      });
      if (res.ok) {
        refreshAll();
      }
    } catch (err) {
      console.error('Failed to toggle unit public visibility:', err);
    }
  };

  const getSpecialistDisplayName = (staffIdRaw: any, routingTarget: string = 'manager') => {
    if (!staffIdRaw) {
      if (routingTarget === 'staff') return 'Semua Staf Unit (Auto)';
      return 'Biarkan Ketua Unit Tentukan (Manual)';
    }
    const ids = String(staffIdRaw)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length === 0) {
      if (routingTarget === 'staff') return 'Semua Staf Unit (Auto)';
      return 'Biarkan Ketua Unit Tentukan (Manual)';
    }
    const names = ids
      .map((id) => {
        const found = usersList.find((u) => String(u.id) === String(id));
        return found ? found.name : `Staff #${id}`;
      })
      .filter(Boolean);
    return names.length > 0
      ? names.join(', ')
      : routingTarget === 'staff'
      ? 'Semua Staf Unit (Auto)'
      : 'Biarkan Ketua Unit Tentukan (Manual)';
  };

  const publicFormServicesList = useMemo(() => {
    const list: any[] = [];

    // 1. Base Units (excluding Administrator)
    units
      .filter((u) => u.name !== 'Administrator')
      .forEach((u) => {
        const dept = departments.find((d) => d.id === u.department_id);
        const deptName = u.department_name || dept?.name || 'General';
        const specialistDisplay = getSpecialistDisplayName(u.suggested_staff_id, u.routing_target);
        const qCount = (u.form_schema || []).length;
        list.push({
          id: `unit_${u.id}`,
          itemType: 'unit' as const,
          rawItem: u,
          name: u.name,
          title: u.public_label && u.public_label.trim() ? u.public_label.trim() : u.name,
          unitName: u.name,
          departmentName: deptName,
          departmentId: u.department_id,
          routingTarget: (u.routing_target || 'manager') as 'manager' | 'head_unit' | 'staff',
          suggestedSpecialistDisplay: specialistDisplay,
          headName: u.head_name || null,
          isActive: u.is_public !== 0 && u.is_public !== false,
          questionCount: qCount,
          description: u.public_label && u.public_label !== u.name ? `Unit: ${u.name}` : 'Standard Unit Service',
        });
      });

    // 2. Custom Services
    customServices.forEach((s) => {
      const dept = departments.find((d) => d.id === s.department_id);
      const deptName = s.department_name || dept?.name || 'General';
      const specialistDisplay = s.suggested_staff_name || getSpecialistDisplayName(s.suggested_staff_id, s.routing_target);
      const qCount = (s.form_schema || []).length;
      list.push({
        id: `custom_${s.id}`,
        itemType: 'custom_service' as const,
        rawItem: s,
        name: s.name,
        title: s.display_label || s.name,
        unitName: s.target_unit_name,
        departmentName: deptName,
        departmentId: s.department_id,
        routingTarget: (s.routing_target || 'manager') as 'manager' | 'head_unit' | 'staff',
        suggestedSpecialistDisplay: specialistDisplay,
        headName: null,
        isActive: Boolean(s.is_active),
        questionCount: qCount,
        description: s.description || `Specialized service fulfilled by ${s.target_unit_name}.`,
      });
    });

    return list;
  }, [units, customServices, departments, usersList]);

  const routeStats = useMemo(() => {
    let managerCount = 0;
    let headUnitCount = 0;
    let staffCount = 0;
    let activeCount = 0;

    publicFormServicesList.forEach((item) => {
      if (item.isActive) activeCount++;
      if (item.routingTarget === 'staff') staffCount++;
      else if (item.routingTarget === 'head_unit') headUnitCount++;
      else managerCount++;
    });

    return {
      total: publicFormServicesList.length,
      active: activeCount,
      manager: managerCount,
      headUnit: headUnitCount,
      staff: staffCount,
    };
  }, [publicFormServicesList]);

  const filteredPublicServices = useMemo(() => {
    return publicFormServicesList.filter((item) => {
      if (filterPublicServiceType !== 'all' && item.itemType !== filterPublicServiceType) {
        return false;
      }
      if (filterPublicServiceRoute !== 'all' && item.routingTarget !== filterPublicServiceRoute) {
        return false;
      }
      if (filterPublicServiceDept !== 'all' && String(item.departmentId) !== String(filterPublicServiceDept)) {
        return false;
      }
      if (searchPublicService.trim()) {
        const q = searchPublicService.toLowerCase().trim();
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchUnit = item.unitName.toLowerCase().includes(q);
        const matchDept = item.departmentName.toLowerCase().includes(q);
        const matchSpec = item.suggestedSpecialistDisplay.toLowerCase().includes(q);
        if (!matchTitle && !matchUnit && !matchDept && !matchSpec) {
          return false;
        }
      }
      return true;
    });
  }, [publicFormServicesList, filterPublicServiceType, filterPublicServiceRoute, filterPublicServiceDept, searchPublicService]);

  // For Head Unit: auto-select their first accessible unit and lock to builder view
  useEffect(() => {
    if (isHeadUnit && !isAdmin) {
      setActiveTab('builder');
      if (accessibleUnits.length > 0 && !selectedUnit) {
        handleOpenBuilder(accessibleUnits[0]);
      }
    }
  }, [isHeadUnit, isAdmin, accessibleUnits, selectedUnit]);

  // ==========================================
  // DEPARTMENT HANDLERS
  // ==========================================
  const handleOpenAddDeptModal = () => {
    setEditingDept(null);
    setDeptForm({ name: '', description: '', manager_id: '' });
    setDeptModalOpen(true);
  };

  const handleOpenEditDeptModal = (d: any) => {
    setEditingDept(d);
    setDeptForm({
      name: d.name || '',
      description: d.description || '',
      manager_id: d.manager_id ? String(d.manager_id) : '',
    });
    setDeptModalOpen(true);
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptForm.name.trim()) return;

    setIsSavingDept(true);
    try {
      const endpoint = editingDept ? `/api/admin/departments/${editingDept.id}` : '/api/admin/departments';
      const method = editingDept ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: deptForm.name.trim(),
          description: deptForm.description.trim() || null,
          manager_id: deptForm.manager_id ? Number(deptForm.manager_id) : null,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setDeptModalOpen(false);
        refreshAll();
        setAlertModal({
          title: 'Success',
          message: editingDept ? 'Department updated successfully.' : 'Department created successfully.',
          type: 'success',
        });
      } else {
        setAlertModal({
          title: 'Error',
          message: data.error || 'Failed to save department.',
          type: 'error',
        });
      }
    } catch (err: any) {
      setAlertModal({
        title: 'Error',
        message: err?.message || 'Failed to save department.',
        type: 'error',
      });
    } finally {
      setIsSavingDept(false);
    }
  };

  const confirmDeleteDept = async () => {
    if (!deptToDelete) return;
    setDeletingDept(true);
    try {
      const res = await fetch(`/api/admin/departments/${deptToDelete.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDeptToDelete(null);
        refreshAll();
        setAlertModal({
          title: 'Department Deleted',
          message: 'The department has been removed. Associated units and staff have been unlinked.',
          type: 'success',
        });
      } else {
        setDeptToDelete(null);
        setAlertModal({
          title: 'Error',
          message: data.error || 'Failed to delete department.',
          type: 'error',
        });
      }
    } catch (err: any) {
      setDeptToDelete(null);
      setAlertModal({
        title: 'Error',
        message: err?.message || 'Failed to delete department.',
        type: 'error',
      });
    } finally {
      setDeletingDept(false);
    }
  };

  // ==========================================
  // UNIT CONFIGURATION HANDLERS
  // ==========================================
  const handleOpenConfigUnitModal = (u: any) => {
    setConfiguringUnit(u);
    const parsedStaffIds: number[] = u.suggested_staff_id
      ? String(u.suggested_staff_id)
          .split(',')
          .map((s: string) => Number(s.trim()))
          .filter((n: number) => !isNaN(n) && n > 0)
      : [];

    setUnitConfigForm({
      name: u.name || '',
      department_id: u.department_id ? String(u.department_id) : '',
      public_label: u.public_label || '',
      is_public: u.is_public !== undefined ? Boolean(u.is_public) : true,
      head_id: u.head_id ? String(u.head_id) : '',
      routing_target: u.routing_target || 'manager',
      suggested_staff_ids: parsedStaffIds,
      suggested_staff_id: u.suggested_staff_id ? String(u.suggested_staff_id) : '',
      suggested_staff_name: u.suggested_staff_name || '',
    });
    setUnitConfigModalOpen(true);
  };

  const handleSaveUnitConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configuringUnit) return;

    setIsSavingUnitConfig(true);
    try {
      const res = await fetch(`/api/admin/units/${configuringUnit.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: unitConfigForm.name.trim(),
          department_id: unitConfigForm.department_id ? Number(unitConfigForm.department_id) : null,
          public_label: unitConfigForm.public_label.trim() || null,
          is_public: unitConfigForm.is_public ? 1 : 0,
          head_id: unitConfigForm.head_id ? Number(unitConfigForm.head_id) : null,
          routing_target: unitConfigForm.routing_target || 'manager',
          suggested_staff_ids: unitConfigForm.suggested_staff_ids,
          suggested_staff_id: unitConfigForm.suggested_staff_ids.join(',') || null,
          suggested_staff_name: unitConfigForm.suggested_staff_name || null,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setUnitConfigModalOpen(false);
        refreshAll();
        setAlertModal({
          title: 'Unit Updated',
          message: 'Unit organizational structure and public display settings updated successfully.',
          type: 'success',
        });
      } else {
        setAlertModal({
          title: 'Error',
          message: data.error || 'Failed to update unit settings.',
          type: 'error',
        });
      }
    } catch (err: any) {
      setAlertModal({
        title: 'Error',
        message: err?.message || 'Failed to update unit settings.',
        type: 'error',
      });
    } finally {
      setIsSavingUnitConfig(false);
    }
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitName.trim()) return;

    await fetch('/api/admin/units', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: newUnitName.trim(),
        department_id: newUnitDeptId ? Number(newUnitDeptId) : null,
      }),
    });

    setNewUnitName('');
    setNewUnitDeptId('');
    refreshAll();
  };

  const handleStartRename = (u: any) => {
    setEditingUnitId(u.id);
    setEditingUnitName(u.name);
    setTimeout(() => renameInputRef.current?.focus(), 50);
  };

  const handleRenameUnit = async (id: number) => {
    const trimmed = editingUnitName.trim();
    if (!trimmed) return;
    await fetch(`/api/admin/units/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: trimmed }),
    });
    setEditingUnitId(null);
    setEditingUnitName('');
    refreshAll();
  };

  const confirmDeleteUnit = async () => {
    if (!unitToDelete) return;
    setDeletingUnit(true);
    try {
      const res = await fetch(`/api/admin/units/${unitToDelete.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (selectedUnit?.id === unitToDelete.id) setSelectedUnit(null);
        refreshAll();
        setUnitToDelete(null);
      } else {
        const errorMsg = data.error || 'Failed to delete unit.';
        setUnitToDelete(null);
        setAlertModal({
          title: 'Cannot Delete Unit',
          message: errorMsg,
          type: 'warning',
        });
      }
    } catch (err: any) {
      console.error('Failed to delete unit:', err);
      setUnitToDelete(null);
      setAlertModal({
        title: 'Error',
        message: err?.message || 'Failed to delete unit.',
        type: 'error',
      });
    } finally {
      setDeletingUnit(false);
    }
  };

  // ==========================================
  // FORM BUILDER HANDLERS
  // ==========================================
  const normalizedSavedSchema = (selectedUnit?.form_schema || []).map((f: any) => ({
    ...f,
    scope: getFieldScope(f),
  }));
  const hasUnsavedChanges =
    Boolean(selectedUnit) &&
    JSON.stringify(schemaFields) !== JSON.stringify(normalizedSavedSchema);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const handleDiscardSchemaChanges = () => {
    if (!selectedUnit) return;
    setSchemaFields(normalizedSavedSchema);
    resetFieldForm();
  };

  const handleOpenBuilder = (unit: any) => {
    if (hasUnsavedChanges && selectedUnit && selectedUnit.id !== unit.id) {
      const ok = window.confirm(
        `You have unsaved form changes for "${selectedUnit.name}". Discard unsaved changes and switch to "${unit.name}"?`
      );
      if (!ok) return;
    }
    setSelectedUnit(unit);
    const normalized = (unit.form_schema || []).map((f: any) => ({
      ...f,
      scope: getFieldScope(f),
    }));
    setSchemaFields(normalized);
    resetFieldForm();
    setActiveTab('builder');
  };

  const resetFieldForm = () => {
    setEditingFieldIndex(null);
    setFieldLabel('');
    setFieldType('text');
    setFieldOptions('');
    setFieldRequired(false);
    setFieldPlaceholder('');
    setFieldAcceptCategory('all');
    setFieldMaxFiles(3);
    setShareWithOtherForm(false);
    setFieldErrors({});
  };

  const switchBuilderTab = (tab: 'public' | 'internal') => {
    setBuilderTab(tab);
    resetFieldForm();
  };

  const handleAddField = () => {
    const isOptionsType = ['select', 'radio', 'checkbox'].includes(fieldType);
    const parsedOptions = isOptionsType ? fieldOptions.split(',').map((o) => o.trim()).filter(Boolean) : undefined;
    const errors: { label?: string; options?: string } = {};

    if (fieldType !== 'divider' && !fieldLabel.trim()) {
      errors.label = 'Field Label is required. Please enter a field name.';
    }
    if (isOptionsType && (!parsedOptions || parsedOptions.length === 0)) {
      errors.options = 'At least one option (comma-separated) is required.';
    }

    if (errors.label || errors.options) {
      setFieldErrors(errors);
      if (errors.label) {
        fieldLabelInputRef.current?.focus();
      } else if (errors.options) {
        fieldOptionsInputRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    const effectiveLabel =
      fieldType === 'divider'
        ? fieldPlaceholder.trim()
        : fieldLabel.trim();
    const fieldId = (effectiveLabel || 'divider').toLowerCase().replace(/[^a-z0-9]/g, '_');

    const targetScope: 'public' | 'internal' | 'both' = shareWithOtherForm
      ? 'both'
      : builderTab === 'public'
      ? 'public'
      : 'internal';

    const newField: SchemaField = {
      id: editingFieldIndex !== null ? schemaFields[editingFieldIndex].id : `${fieldId}${fieldType === 'divider' ? `_${Date.now().toString().slice(-4)}` : ''}`,
      label: effectiveLabel,
      type: fieldType,
      options: parsedOptions,
      required: fieldType === 'divider' ? false : fieldRequired,
      placeholder: fieldType === 'divider' ? undefined : (fieldPlaceholder.trim() || undefined),
      scope: targetScope,
      ...(fieldType === 'file'
        ? {
            accept_category: fieldAcceptCategory,
            max_files: Math.min(5, Math.max(1, Number(fieldMaxFiles) || 3)),
          }
        : {}),
    };

    if (editingFieldIndex !== null) {
      const updatedFields = [...schemaFields];
      updatedFields[editingFieldIndex] = newField;
      setSchemaFields(updatedFields);
      setEditingFieldIndex(null);
    } else {
      setSchemaFields([...schemaFields, newField]);
    }

    resetFieldForm();
  };

  const handleEditField = (index: number) => {
    const field = schemaFields[index];
    if (!field) return;
    if (field.type === 'divider') {
      const existingTitle =
        field.label && field.label.toLowerCase() !== 'divider'
          ? field.label
          : field.placeholder || '';
      setFieldLabel('');
      setFieldPlaceholder(existingTitle);
    } else {
      setFieldLabel(field.label);
      setFieldPlaceholder(field.placeholder || '');
    }
    setFieldType(field.type);
    setFieldOptions(field.options ? field.options.join(', ') : '');
    setFieldRequired(field.required);
    setFieldAcceptCategory(field.accept_category || 'all');
    setFieldMaxFiles(field.max_files || 3);
    setShareWithOtherForm(field.scope === 'both');
    setEditingFieldIndex(index);
    setTimeout(() => {
      document.getElementById('field-editor-panel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  };

  const handleMoveFieldInTab = (indexInSchema: number, direction: 'up' | 'down') => {
    const currentTabFields = schemaFields.filter((f) =>
      builderTab === 'public' ? getFieldScope(f) !== 'internal' : getFieldScope(f) !== 'public'
    );
    const targetField = schemaFields[indexInSchema];
    if (!targetField) return;
    const tabIdx = currentTabFields.findIndex((f) => f.id === targetField.id);
    if (tabIdx === -1) return;
    if (direction === 'up' && tabIdx === 0) return;
    if (direction === 'down' && tabIdx === currentTabFields.length - 1) return;

    const swapWithField = currentTabFields[direction === 'up' ? tabIdx - 1 : tabIdx + 1];
    const idxA = indexInSchema;
    const idxB = schemaFields.findIndex((f) => f.id === swapWithField.id);
    if (idxB === -1) return;

    const next = [...schemaFields];
    const temp = next[idxA];
    next[idxA] = next[idxB];
    next[idxB] = temp;
    setSchemaFields(next);
  };

  const handleRemoveField = (index: number) => {
    setSchemaFields(schemaFields.filter((_, i) => i !== index));
    if (editingFieldIndex === index) {
      resetFieldForm();
    }
  };

  const handleDuplicateField = (index: number) => {
    const source = schemaFields[index];
    if (!source) return;
    const uniqueSuffix = Date.now().toString().slice(-4);
    const cloned: SchemaField = {
      ...source,
      id: `${source.id}_copy_${uniqueSuffix}`,
      label:
        source.type === 'divider'
          ? source.label
          : source.label
          ? `${source.label} (Copy)`
          : 'Field (Copy)',
      options: source.options ? [...source.options] : undefined,
    };
    const next = [...schemaFields];
    next.splice(index + 1, 0, cloned);
    setSchemaFields(next);
  };

  const handleDropFieldReorder = (sourceRawIdx: number, targetRawIdx: number) => {
    if (sourceRawIdx === targetRawIdx || sourceRawIdx < 0 || targetRawIdx < 0) return;
    const next = [...schemaFields];
    const [moved] = next.splice(sourceRawIdx, 1);
    if (!moved) return;
    next.splice(targetRawIdx, 0, moved);
    setSchemaFields(next);
    if (editingFieldIndex === sourceRawIdx) {
      setEditingFieldIndex(targetRawIdx);
    }
  };

  const handleSaveSchema = async () => {
    if (!selectedUnit) return;
    setIsSavingSchema(true);
    try {
      if (selectedUnit.is_custom_service) {
        await fetch(`/api/admin/custom-services/${selectedUnit.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ form_schema: schemaFields }),
        });
      } else {
        await fetch(`/api/admin/units/${selectedUnit.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ form_schema: schemaFields }),
        });
      }

      setSelectedUnit({
        ...selectedUnit,
        form_schema: schemaFields,
      });

      refreshAll();
      setAlertModal({
        title: 'Form Schema Saved',
        message: 'The form schema has been saved successfully!',
        type: 'success',
      });
    } catch (err: any) {
      console.error('Failed to save schema:', err);
      setAlertModal({
        title: 'Error',
        message: 'Failed to save form schema.',
        type: 'error',
      });
    } finally {
      setIsSavingSchema(false);
    }
  };

  // Managers/Admin list for department manager selection
  const managerCandidates = usersList.filter((u) => ['manager', 'admin'].includes(u.role));

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shadow-inner shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
              {isHeadUnit && !isAdmin ? 'Form Builder' : 'Organization Structure & Units'}
            </h1>
            <p className="text-xs md:text-sm text-slate-500 font-medium mt-0.5">
              {isHeadUnit && !isAdmin
                ? 'Manage dynamic form schemas and additional requirements for your unit.'
                : 'Manage departments, unit public labels, visibility, unit heads, and custom dynamic forms.'}
            </p>
          </div>
        </div>

        {/* Tab switch for Admin */}
        {isAdmin && (
          <div className="flex flex-wrap items-center bg-slate-100 p-1.5 rounded-2xl border border-slate-200/80 gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('public_services')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition-all ${
                activeTab === 'public_services'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>Public Form Services</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'public_services' ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-600'
              }`}>
                {publicFormServicesList.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('structure')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition-all ${
                activeTab === 'structure'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Departments & Units</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('services')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition-all ${
                activeTab === 'services'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Custom Services</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('builder')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs transition-all ${
                activeTab === 'builder'
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span>Form Builder</span>
            </button>
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* TAB 0: PUBLIC FORM SERVICES OVERVIEW (ADMIN ONLY)         */}
      {/* ========================================================= */}
      {isAdmin && activeTab === 'public_services' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Top KPI Metrics Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Total Public Services</p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-black text-slate-900">{routeStats.total}</span>
                  <span className="text-xs font-bold text-emerald-600">({routeStats.active} Active)</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-inner">
                <LayoutGrid className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Manager Review</p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-black text-blue-600">{routeStats.manager}</span>
                  <span className="text-[10px] font-bold text-slate-400">Standard route</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-inner">
                <Building2 className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Direct to Unit Head</p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-black text-teal-600">{routeStats.headUnit}</span>
                  <span className="text-[10px] font-bold text-teal-600">Bypasses Manager</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center font-bold shadow-inner">
                <Crown className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">Direct to Staff</p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-black text-amber-600">{routeStats.staff}</span>
                  <span className="text-[10px] font-bold text-amber-600">Auto-Approve</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shadow-inner">
                <Zap className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Action & Filter Bar */}
          <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-100 shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Search Bar */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchPublicService}
                  onChange={(e) => setSearchPublicService(e.target.value)}
                  placeholder="Search service name, fulfillment unit, specialist, or department..."
                  className="input input-sm w-full pl-10 pr-9 h-10 rounded-2xl bg-slate-50 border-slate-200 focus:bg-white text-xs font-medium placeholder:text-slate-400"
                />
                {searchPublicService && (
                  <button
                    type="button"
                    onClick={() => setSearchPublicService('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenAddCustomService}
                  className="btn bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs rounded-xl h-10 px-4 border-none shadow-md shadow-purple-500/20 flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>New Custom Service</span>
                </button>
                <a
                  href="/"
                  target="_blank"
                  rel="noreferrer"
                  className="btn bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-900 border border-slate-200 hover:border-slate-300 font-extrabold text-xs rounded-xl h-10 px-3.5 flex items-center gap-1.5 shadow-xs transition-all"
                  title="View live public form in new tab"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Public Form</span>
                </a>
              </div>
            </div>

            {/* Quick Filters */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">Filter:</span>

              {/* Type Filter */}
              <div className="join bg-slate-100 p-0.5 rounded-xl border border-slate-200/60">
                <button
                  type="button"
                  onClick={() => setFilterPublicServiceType('all')}
                  className={`join-item btn btn-xs border-none font-bold text-[11px] h-7 px-3 rounded-lg ${
                    filterPublicServiceType === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'bg-transparent text-slate-500'
                  }`}
                >
                  All ({publicFormServicesList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterPublicServiceType('unit')}
                  className={`join-item btn btn-xs border-none font-bold text-[11px] h-7 px-3 rounded-lg ${
                    filterPublicServiceType === 'unit' ? 'bg-white text-blue-600 shadow-xs' : 'bg-transparent text-slate-500'
                  }`}
                >
                  Base Units ({publicFormServicesList.filter((i) => i.itemType === 'unit').length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterPublicServiceType('custom_service')}
                  className={`join-item btn btn-xs border-none font-bold text-[11px] h-7 px-3 rounded-lg ${
                    filterPublicServiceType === 'custom_service' ? 'bg-white text-purple-600 shadow-xs' : 'bg-transparent text-slate-500'
                  }`}
                >
                  Custom Services ({publicFormServicesList.filter((i) => i.itemType === 'custom_service').length})
                </button>
              </div>

              {/* Route Filter */}
              <select
                value={filterPublicServiceRoute}
                onChange={(e) => setFilterPublicServiceRoute(e.target.value as any)}
                className="select select-xs select-bordered h-7 rounded-xl text-[11px] font-bold bg-white text-slate-700"
              >
                <option value="all">All Workflow Routes</option>
                <option value="manager">🏢 Dept. Manager Review</option>
                <option value="head_unit">👑 Direct to Head Unit</option>
                <option value="staff">⚡ Direct to Staff</option>
              </select>

              {/* Department Filter */}
              {departments.length > 0 && (
                <select
                  value={filterPublicServiceDept}
                  onChange={(e) => setFilterPublicServiceDept(e.target.value)}
                  className="select select-xs select-bordered h-7 rounded-xl text-[11px] font-bold bg-white text-slate-700"
                >
                  <option value="all">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              )}

              {(searchPublicService || filterPublicServiceType !== 'all' || filterPublicServiceRoute !== 'all' || filterPublicServiceDept !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchPublicService('');
                    setFilterPublicServiceType('all');
                    setFilterPublicServiceRoute('all');
                    setFilterPublicServiceDept('all');
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:text-rose-800 hover:underline ml-auto"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {/* Unified Cards Grid */}
          {filteredPublicServices.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 border border-slate-100 text-center space-y-3 shadow-sm">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <Search className="w-6 h-6" />
              </div>
              <h3 className="text-base font-extrabold text-slate-800">No Services Found</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                No services or units match your current search and filters. Please refine your query or click Reset Filters.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredPublicServices.map((item) => {
                const isCustom = item.itemType === 'custom_service';
                const deptColorClass = item.departmentName.toLowerCase().includes('design')
                  ? 'bg-purple-50 text-purple-700 border-purple-200/80'
                  : 'bg-blue-50 text-blue-700 border-blue-200/80';

                return (
                  <div
                    key={item.id}
                    className={`bg-white rounded-3xl p-5 border transition-all flex flex-col justify-between shadow-md hover:shadow-lg ${
                      item.isActive
                        ? isCustom
                          ? 'border-purple-100 hover:border-purple-300'
                          : 'border-slate-200/90 hover:border-blue-300'
                        : 'border-slate-200 bg-slate-50/70 opacity-75'
                    }`}
                  >
                    <div className="space-y-3.5">
                      {/* Top Row: Department Tag & Public Active Toggle */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`text-[9px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg border ${deptColorClass}`}>
                            {item.departmentName}
                          </span>
                          <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                            isCustom
                              ? 'bg-purple-100/70 text-purple-800 border-purple-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}>
                            {isCustom ? (
                              <>
                                <Sparkles className="w-2.5 h-2.5 text-purple-600" />
                                <span>Custom Service</span>
                              </>
                            ) : (
                              <span>Base Unit</span>
                            )}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (item.itemType === 'unit') {
                              handleToggleUnitPublic(item.rawItem);
                            } else {
                              handleToggleServiceActive(item.rawItem);
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black transition-all border ${
                            item.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-200/80 text-slate-500 border-slate-300 hover:bg-slate-300/80'
                          }`}
                          title={item.isActive ? 'Service Active on Public Form (Click to hide)' : 'Service Hidden (Click to activate)'}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${item.isActive ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                          <span>{item.isActive ? 'PUBLIC ACTIVE' : 'HIDDEN'}</span>
                        </button>
                      </div>

                      {/* Service Title & Subtitle */}
                      <div>
                        <div className="flex items-center gap-2">
                          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            isCustom ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
                          }`}>
                            {isCustom ? <Camera className="w-4 h-4" /> : <Layers className="w-4 h-4" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="text-base font-extrabold text-slate-900 tracking-tight leading-snug truncate" title={item.title}>
                              {item.title}
                            </h3>
                            {item.title !== item.unitName && (
                              <p className="text-[11px] font-semibold text-slate-400">
                                Unit: {item.unitName}
                              </p>
                            )}
                          </div>
                        </div>
                        {item.description && (
                          <p className="text-xs text-slate-500 mt-2 line-clamp-2 leading-relaxed">
                            {item.description}
                          </p>
                        )}
                      </div>

                      {/* Routing & Assignment Info (Gambar 3 Format) */}
                      <div className="space-y-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 font-semibold text-[11px] shrink-0">Fulfillment Unit:</span>
                          <span className="font-extrabold text-slate-800 bg-white px-2 py-0.5 rounded-md border border-slate-200/80 truncate max-w-[190px]" title={item.unitName}>
                            {item.unitName}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 font-semibold text-[11px] shrink-0">Suggested Specialist:</span>
                          <span className="font-extrabold text-indigo-700 bg-indigo-50/70 px-2 py-0.5 rounded-md border border-indigo-100 truncate max-w-[190px]" title={item.suggestedSpecialistDisplay}>
                            {item.suggestedSpecialistDisplay}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 font-semibold text-[11px] shrink-0">Workflow Route:</span>
                          <span className={`font-black text-[10px] px-2 py-0.5 rounded-md border shrink-0 ${
                            item.routingTarget === 'staff'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : item.routingTarget === 'head_unit'
                              ? 'bg-teal-50 text-teal-800 border-teal-200'
                              : 'bg-blue-50 text-blue-800 border-blue-200'
                          }`}>
                            {item.routingTarget === 'staff'
                              ? `⚡ Direct to Staff`
                              : item.routingTarget === 'head_unit'
                              ? `👑 Direct to Head Unit${item.headName ? ` (${item.headName})` : ''}`
                              : '🏢 Dept. Manager Review'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 font-semibold text-[11px] shrink-0">Dynamic Intake Questions:</span>
                          <span className="font-black text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-100 shrink-0">
                            {item.questionCount} {item.questionCount === 1 ? 'question' : 'questions'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Card Actions */}
                    <div className="flex items-center justify-between gap-2 pt-3.5 mt-3.5 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          if (item.itemType === 'unit') {
                            handleOpenBuilder(item.rawItem);
                          } else {
                            handleOpenServiceBuilder(item.rawItem);
                          }
                        }}
                        className="btn btn-xs bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200/80 rounded-xl font-bold flex items-center gap-1.5 h-8 px-3"
                        title="Manage dynamic intake questions"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>Questions ({item.questionCount})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (item.itemType === 'unit') {
                            handleOpenConfigUnitModal(item.rawItem);
                          } else {
                            handleOpenEditCustomService(item.rawItem);
                          }
                        }}
                        className="btn btn-xs bg-blue-600 hover:bg-blue-700 text-white border-none rounded-xl font-bold flex items-center gap-1.5 h-8 px-3.5 shadow-sm shadow-blue-500/20"
                        title="Quick edit workflow route & specialist staff"
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                        <span>Quick Edit</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 1: DEPARTMENTS & ORG STRUCTURE (ADMIN ONLY)           */}
      {/* ========================================================= */}
      {isAdmin && activeTab === 'structure' && (
        <div className="space-y-10 animate-in fade-in duration-200">
          {/* SECTION 1: DEPARTMENTS */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-blue-600" />
                  Departments (Jabatan)
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Departments group multiple units together under a supervising Manager (e.g., Design Department, Corp. Comm.).
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenAddDeptModal}
                className="btn bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl h-10 px-4 border-none shadow-md shadow-blue-500/20 flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Department</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {departments.map((dept) => (
                <div
                  key={dept.id}
                  className="bg-white rounded-3xl p-6 border border-slate-100 shadow-xl shadow-slate-200/50 flex flex-col justify-between hover:border-blue-200 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="inline-block px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-extrabold uppercase tracking-wider mb-1.5 border border-blue-100">
                          Dept #{dept.id}
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900">{dept.name}</h3>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditDeptModal(dept)}
                          className="btn btn-ghost btn-xs text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg p-1.5"
                          title="Edit Department"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeptToDelete(dept)}
                          className="btn btn-ghost btn-xs text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg p-1.5"
                          title="Delete Department"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {dept.description && (
                      <p className="text-xs text-slate-500 font-medium leading-relaxed">{dept.description}</p>
                    )}

                    <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                        <Crown className="w-3.5 h-3.5 text-amber-500" />
                        <span>Manager:</span>
                        <span className="text-blue-700 font-extrabold">
                          {dept.manager_name ? dept.manager_name : 'No Manager Assigned'}
                        </span>
                      </div>
                      {dept.manager_email && (
                        <div className="text-[10px] text-slate-400 pl-5">{dept.manager_email}</div>
                      )}
                    </div>

                    <div className="pt-2">
                      <div className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-2">
                        Units under this department ({dept.units?.length || 0}):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {dept.units && dept.units.length > 0 ? (
                          dept.units.map((u: any) => (
                            <span
                              key={u.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold border border-slate-200"
                            >
                              <span>{u.name}</span>
                              {u.head_name && (
                                <span className="text-[10px] text-amber-600 font-extrabold" title={`Head: ${u.head_name}`}>
                                  (Head: {u.head_name.split(' ')[0]})
                                </span>
                              )}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-slate-400 italic">No units assigned yet.</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                    <span>{dept.units_count || 0} Units</span>
                    <span>{dept.staff_count || 0} Staff members</span>
                  </div>
                </div>
              ))}

              {departments.length === 0 && (
                <div className="col-span-full bg-slate-50 border-2 border-dashed border-slate-200 rounded-3xl p-8 text-center text-slate-500 font-medium">
                  No departments found. Click "+ Add Department" above to create one.
                </div>
              )}
            </div>
          </div>

          {/* SECTION 2: UNITS CONFIGURATION & PUBLIC DISPLAY */}
          <div className="space-y-4 pt-4 border-t border-slate-200/80">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Tag className="w-5 h-5 text-indigo-600" />
                  Units & Public Display Settings
                </h2>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  Configure department assignments, custom public display names, visibility on the client request form, and Unit Heads.
                </p>
              </div>

              {/* Quick Add Unit form */}
              <form onSubmit={handleAddUnit} className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="New Unit Name..."
                  value={newUnitName}
                  onChange={(e) => setNewUnitName(e.target.value)}
                  className="input input-bordered input-sm bg-white border-slate-200 rounded-xl text-xs font-medium h-9 w-40 focus:border-blue-600"
                />
                <select
                  value={newUnitDeptId}
                  onChange={(e) => setNewUnitDeptId(e.target.value)}
                  className="select select-bordered select-sm bg-white border-slate-200 rounded-xl text-xs h-9 font-medium"
                >
                  <option value="">No Department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm bg-blue-600 hover:bg-blue-700 border-blue-600 text-white rounded-xl h-9 px-3"
                  title="Add Unit"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </form>
            </div>

            <div className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/50 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="table w-full">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-4 pl-6">Unit Name (Internal)</th>
                      <th className="py-4">Department</th>
                      <th className="py-4">Public Display Label</th>
                      <th className="py-4">Public Form Visibility</th>
                      <th className="py-4">Unit Head</th>
                      <th className="py-4">Staff Count</th>
                      <th className="py-4 pr-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                    {units.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-4 pl-6 font-bold text-slate-900">
                          {editingUnitId === u.id ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                ref={renameInputRef}
                                type="text"
                                value={editingUnitName}
                                onChange={(e) => setEditingUnitName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleRenameUnit(u.id);
                                  if (e.key === 'Escape') {
                                    setEditingUnitId(null);
                                    setEditingUnitName('');
                                  }
                                }}
                                className="input input-bordered input-xs bg-white border-blue-300 rounded-lg h-8 text-xs font-bold w-40"
                              />
                              <button
                                onClick={() => handleRenameUnit(u.id)}
                                className="btn btn-xs bg-blue-600 text-white rounded-lg w-7 h-7 p-0"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  setEditingUnitId(null);
                                  setEditingUnitName('');
                                }}
                                className="btn btn-xs btn-ghost text-slate-400 rounded-lg w-7 h-7 p-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span>{u.name}</span>
                              <button
                                onClick={() => handleStartRename(u)}
                                className="text-slate-300 hover:text-slate-600 transition-colors"
                                title="Rename unit"
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </td>

                        <td className="py-4">
                          {u.department_name ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold border border-blue-100">
                              <Building2 className="w-3 h-3" />
                              {u.department_name}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">None</span>
                          )}
                        </td>

                        <td className="py-4">
                          <span className="font-semibold text-slate-800">
                            {u.public_label ? (
                              <span className="text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-100 font-bold">
                                {u.public_label}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">Defaults to "{u.name}"</span>
                            )}
                          </span>
                        </td>

                        <td className="py-4">
                          {u.is_public ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-extrabold">
                              <Eye className="w-3 h-3" />
                              Visible on Public Form
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 border border-slate-200 text-[11px] font-bold">
                              <EyeOff className="w-3 h-3" />
                              Hidden (Internal Only)
                            </span>
                          )}
                        </td>

                        <td className="py-4">
                          {u.head_name ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-extrabold">
                              <Crown className="w-3 h-3 text-amber-500" />
                              {u.head_name}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">Not Assigned</span>
                          )}
                        </td>

                        <td className="py-4 text-slate-600 font-semibold">{u.staff_count || 0}</td>

                        <td className="py-4 pr-6 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenConfigUnitModal(u)}
                              className="btn btn-outline btn-xs border-indigo-200 text-indigo-600 hover:bg-indigo-600 hover:text-white rounded-xl font-bold gap-1"
                              title="Configure Department, Public Label & Head"
                            >
                              <Settings2 className="w-3 h-3" />
                              Configure
                            </button>
                            {u.name !== 'Administrator' && (
                              <button
                                type="button"
                                onClick={() => handleOpenBuilder(u)}
                                className="btn btn-outline btn-xs border-blue-200 text-blue-600 hover:bg-blue-600 hover:text-white rounded-xl font-bold gap-1"
                                title="Open Form Builder for this unit"
                              >
                                <Sliders className="w-3 h-3" />
                                Form
                              </button>
                            )}
                            {u.name !== 'Administrator' && (
                              <button
                                type="button"
                                onClick={() => setUnitToDelete(u)}
                                className="btn btn-ghost btn-xs text-rose-600 hover:bg-rose-50 rounded-xl"
                                title="Delete unit"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: CUSTOM CLIENT SERVICES (ADMIN ONLY)               */}
      {/* ========================================================= */}
      {isAdmin && activeTab === 'services' && (
        <div className="space-y-8 animate-in fade-in duration-200">
          {/* Header Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-100 shadow-xl shadow-slate-200/50 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-bold border border-purple-200/60">
                <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                <span>Client Intake Customization</span>
              </div>
              <h2 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                Custom Client Services
              </h2>
              <p className="text-xs text-slate-500 font-medium leading-relaxed">
                Create dedicated service intake buttons for clients (e.g., <strong>Photography</strong>) without creating new organizational units.
                Requests automatically route to the fulfillment unit (e.g., <strong>Events Management</strong>) and notify the Unit Head for assignment.
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenAddCustomService}
              className="btn bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs rounded-2xl h-11 px-5 border-none shadow-lg shadow-purple-500/25 flex items-center gap-2 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Custom Service</span>
            </button>
          </div>

          {/* Services Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {customServices.map((service) => {
              const questionCount = service.form_schema?.length || 0;
              return (
                <div
                  key={service.id}
                  className={`bg-white rounded-3xl p-6 border transition-all flex flex-col justify-between shadow-xl ${
                    service.is_active
                      ? 'border-slate-100 shadow-slate-200/50 hover:border-purple-200'
                      : 'border-slate-200/60 bg-slate-50/60 opacity-80'
                  }`}
                >
                  <div className="space-y-4">
                    {/* Top Row: Department Tag & Status Toggle */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-100">
                        {service.department_name || 'CORPORATE EVENT'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleServiceActive(service)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black transition-colors ${
                          service.is_active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-200/70 text-slate-500 border border-slate-300'
                        }`}
                        title={service.is_active ? 'Active on Public Form (Click to hide)' : 'Hidden (Click to show)'}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${service.is_active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                        <span>{service.is_active ? 'PUBLIC ACTIVE' : 'HIDDEN'}</span>
                      </button>
                    </div>

                    {/* Service Name & Description */}
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                          <Camera className="w-4 h-4" />
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900 tracking-tight">
                          {service.display_label || service.name}
                        </h3>
                      </div>
                      <p className="text-xs text-slate-500 mt-2 line-clamp-2 leading-relaxed">
                        {service.description || 'No description provided.'}
                      </p>
                    </div>

                    {/* Routing & Assignment Info */}
                    <div className="space-y-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-semibold text-[11px]">Fulfillment Unit:</span>
                        <span className="font-extrabold text-slate-800 bg-white px-2 py-0.5 rounded-md border border-slate-200/80">
                          {service.target_unit_name}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-semibold text-[11px]">Suggested Specialist:</span>
                        <span className="font-extrabold text-indigo-700 bg-indigo-50/70 px-2 py-0.5 rounded-md border border-indigo-100">
                          {service.suggested_staff_name || 'Unit Head Assigns'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-semibold text-[11px]">Workflow Route:</span>
                        <span className={`font-black text-[10px] px-2 py-0.5 rounded-md border ${
                          service.routing_target === 'staff'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : service.routing_target === 'head_unit'
                            ? 'bg-teal-50 text-teal-800 border-teal-200'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}>
                          {service.routing_target === 'staff'
                            ? `⚡ Direct to Staff (${service.suggested_staff_name || 'Staff'})`
                            : service.routing_target === 'head_unit'
                            ? '👑 Direct to Head Unit'
                            : '🏢 Dept. Manager Review'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-semibold text-[11px]">Dynamic Intake Questions:</span>
                        <span className="font-black text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-100">
                          {questionCount} {questionCount === 1 ? 'question' : 'questions'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleOpenServiceBuilder(service)}
                      className="btn btn-xs bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200/80 rounded-xl font-bold flex items-center gap-1.5 h-8 px-3"
                      title="Configure dynamic questions for this service"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Questions ({questionCount})</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEditCustomService(service)}
                        className="btn btn-ghost btn-xs text-slate-600 hover:text-indigo-600 rounded-xl h-8 px-2.5 font-bold"
                        title="Edit service details"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setServiceToDelete(service)}
                        className="btn btn-ghost btn-xs text-rose-500 hover:bg-rose-50 rounded-xl h-8 px-2"
                        title="Delete custom service"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {customServices.length === 0 && (
              <div className="col-span-full bg-white rounded-3xl p-12 border border-slate-100 text-center shadow-xl shadow-slate-200/50 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center mx-auto">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h3 className="text-base font-extrabold text-slate-800">No Custom Services Configured</h3>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Click 'Add Custom Service' above to create custom buttons like Photography for clients.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: FORM BUILDER VIEW (VERTICAL STACK LAYOUT)          */}
      {/* ========================================================= */}
      {(isHeadUnit || activeTab === 'builder') && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* 1. TOP CARD: MY UNITS / SELECT UNIT */}
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-xl shadow-slate-200/50">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {isHeadUnit && !isAdmin ? (accessibleUnits.length > 1 ? 'My Units' : 'My Unit') : 'Select Unit'}
                  </h2>
                  <p className="text-xs text-slate-400 font-medium">
                    Select a unit below to configure its dynamic intake and task forms.
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1.5 rounded-xl self-start sm:self-auto border border-slate-200/60">
                {accessibleUnits.length} {accessibleUnits.length === 1 ? 'Unit' : 'Units'}
              </span>
            </div>

            {/* Grid of Unit Selection Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {accessibleUnits.map((u) => {
                const isSelected = selectedUnit?.id === u.id;
                const pubCount = (u.form_schema || []).filter((f: any) => getFieldScope(f) !== 'internal').length;
                const intCount = (u.form_schema || []).filter((f: any) => getFieldScope(f) !== 'public').length;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleOpenBuilder(u)}
                    className={`p-4 rounded-2xl border text-left transition-all relative overflow-hidden group ${
                      isSelected
                        ? 'bg-blue-50/70 border-blue-500 shadow-md shadow-blue-500/10 ring-2 ring-blue-500/20'
                        : 'bg-slate-50/80 border-slate-200/80 hover:bg-white hover:border-slate-300 hover:shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-bold text-sm truncate ${
                          isSelected ? 'text-blue-900' : 'text-slate-800'
                        }`}
                      >
                        {u.name}
                      </span>
                      {isSelected && (
                        <span className="flex items-center gap-1 text-[11px] font-black text-blue-600 bg-blue-100/80 px-2 py-0.5 rounded-lg shrink-0">
                          <Check className="w-3 h-3 stroke-[3]" /> Active
                        </span>
                      )}
                    </div>

                    {u.department_name && (
                      <div className="text-[11px] text-slate-500 font-semibold mt-1 truncate">
                        🏢 {u.department_name}
                      </div>
                    )}

                    <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-slate-200/60 text-[10px] font-bold">
                      <span className="text-blue-600">🌐 {pubCount} Public</span>
                      <span className="text-slate-300">•</span>
                      <span className="text-purple-600">🏢 {intCount} Internal</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. MAIN SECTION: FORM BUILDER WORKBENCH (FULL WIDTH) */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-xl shadow-slate-200/50 p-6 md:p-8">
            {selectedUnit ? (
              <div className="space-y-6">
                {/* Header Bar with Save Button */}
                <div className="flex flex-col md:flex-row md:items-center justify-between pb-5 border-b border-slate-100 gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100">
                        Dynamic Form Builder
                      </span>
                      <h2 className="text-xl md:text-2xl font-black text-slate-900">
                        {selectedUnit.name}
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500 font-medium mt-1">
                      Customize dynamic form fields for public client requests and internal staff tasks for this unit.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {hasUnsavedChanges && (
                      <button
                        type="button"
                        onClick={handleDiscardSchemaChanges}
                        disabled={isSavingSchema}
                        className="btn btn-ghost text-slate-500 hover:text-rose-600 hover:bg-rose-50 font-bold text-xs rounded-xl h-11 px-4"
                      >
                        Discard
                      </button>
                    )}
                    <button
                      onClick={handleSaveSchema}
                      disabled={isSavingSchema || !hasUnsavedChanges}
                      className={`btn font-extrabold text-xs rounded-xl px-6 h-11 border shrink-0 flex items-center gap-2 transition-all ${
                        hasUnsavedChanges
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-lg shadow-emerald-500/30 ring-2 ring-emerald-500/20'
                          : 'bg-slate-100 text-slate-400 border-slate-200 shadow-none disabled:bg-slate-100 disabled:text-slate-400'
                      }`}
                    >
                      {isSavingSchema ? (
                        <>
                          <span className="loading loading-spinner loading-xs" />
                          <span>Saving...</span>
                        </>
                      ) : hasUnsavedChanges ? (
                        <>
                          <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse" />
                          <Check className="w-4 h-4 stroke-[2.5]" />
                          <span>Save &amp; Publish Form</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4 stroke-[2.5]" />
                          <span>All Changes Saved</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* PRIMARY TABS: PUBLIC INTAKE vs INTERNAL STAFF TASK */}
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-px">
                  <button
                    type="button"
                    onClick={() => switchBuilderTab('public')}
                    className={`flex items-center gap-2.5 px-5 py-3 border-b-2 font-bold text-xs sm:text-sm transition-all -mb-px rounded-t-xl ${
                      builderTab === 'public'
                        ? 'border-blue-600 text-blue-600 bg-blue-50/60 font-black'
                        : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <Globe className="w-4 h-4" />
                    <span>🌐 Client Intake Form</span>
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        builderTab === 'public' ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {schemaFields.filter((f) => getFieldScope(f) !== 'internal').length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => switchBuilderTab('internal')}
                    className={`flex items-center gap-2.5 px-5 py-3 border-b-2 font-bold text-xs sm:text-sm transition-all -mb-px rounded-t-xl ${
                      builderTab === 'internal'
                        ? 'border-purple-600 text-purple-600 bg-purple-50/60 font-black'
                        : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                    <span>🏢 Internal Staff Task Form</span>
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        builderTab === 'internal' ? 'bg-purple-600 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {schemaFields.filter((f) => getFieldScope(f) !== 'public').length}
                    </span>
                  </button>
                </div>

                {/* TAB EXPLANATION BANNER */}
                {builderTab === 'public' ? (
                  <div className="bg-blue-50/60 border border-blue-200/80 rounded-2xl p-4 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                      <Globe className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-xs text-blue-900">
                        🌐 Client Intake Form
                      </h3>
                      <p className="text-[11px] text-blue-700/80 mt-0.5 font-medium leading-relaxed">
                        Fields configured below will be displayed on the Public Portal for clients to fill in when submitting a new job request for this unit.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="bg-purple-50/60 border border-purple-200/80 rounded-2xl p-4 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center shrink-0 mt-0.5">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-xs text-purple-900">
                        🏢 Internal Staff Task Form
                      </h3>
                      <p className="text-[11px] text-purple-700/80 mt-0.5 font-medium leading-relaxed">
                        Fields configured below will be specifically displayed in the <strong>"+ Add Task"</strong> modal when staff or the Head Unit log direct work for this unit (e.g. Content Pillar, Category, Specifications, etc.).
                      </p>
                    </div>
                  </div>
                )}

                {/* WORKBENCH: TOP HORIZONTAL CREATOR + 2-COLUMN SPLIT (FIELDS LEFT, LIVE PREVIEW RIGHT) */}
                <div className="space-y-6">
                  {/* Top Row (Full Width): Horizontal Field Creator / Editor Bar */}
                  <div
                    id="field-editor-panel"
                    className={`p-5 rounded-2xl border transition-all flex flex-col gap-3.5 ${
                      editingFieldIndex !== null
                        ? builderTab === 'public'
                          ? 'bg-blue-50/40 border-blue-300 ring-2 ring-blue-500/20'
                          : 'bg-purple-50/40 border-purple-300 ring-2 ring-purple-500/20'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                      <h3 className="font-bold text-xs text-slate-800 uppercase tracking-widest">
                        {editingFieldIndex !== null
                          ? builderTab === 'public'
                            ? '⚡ Edit Public Form Field'
                            : '⚡ Edit Staff Task Field'
                          : builderTab === 'public'
                          ? '✨ Add Field to Public Form'
                          : '✨ Add Field to Staff Task Form'}
                      </h3>
                      {editingFieldIndex !== null && (
                        <span className="text-[10px] font-bold text-blue-600 bg-blue-100/70 px-2.5 py-0.5 rounded-full">
                          Editing Field #{editingFieldIndex + 1}
                        </span>
                      )}
                    </div>

                    {/* Row 1: Horizontal Input Type Radio Strip */}
                    <div>
                      <label className="label text-[10px] font-bold text-slate-500 uppercase tracking-wider py-0.5">
                        Input Type (Field Type)
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-1.5" role="radiogroup" aria-label="Input Type">
                        {[
                          { value: 'text', label: 'Text', Icon: Type },
                          { value: 'textarea', label: 'Textarea', Icon: AlignLeft },
                          { value: 'number', label: 'Number', Icon: Hash },
                          { value: 'date', label: 'Date', Icon: Calendar },
                          { value: 'time', label: 'Time', Icon: Clock },
                          { value: 'select', label: 'Dropdown', Icon: ChevronDown },
                          { value: 'radio', label: 'Radio', Icon: CircleDot },
                          { value: 'checkbox', label: 'Checkboxes', Icon: CheckSquare },
                          { value: 'file', label: 'File (R2)', Icon: Paperclip },
                          { value: 'divider', label: 'Divider', Icon: Minus },
                        ].map(({ value, label, Icon }) => {
                          const isSelected = fieldType === value;
                          return (
                            <button
                              key={value}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              onClick={() => {
                                setFieldType(value);
                                setFieldErrors({});
                              }}
                              className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                isSelected
                                  ? builderTab === 'public'
                                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                    : 'bg-purple-600 text-white border-purple-600 shadow-xs'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300 hover:bg-blue-50/40'
                              }`}
                            >
                              <Icon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-white' : 'text-slate-400'}`} />
                              <span className="truncate">{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Row 2: Horizontal Field Inputs */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                      {fieldType !== 'divider' && (
                        <div className={
                          ['select', 'radio', 'checkbox'].includes(fieldType)
                            ? 'md:col-span-4'
                            : fieldType === 'file'
                            ? 'md:col-span-3'
                            : 'md:col-span-6'
                        }>
                          <label className={`label text-[10px] font-bold uppercase tracking-wider py-0.5 ${fieldErrors.label ? 'text-rose-600' : 'text-slate-500'}`}>
                            <span>Field Label <span className="text-rose-500">*</span></span>
                          </label>
                          <input
                            ref={fieldLabelInputRef}
                            type="text"
                            placeholder={
                              builderTab === 'public'
                                ? 'e.g. Artwork Dimension (cm), Target Audience'
                                : 'e.g. Content Pillar, Campaign Tag, Asset Format'
                            }
                            value={fieldLabel}
                            onChange={(e) => {
                              setFieldLabel(e.target.value);
                              if (fieldErrors.label && e.target.value.trim()) {
                                setFieldErrors((prev) => ({ ...prev, label: undefined }));
                              }
                            }}
                            className={`input input-bordered rounded-xl w-full text-xs h-10 font-semibold transition-all ${
                              fieldErrors.label
                                ? 'bg-rose-50/40 border-rose-400 ring-2 ring-rose-500/15 focus:border-rose-500'
                                : 'bg-white border-slate-200 focus:border-blue-500'
                            }`}
                          />
                          {fieldErrors.label && (
                            <p className="text-[11px] font-bold text-rose-600 mt-1 flex items-center gap-1">
                              <span>⚠</span>
                              <span>{fieldErrors.label}</span>
                            </p>
                          )}
                        </div>
                      )}

                      {['select', 'radio', 'checkbox'].includes(fieldType) && (
                        <div className="md:col-span-4">
                          <label className={`label text-[10px] font-bold uppercase tracking-wider py-0.5 ${fieldErrors.options ? 'text-rose-600' : 'text-slate-500'}`}>
                            <span>Options (Comma-Separated) <span className="text-rose-500">*</span></span>
                          </label>
                          <input
                            ref={fieldOptionsInputRef}
                            type="text"
                            placeholder="Option 1, Option 2, Option 3"
                            value={fieldOptions}
                            onChange={(e) => {
                              setFieldOptions(e.target.value);
                              if (fieldErrors.options && e.target.value.trim()) {
                                setFieldErrors((prev) => ({ ...prev, options: undefined }));
                              }
                            }}
                            className={`input input-bordered rounded-xl w-full text-xs h-10 font-medium transition-all ${
                              fieldErrors.options
                                ? 'bg-rose-50/40 border-rose-400 ring-2 ring-rose-500/15 focus:border-rose-500'
                                : 'bg-white border-slate-200 focus:border-blue-500'
                            }`}
                          />
                          {fieldErrors.options && (
                            <p className="text-[11px] font-bold text-rose-600 mt-1 flex items-center gap-1">
                              <span>⚠</span>
                              <span>{fieldErrors.options}</span>
                            </p>
                          )}
                        </div>
                      )}

                      {fieldType === 'file' && (
                        <>
                          <div className="md:col-span-3">
                            <label className="label text-[10px] font-bold text-blue-800 uppercase tracking-wider py-0.5">
                              Allowed File Types
                            </label>
                            <select
                              value={fieldAcceptCategory}
                              onChange={(e) => setFieldAcceptCategory(e.target.value as any)}
                              className="select select-bordered bg-white border-blue-200 rounded-xl w-full text-xs h-10 font-medium"
                            >
                              <option value="all">All Supported (Images &amp; Docs)</option>
                              <option value="images">Images Only (JPG, PNG, WebP)</option>
                              <option value="documents">Documents Only (PDF, Office, TXT)</option>
                            </select>
                          </div>
                          <div className="md:col-span-2">
                            <label className="label text-[10px] font-bold text-blue-800 uppercase tracking-wider py-0.5">
                              Max Files
                            </label>
                            <select
                              value={fieldMaxFiles}
                              onChange={(e) => setFieldMaxFiles(Number(e.target.value))}
                              className="select select-bordered bg-white border-blue-200 rounded-xl w-full text-xs h-10 font-medium"
                            >
                              {[1, 2, 3, 4, 5].map((n) => (
                                <option key={n} value={n}>
                                  Up to {n} {n === 1 ? 'file' : 'files'}
                                </option>
                              ))}
                            </select>
                          </div>
                        </>
                      )}

                      <div className={
                        fieldType === 'divider'
                          ? 'md:col-span-6'
                          : ['select', 'radio', 'checkbox', 'file'].includes(fieldType)
                          ? 'md:col-span-4'
                          : 'md:col-span-6'
                      }>
                        <label className="label text-[10px] font-bold text-slate-500 uppercase tracking-wider py-0.5">
                          {fieldType === 'divider' ? 'Divider Title (Optional)' : 'Placeholder / Helper Text'}
                        </label>
                        <input
                          type="text"
                          placeholder={
                            fieldType === 'divider'
                              ? 'e.g. Event Schedule & Venue (leave blank for line only)'
                              : 'e.g. 1920×1080 px or Select category...'
                          }
                          value={fieldPlaceholder}
                          onChange={(e) => setFieldPlaceholder(e.target.value)}
                          className="input input-bordered bg-white border-slate-200 rounded-xl w-full text-xs h-10 font-medium"
                        />
                      </div>

                      {fieldType === 'divider' && (
                        <div className="md:col-span-6">
                          <p className="text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200 rounded-xl px-3.5 py-2.5 font-medium h-10 flex items-center">
                            Displays a clean horizontal divider line (with an optional section title) to group long forms neatly.
                          </p>
                        </div>
                      )}
                    </div>

                    {fieldType === 'file' && (
                      <p className="text-[10px] text-blue-700 bg-blue-50/70 border border-blue-200/70 rounded-xl px-3 py-1.5 font-medium">
                        Stored securely in Cloudflare R2. Images ≤2MB (auto-compressed to WebP), Documents ≤5MB. Max 5 files total per public ticket.
                      </p>
                    )}

                    {/* Row 3: Toggles & Submit Action */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70">
                      <div className="flex flex-wrap items-center gap-4">
                        {fieldType !== 'divider' && (
                          <label htmlFor="reqCheck" className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              id="reqCheck"
                              checked={fieldRequired}
                              onChange={(e) => setFieldRequired(e.target.checked)}
                              className="checkbox checkbox-primary checkbox-sm rounded-lg"
                            />
                            <span className="text-xs font-bold text-slate-700">Mandatory (Required Field)</span>
                          </label>
                        )}

                        <label
                          htmlFor="shareOtherFormCheck"
                          className="flex items-center gap-2 px-3 py-1.5 bg-white rounded-xl border border-slate-200/80 cursor-pointer hover:border-slate-300 transition-colors"
                          title={
                            shareWithOtherForm
                              ? 'This field will appear in BOTH forms (Client Intake & Internal Tasks).'
                              : builderTab === 'public'
                              ? 'This field will only appear in the Client Intake Form.'
                              : 'This field will only appear in the Staff Task Form.'
                          }
                        >
                          <input
                            type="checkbox"
                            id="shareOtherFormCheck"
                            checked={shareWithOtherForm}
                            onChange={(e) => setShareWithOtherForm(e.target.checked)}
                            className="checkbox checkbox-sm rounded-lg checkbox-accent"
                          />
                          <span className="text-[11px] font-semibold text-slate-700">
                            {builderTab === 'public'
                              ? '🔄 Also include in Staff Task Form (+ Add Task)'
                              : '🔄 Also include in Client Intake Form'}
                          </span>
                        </label>
                      </div>

                      <div className="flex items-center gap-2">
                        {editingFieldIndex !== null && (
                          <button
                            type="button"
                            onClick={resetFieldForm}
                            className="btn btn-ghost text-slate-500 font-bold text-xs rounded-xl h-10"
                          >
                            Cancel
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleAddField}
                          className={`btn font-bold text-xs rounded-xl px-6 h-10 transition-all ${
                            editingFieldIndex !== null
                              ? builderTab === 'public'
                                ? 'bg-blue-600 hover:bg-blue-700 text-white border-none shadow-sm'
                                : 'bg-purple-600 hover:bg-purple-700 text-white border-none shadow-sm'
                              : builderTab === 'public'
                              ? 'bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-300 shadow-none'
                              : 'bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-300 shadow-none'
                          }`}
                        >
                          {editingFieldIndex !== null
                            ? 'Update Field'
                            : builderTab === 'public'
                            ? '+ Add to Client Form'
                            : '+ Add to Staff Form'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Bottom Row (2 Columns): Left = Fields List (5 cols) | Right = Sticky Live Preview (7 cols) */}
                  {(() => {
                    const displayedFields = schemaFields
                      .map((f, rawIdx) => ({ f, rawIdx }))
                      .filter(({ f }) => (builderTab === 'public' ? getFieldScope(f) !== 'internal' : getFieldScope(f) !== 'public'));

                    return (
                      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                        {/* Left Column: Configured Fields List */}
                        <div className="xl:col-span-5 space-y-3">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <h3 className="font-bold text-xs text-slate-800 uppercase tracking-widest flex items-center gap-2">
                              {builderTab === 'public' ? (
                                <>
                                  <Globe className="w-3.5 h-3.5 text-blue-600" />
                                  <span>Client Intake Fields ({displayedFields.length})</span>
                                </>
                              ) : (
                                <>
                                  <Building2 className="w-3.5 h-3.5 text-purple-600" />
                                  <span>Internal Staff Task Fields ({displayedFields.length})</span>
                                </>
                              )}
                            </h3>
                            <div className="flex items-center gap-2 text-[10px] text-slate-500 font-bold">
                              {builderTab === 'public' ? (
                                <>
                                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-500"></span> Public Only</span>
                                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Shared</span>
                                </>
                              ) : (
                                <>
                                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-purple-500"></span> Internal Only</span>
                                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500"></span> Shared</span>
                                </>
                              )}
                            </div>
                          </div>

                          {displayedFields.length === 0 ? (
                            <div className="p-8 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200 text-slate-400 text-xs font-medium">
                              No fields configured for {builderTab === 'public' ? 'Client Intake Form' : 'Internal Staff Task Form'} yet. Use the bar above to add your first field.
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {displayedFields.map(({ f, rawIdx }, tabIdx) => {
                                const isDivider = f.type === 'divider';
                                const isDragging = draggingFieldIdx === rawIdx;
                                const isDragTarget = dragOverFieldIdx === rawIdx && draggingFieldIdx !== null && draggingFieldIdx !== rawIdx;
                                const displayTitle = isDivider
                                  ? (f.label && f.label.toLowerCase() !== 'divider' ? f.label : f.placeholder || 'Horizontal Divider Line')
                                  : f.label;

                                return (
                                <div
                                  key={f.id || rawIdx}
                                  draggable
                                  onDragStart={(e) => {
                                    setDraggingFieldIdx(rawIdx);
                                    e.dataTransfer.effectAllowed = 'move';
                                    e.dataTransfer.setData('text/plain', String(rawIdx));
                                  }}
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                    if (dragOverFieldIdx !== rawIdx) setDragOverFieldIdx(rawIdx);
                                  }}
                                  onDragLeave={() => {
                                    if (dragOverFieldIdx === rawIdx) setDragOverFieldIdx(null);
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    const src = draggingFieldIdx !== null ? draggingFieldIdx : Number(e.dataTransfer.getData('text/plain'));
                                    if (!isNaN(src)) {
                                      handleDropFieldReorder(src, rawIdx);
                                    }
                                    setDraggingFieldIdx(null);
                                    setDragOverFieldIdx(null);
                                  }}
                                  onDragEnd={() => {
                                    setDraggingFieldIdx(null);
                                    setDragOverFieldIdx(null);
                                  }}
                                  className={`flex items-center justify-between gap-2 p-3 rounded-2xl border transition-all select-none ${
                                    isDragging
                                      ? 'opacity-45 scale-[0.99] border-blue-400 bg-blue-50/40'
                                      : isDragTarget
                                      ? 'ring-2 ring-blue-500/70 border-blue-400 bg-blue-50/50'
                                      : editingFieldIndex === rawIdx
                                      ? 'bg-blue-50/60 border-blue-300'
                                      : isDivider
                                      ? 'bg-amber-50/75 border-amber-200/90 hover:border-amber-300'
                                      : 'bg-white border-slate-200 hover:border-slate-300'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 transition-colors shrink-0"
                                      title="Drag to reorder"
                                    >
                                      <GripVertical className="w-4 h-4" />
                                    </span>
                                    <span
                                      className={`w-6 h-6 rounded-lg font-extrabold text-[11px] flex items-center justify-center shrink-0 ${
                                        isDivider
                                          ? 'bg-amber-200/70 text-amber-900'
                                          : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      {tabIdx + 1}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className={`font-bold text-xs break-words ${isDivider ? 'text-amber-950' : 'text-slate-900'}`}>
                                          {displayTitle}
                                        </span>
                                        {isDivider && (
                                          <span className="text-[9px] text-amber-800 font-black uppercase tracking-wider bg-amber-100 px-1.5 py-0.5 rounded-md border border-amber-300/80">
                                            — Divider
                                          </span>
                                        )}
                                        {!isDivider && f.required && (
                                          <span className="text-[9px] text-rose-600 font-black uppercase tracking-wider bg-rose-50 px-1.5 py-0.5 rounded-md border border-rose-100">
                                            Req
                                          </span>
                                        )}
                                        {getFieldScope(f) === 'both' ? (
                                          <span className="text-[9px] bg-emerald-50 text-emerald-700 font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md border border-emerald-200">
                                            🔄 Shared
                                          </span>
                                        ) : getFieldScope(f) === 'internal' ? (
                                          <span className="text-[9px] bg-purple-50 text-purple-700 font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md border border-purple-200">
                                            🏢 Staff
                                          </span>
                                        ) : (
                                          <span className="text-[9px] bg-blue-50 text-blue-700 font-black uppercase tracking-wider px-1.5 py-0.5 rounded-md border border-blue-200">
                                            🌐 Public
                                          </span>
                                        )}
                                      </div>
                                      <div className={`text-[10px] font-medium truncate ${isDivider ? 'text-amber-700/80' : 'text-slate-400'}`}>
                                        Type: <span className={`capitalize ${isDivider ? 'text-amber-900 font-semibold' : 'text-slate-600'}`}>{isDivider ? 'Section Divider (Non-Data)' : f.type}</span>
                                        {f.options && f.options.length > 0 && (
                                          <span> • {f.options.join(', ')}</span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleMoveFieldInTab(rawIdx, 'up')}
                                      disabled={tabIdx === 0}
                                      className="btn btn-ghost btn-xs px-1 text-slate-400 hover:text-slate-700 disabled:opacity-20"
                                      title="Move Up"
                                    >
                                      ▲
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMoveFieldInTab(rawIdx, 'down')}
                                      disabled={tabIdx === displayedFields.length - 1}
                                      className="btn btn-ghost btn-xs px-1 text-slate-400 hover:text-slate-700 disabled:opacity-20"
                                      title="Move Down"
                                    >
                                      ▼
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDuplicateField(rawIdx)}
                                      className="btn btn-ghost btn-xs text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg p-1"
                                      title="Duplicate Field"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleEditField(rawIdx)}
                                      className="btn btn-ghost btn-xs text-blue-600 hover:bg-blue-50 rounded-lg p-1"
                                      title="Edit Field"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveField(rawIdx)}
                                      className="btn btn-ghost btn-xs text-rose-600 hover:bg-rose-50 rounded-lg p-1"
                                      title="Delete Field"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Right Column: Sticky Live Form Preview */}
                        <div className="xl:col-span-7 xl:sticky xl:top-6">
                          {displayedFields.length === 0 ? (
                            <div className="bg-slate-50 p-8 rounded-2xl border border-dashed border-slate-200 text-center space-y-2">
                              <Eye className="w-6 h-6 text-slate-300 mx-auto" />
                              <div className="text-xs font-extrabold text-slate-500 uppercase tracking-widest">
                                Live Form Preview
                              </div>
                              <p className="text-xs text-slate-400">
                                Add fields using the bar above to preview your form layout in real time.
                              </p>
                            </div>
                          ) : (
                            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-4">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <Eye className={`w-4 h-4 ${builderTab === 'public' ? 'text-blue-600' : 'text-purple-600'}`} />
                                  <h4 className="font-extrabold text-xs text-slate-800 uppercase tracking-widest">
                                    {builderTab === 'public'
                                      ? 'Live Form Preview: Client Intake Form'
                                      : 'Live Form Preview: Staff Task Form (+ Add Task)'}
                                  </h4>
                                </div>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                  builderTab === 'public'
                                    ? 'bg-blue-100 text-blue-700'
                                    : 'bg-purple-100 text-purple-700'
                                }`}>
                                  {builderTab === 'public' ? 'Client View' : 'Staff Modal View'}
                                </span>
                              </div>

                              {builderTab === 'internal' ? (
                                /* Internal Task Modal Spec Card Style */
                                <div className="p-4 rounded-2xl bg-purple-50/40 border border-purple-200 space-y-4">
                                  <div className="flex items-center justify-between pb-2 border-b border-purple-100">
                                    <div className="flex items-center gap-2">
                                      <Sliders className="w-3.5 h-3.5 text-purple-600" />
                                      <span className="text-xs font-black text-purple-950 uppercase tracking-wide">
                                        {selectedUnit.name.toUpperCase()} SPECIFICATIONS
                                      </span>
                                    </div>
                                    <span className="text-[10px] font-bold text-purple-600 bg-purple-100/60 border border-purple-200 px-2 py-0.5 rounded-full">
                                      Internal Form
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pointer-events-none select-none">
                                    {displayedFields.map(({ f }) => {
                                      const isWide =
                                        f.type === 'textarea' ||
                                        f.type === 'radio' ||
                                        f.type === 'checkbox' ||
                                        f.type === 'file' ||
                                        f.type === 'divider';

                                      if (f.type === 'divider') {
                                        const divTitle = f.label && f.label.toLowerCase() !== 'divider' ? f.label : (f.placeholder || '');
                                        return (
                                          <div key={f.id} className="md:col-span-2 pt-3 pb-1 first:pt-1">
                                            {divTitle ? (
                                              <div className="flex items-center gap-2.5 pb-1.5 border-b border-purple-200/80">
                                                <span className="w-1.5 h-4 rounded-full bg-purple-600 shrink-0" />
                                                <h4 className="text-xs font-black text-purple-900 uppercase tracking-wider">
                                                  {divTitle}
                                                </h4>
                                              </div>
                                            ) : (
                                              <hr className="border-t border-purple-200/80 my-1.5" />
                                            )}
                                          </div>
                                        );
                                      }

                                      return (
                                        <div key={f.id} className={`space-y-1 ${isWide ? 'md:col-span-2' : ''}`}>
                                          <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                                            {f.label}
                                            {f.required && <span className="text-rose-500">*</span>}
                                          </label>
                                          {f.type === 'textarea' ? (
                                            <textarea
                                              placeholder={f.placeholder || `Enter ${f.label}...`}
                                              readOnly
                                              tabIndex={-1}
                                              rows={2}
                                              className="textarea textarea-bordered w-full text-xs rounded-xl bg-white border-purple-200 p-3 font-medium"
                                            />
                                          ) : f.type === 'select' ? (
                                            <select
                                              tabIndex={-1}
                                              defaultValue=""
                                              className="select select-bordered select-sm w-full text-xs rounded-xl bg-white border-purple-200 h-11 font-medium text-slate-500"
                                            >
                                              <option value="">-- {f.placeholder || `Select ${f.label}`} --</option>
                                              {f.options?.map((opt, i) => (
                                                <option key={i} value={opt}>{opt}</option>
                                              ))}
                                            </select>
                                          ) : f.type === 'radio' ? (
                                            <div className="flex flex-wrap gap-2.5 pt-1">
                                              {f.options?.map((opt, i) => (
                                                <label key={i} className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-purple-200 bg-white text-xs font-semibold text-slate-700 shadow-2xs">
                                                  <input type="radio" readOnly tabIndex={-1} name={`preview_int_${f.id}`} className="radio radio-xs radio-primary" />
                                                  <span>{opt}</span>
                                                </label>
                                              ))}
                                            </div>
                                          ) : f.type === 'checkbox' ? (
                                            <div className="flex flex-wrap gap-2.5 pt-1">
                                              {f.options?.map((opt, i) => (
                                                <label key={i} className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-purple-200 bg-white text-xs font-semibold text-slate-700 shadow-2xs">
                                                  <input type="checkbox" readOnly tabIndex={-1} className="checkbox checkbox-xs checkbox-primary rounded" />
                                                  <span>{opt}</span>
                                                </label>
                                              ))}
                                            </div>
                                          ) : f.type === 'file' ? (
                                            <div className="p-3.5 rounded-xl border-2 border-dashed border-purple-300 bg-white text-center space-y-1">
                                              <div className="text-xs font-bold text-purple-700">📎 {f.placeholder || 'Click or Drop Files to Upload'}</div>
                                              <div className="text-[10px] text-slate-400">
                                                {f.accept_category === 'images'
                                                  ? 'Images (JPG, PNG, WebP ≤2MB)'
                                                  : f.accept_category === 'documents'
                                                  ? 'Documents (PDF, Office, TXT, CSV ≤5MB)'
                                                  : 'Images ≤2MB • Docs ≤5MB'}{' '}
                                                • Max {f.max_files || 3} {(f.max_files || 3) === 1 ? 'file' : 'files'}
                                              </div>
                                            </div>
                                          ) : (
                                            <input
                                              type={f.type}
                                              placeholder={f.placeholder || (f.type === 'number' ? '0' : `Enter ${f.label}...`)}
                                              readOnly
                                              tabIndex={-1}
                                              className="input input-bordered input-sm w-full text-xs rounded-xl bg-white border-purple-200 h-11 font-medium text-slate-700"
                                            />
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : (
                                /* Public Portal Style (1:1 WYSIWYG match with PublicHome.tsx) */
                                <div className="bg-slate-50/60 p-5 md:p-6 rounded-2xl border border-slate-200/90 space-y-3 pointer-events-none select-none">
                                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 block">
                                    Required Specifications ({displayedFields.filter(({ f }) => f.type !== 'divider').length})
                                  </span>
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                    {displayedFields.map(({ f }) => {
                                      const isWide =
                                        f.type === 'textarea' ||
                                        f.type === 'radio' ||
                                        f.type === 'checkbox' ||
                                        f.type === 'file' ||
                                        f.type === 'divider';

                                      if (f.type === 'divider') {
                                        const divTitle = f.label && f.label.toLowerCase() !== 'divider' ? f.label : (f.placeholder || '');
                                        return (
                                          <div key={f.id} className="md:col-span-2 pt-3 pb-1 first:pt-1">
                                            {divTitle ? (
                                              <div className="flex items-center gap-2.5 pb-1.5 border-b border-slate-200/90">
                                                <span className="w-1.5 h-4 rounded-full bg-blue-600 shrink-0" />
                                                <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                                                  {divTitle}
                                                </h4>
                                              </div>
                                            ) : (
                                              <hr className="border-t border-slate-200 my-1.5" />
                                            )}
                                          </div>
                                        );
                                      }

                                      return (
                                        <div key={f.id} className={`form-control ${isWide ? 'md:col-span-2' : ''}`}>
                                          <label className="label pt-0 pb-1">
                                            <span className="label-text font-bold text-slate-700 text-xs">
                                              {f.label} {f.required && <span className="text-rose-500">*</span>}
                                            </span>
                                          </label>
                                          {f.type === 'textarea' ? (
                                            <textarea
                                              placeholder={f.placeholder || `Enter ${f.label}...`}
                                              readOnly
                                              tabIndex={-1}
                                              className="textarea textarea-bordered bg-white border-slate-200 rounded-xl w-full h-20 text-xs font-medium p-3"
                                            />
                                          ) : f.type === 'select' ? (
                                            <select
                                              tabIndex={-1}
                                              defaultValue=""
                                              className="select select-bordered select-sm bg-white border-slate-200 rounded-xl w-full h-11 text-xs font-medium text-slate-500"
                                            >
                                              <option value="">-- {f.placeholder || `Select ${f.label}`} --</option>
                                              {f.options?.map((opt, i) => (
                                                <option key={i} value={opt}>{opt}</option>
                                              ))}
                                            </select>
                                          ) : f.type === 'radio' ? (
                                            <div className="flex flex-wrap gap-2.5 pt-1">
                                              {f.options?.map((opt, i) => (
                                                <label
                                                  key={i}
                                                  className="flex items-center gap-2 px-3.5 py-2 rounded-xl border bg-white border-slate-200 text-slate-700 text-xs font-semibold shadow-2xs"
                                                >
                                                  <input type="radio" readOnly tabIndex={-1} name={`preview_pub_${f.id}`} className="radio radio-primary radio-xs" />
                                                  <span>{opt}</span>
                                                </label>
                                              ))}
                                            </div>
                                          ) : f.type === 'checkbox' ? (
                                            <div className="flex flex-wrap gap-2.5 pt-1">
                                              {f.options?.map((opt, i) => (
                                                <label
                                                  key={i}
                                                  className="flex items-center gap-2 px-3.5 py-2 rounded-xl border bg-white border-slate-200 text-slate-700 text-xs font-semibold shadow-2xs"
                                                >
                                                  <input type="checkbox" readOnly tabIndex={-1} className="checkbox checkbox-primary checkbox-xs rounded" />
                                                  <span>{opt}</span>
                                                </label>
                                              ))}
                                            </div>
                                          ) : f.type === 'file' ? (
                                            <div className="p-4 rounded-xl border-2 border-dashed border-slate-200 bg-white text-center space-y-1">
                                              <div className="text-xs font-bold text-slate-600">
                                                📎 {f.placeholder || 'Click or drop reference files here'}
                                              </div>
                                              <div className="text-[10px] text-slate-400">
                                                {f.accept_category === 'images'
                                                  ? 'JPG, PNG, WebP (≤2MB, auto-compressed)'
                                                  : f.accept_category === 'documents'
                                                  ? 'PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, CSV (≤5MB)'
                                                  : 'Images ≤2MB (auto-compressed) • Docs ≤5MB'}{' '}
                                                • Up to {f.max_files || 3} {(f.max_files || 3) === 1 ? 'file' : 'files'}
                                              </div>
                                            </div>
                                          ) : (
                                            <input
                                              type={f.type}
                                              placeholder={f.placeholder || (f.type === 'number' ? '0' : `Enter ${f.label}...`)}
                                              readOnly
                                              tabIndex={-1}
                                              className="input input-bordered input-sm bg-white border-slate-200 rounded-xl w-full h-11 text-xs font-medium text-slate-700"
                                            />
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            ) : (
              <div className="py-20 text-center">
                <Sliders className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="font-extrabold text-base text-slate-700">
                  {accessibleUnits.length === 0 ? 'Tiada Unit Ditemui' : 'Sila Pilih Unit di Atas'}
                </h3>
                <p className="text-xs text-slate-400 font-medium max-w-sm mx-auto mt-1">
                  {accessibleUnits.length === 0
                    ? 'Akaun anda tidak ditugaskan sebagai Ketua Unit bagi mana-mana unit. Sila hubungi pentadbir.'
                    : 'Sila klik salah satu unit pada kad di atas untuk membina dan menyesuaikan skema borang dinamik unit tersebut.'}
                </p>
              </div>
            )}
          </div>

          {/* Floating Sticky Bottom Save Bar when unsaved changes exist */}
          {hasUnsavedChanges && (
            <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-2xl animate-in fade-in slide-in-from-bottom-4 duration-200">
              <div className="bg-slate-900/95 backdrop-blur-md text-white px-5 py-3.5 rounded-2xl shadow-2xl shadow-slate-900/40 border border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white tracking-wide">
                      Unsaved Form Changes
                    </div>
                    <div className="text-[11px] text-slate-300 font-medium truncate">
                      Click <span className="text-emerald-400 font-bold">Save &amp; Publish Form</span> to publish updates to <span className="font-bold text-white">{selectedUnit?.name}</span>.
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDiscardSchemaChanges}
                    disabled={isSavingSchema}
                    className="btn btn-ghost btn-sm text-slate-300 hover:text-white hover:bg-slate-800 font-bold text-xs rounded-xl px-3"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveSchema}
                    disabled={isSavingSchema}
                    className="btn btn-sm bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs rounded-xl px-5 border-none shadow-md shadow-emerald-500/30 flex items-center gap-1.5"
                  >
                    {isSavingSchema ? (
                      <>
                        <span className="loading loading-spinner loading-xs" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Save &amp; Publish Form</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: ADD / EDIT DEPARTMENT                              */}
      {/* ========================================================= */}
      {deptModalOpen && (
        <div className="fixed inset-0 z-50 !mt-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 text-blue-400 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base tracking-tight">
                    {editingDept ? 'Edit Department' : 'Create Department'}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-medium">Organizational Structure</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeptModalOpen(false)}
                className="btn btn-sm btn-ghost btn-circle text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDepartment} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Department Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Design Department, Corp. Comm."
                  value={deptForm.name}
                  onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                  className="input input-bordered w-full text-xs rounded-xl bg-slate-50 border-slate-200 h-10 font-semibold focus:bg-white"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Department Manager</label>
                <select
                  value={deptForm.manager_id}
                  onChange={(e) => setDeptForm({ ...deptForm, manager_id: e.target.value })}
                  className="select select-bordered w-full text-xs rounded-xl bg-slate-50 border-slate-200 h-10 font-medium focus:bg-white"
                >
                  <option value="">No Manager Assigned</option>
                  {managerCandidates.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.email}) — [{m.role.toUpperCase()}]
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1 font-medium">
                  The Manager will oversee all job requests across all sub-units in this department.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Description (Optional)</label>
                <textarea
                  rows={3}
                  placeholder="Brief description of department scope..."
                  value={deptForm.description}
                  onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
                  className="textarea textarea-bordered w-full text-xs rounded-xl bg-slate-50 border-slate-200 font-medium focus:bg-white"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDeptModalOpen(false)}
                  className="btn btn-ghost btn-sm rounded-xl font-bold text-xs text-slate-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingDept}
                  className="btn bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl px-5 h-10 border-none shadow-md shadow-blue-500/20"
                >
                  {isSavingDept ? 'Saving...' : editingDept ? 'Save Changes' : 'Create Department'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: CONFIGURE UNIT SETTINGS                             */}
      {/* ========================================================= */}
      {unitConfigModalOpen && configuringUnit && (
        <div className="fixed inset-0 z-50 !mt-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 text-indigo-400 flex items-center justify-center shrink-0">
                  <Settings2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base tracking-tight">Configure Unit Settings</h3>
                  <p className="text-[11px] text-slate-400 font-medium">
                    {configuringUnit.name} ({configuringUnit.staff_count || 0} Staff)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUnitConfigModalOpen(false)}
                className="btn btn-sm btn-ghost btn-circle text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUnitConfig} className="p-6 space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Unit Internal Name *</label>
                <input
                  type="text"
                  required
                  value={unitConfigForm.name}
                  onChange={(e) => setUnitConfigForm({ ...unitConfigForm, name: e.target.value })}
                  className="input input-bordered w-full text-xs rounded-xl bg-slate-50 border-slate-200 h-10 font-bold focus:bg-white"
                />
                <p className="text-[10px] text-slate-400 mt-1 font-medium">Used internally by staff and managers.</p>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Assigned Department</label>
                <select
                  value={unitConfigForm.department_id}
                  onChange={(e) => setUnitConfigForm({ ...unitConfigForm, department_id: e.target.value })}
                  className="select select-bordered w-full text-xs rounded-xl bg-slate-50 border-slate-200 h-10 font-medium focus:bg-white"
                >
                  <option value="">No Department (Independent Unit)</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} {d.manager_name ? `(Manager: ${d.manager_name})` : ''}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1 font-medium">
                  The department manager can view and assign tasks to staff in this unit.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">
                  Public Display Label (Client Request Form)
                </label>
                <input
                  type="text"
                  placeholder={`e.g. Graphic Design (leave blank to default to "${unitConfigForm.name}")`}
                  value={unitConfigForm.public_label}
                  onChange={(e) => setUnitConfigForm({ ...unitConfigForm, public_label: e.target.value })}
                  className="input input-bordered w-full text-xs rounded-xl bg-slate-50 border-slate-200 h-10 font-medium focus:bg-white"
                />
                <p className="text-[10px] text-slate-400 mt-1 font-medium">
                  Custom label shown to public/clients when selecting this unit on the job request form.
                </p>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-extrabold text-slate-800">Show on Public Request Form</div>
                  <div className="text-[10px] text-slate-400 font-medium mt-0.5">
                    If disabled, this unit won't be selectable by clients on the public form.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={unitConfigForm.is_public}
                  onChange={(e) => setUnitConfigForm({ ...unitConfigForm, is_public: e.target.checked })}
                  className="checkbox checkbox-primary checkbox-sm rounded-lg"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Unit Head (Ketua Unit)</label>
                <select
                  value={unitConfigForm.head_id}
                  onChange={(e) => setUnitConfigForm({ ...unitConfigForm, head_id: e.target.value })}
                  className="select select-bordered w-full text-xs rounded-xl bg-slate-50 border-slate-200 h-10 font-medium focus:bg-white"
                >
                  <option value="">No Unit Head Assigned</option>
                  {usersList
                    .filter((u) => ['staff', 'manager'].includes(u.role))
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.unit || 'No Unit'}) — {u.email}
                      </option>
                    ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1 font-medium">
                  The Unit Head receives tasks assigned by the Manager and can invite staff & distribute work for their unit's projects.
                </p>
              </div>

              <div>
                {(() => {
                  const eligibleStaff = usersList.filter((u) => {
                    if (!configuringUnit) return false;
                    const uUnit = (u.unit || '').toLowerCase().trim();
                    const cfgUnit = (configuringUnit.name || '').toLowerCase().trim();
                    return (u.role === 'staff' || u.is_unit_head === 1) && (Number(u.unit_id) === Number(configuringUnit.id) || uUnit === cfgUnit);
                  });

                  const unitCustomServices = customServices.filter((cs) =>
                    cs.is_active && (
                      Number(cs.target_unit_id) === Number(configuringUnit?.id) ||
                      (cs.target_unit_name && configuringUnit?.name && cs.target_unit_name.toLowerCase().trim() === configuringUnit.name.toLowerCase().trim())
                    )
                  );

                  const customServiceStaffMap: Record<number, string> = {};
                  unitCustomServices.forEach((cs) => {
                    if (cs.suggested_staff_id) {
                      const sids = String(cs.suggested_staff_id).split(',').map((s) => Number(s.trim())).filter((n) => !isNaN(n) && n > 0);
                      sids.forEach((sid) => {
                        customServiceStaffMap[sid] = cs.display_label || cs.name;
                      });
                    }
                  });

                  const isLetUnitHeadDecide = unitConfigForm.suggested_staff_ids.length === 0;

                  return (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-700">
                          Suggested Specialist Staff (Pilihan)
                        </label>
                        {unitConfigForm.suggested_staff_ids.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setUnitConfigForm({ ...unitConfigForm, suggested_staff_ids: [] })}
                            className="text-[11px] font-bold text-rose-500 hover:text-rose-700 hover:underline"
                          >
                            Kosongkan Pilihan
                          </button>
                        )}
                      </div>

                      {/* Option 1: Default Let Unit Head Decide */}
                      <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                        isLetUnitHeadDecide
                          ? 'bg-teal-50/80 border-teal-400 text-teal-950 font-semibold shadow-xs'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}>
                        <input
                          type="checkbox"
                          checked={isLetUnitHeadDecide}
                          onChange={() => {
                            setUnitConfigForm({ ...unitConfigForm, suggested_staff_ids: [] });
                          }}
                          className="checkbox checkbox-xs checkbox-primary rounded mt-0.5"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="font-extrabold text-slate-800 flex items-center gap-1.5">
                            <span>Biarkan Ketua Unit Tentukan (Manual)</span>
                            <span className="badge badge-xs bg-teal-100 text-teal-800 border-teal-200 font-bold">LALAI</span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5 leading-relaxed">
                            Ketua Unit akan memilih mana-mana staf yang sesuai secara manual setiap kali permohonan baru diterima.
                          </div>
                        </div>
                      </label>

                      {/* Staff list with locked state for Custom Service staff */}
                      {eligibleStaff.length === 0 ? (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500">
                          Tiada staf didaftarkan di bawah unit ini.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-xl">
                          {eligibleStaff.map((u) => {
                            const lockedService = customServiceStaffMap[u.id];
                            const isLocked = Boolean(lockedService);
                            const isSelected = unitConfigForm.suggested_staff_ids.includes(u.id);

                            return (
                              <label
                                key={u.id}
                                title={isLocked ? `Staf ini telah dikhaskan untuk Custom Service: ${lockedService}. Tukar di tab Custom Services.` : undefined}
                                className={`flex items-center gap-2.5 p-2 rounded-lg border text-xs transition-all ${
                                  isLocked
                                    ? 'bg-slate-100/80 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                                    : isSelected
                                    ? 'bg-purple-50 border-purple-400 text-purple-950 font-semibold shadow-xs cursor-pointer'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100/60 cursor-pointer'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={isLocked}
                                  checked={isSelected}
                                  onChange={() => {
                                    if (isLocked) return;
                                    const nextIds = isSelected
                                      ? unitConfigForm.suggested_staff_ids.filter((id) => id !== u.id)
                                      : [...unitConfigForm.suggested_staff_ids, u.id];
                                    setUnitConfigForm({ ...unitConfigForm, suggested_staff_ids: nextIds });
                                  }}
                                  className="checkbox checkbox-xs checkbox-primary rounded disabled:opacity-40"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="truncate font-bold text-slate-800 flex items-center gap-1">
                                    <span className="truncate">{u.name}</span>
                                    {isLocked && (
                                      <span className="badge badge-xs bg-amber-100 text-amber-900 border-amber-300 font-black shrink-0 text-[9px] px-1.5 py-0.5" title={`Dikhaskan untuk ${lockedService}`}>
                                        🔒 {lockedService}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-400 truncate">{u.email}</div>
                                </div>
                                {u.is_unit_head === 1 && (
                                  <span className="text-[9px] bg-teal-100 text-teal-800 px-1 py-0.5 rounded font-black shrink-0">HEAD</span>
                                )}
                              </label>
                            );
                          })}
                        </div>
                      )}

                      <div className="text-[11px] text-slate-500 font-medium leading-relaxed">
                        {unitConfigForm.suggested_staff_ids.length > 0 ? (
                          <span className="text-purple-700 font-semibold">
                            ✓ {unitConfigForm.suggested_staff_ids.length} staf dicadangkan untuk penugasan pantas unit ini.
                          </span>
                        ) : (
                          <span className="text-slate-500">
                            💡 Staf bertanda lencana <strong>🔒 [Nama Servis]</strong> dikhaskan dalam Custom Services dan tidak boleh dipilih di sini.
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                  Workflow Entry Route (Laluan Permohonan Awal) *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className={`p-3 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between gap-1.5 text-left ${
                    unitConfigForm.routing_target === 'manager'
                      ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-white'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-800">🏢 Manager (Default)</span>
                      <input
                        type="radio"
                        name="unit_routing_target"
                        value="manager"
                        checked={unitConfigForm.routing_target === 'manager'}
                        onChange={() => setUnitConfigForm({ ...unitConfigForm, routing_target: 'manager' })}
                        className="radio radio-primary radio-xs"
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 font-medium leading-tight">
                      Melalui semakan & kelulusan Pengurus Jabatan biasa.
                    </span>
                  </label>

                  <label className={`p-3 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between gap-1.5 text-left ${
                    unitConfigForm.routing_target === 'head_unit'
                      ? 'bg-teal-50/70 border-teal-500 ring-2 ring-teal-500/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-white'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-800">👑 Head of Unit</span>
                      <input
                        type="radio"
                        name="unit_routing_target"
                        value="head_unit"
                        checked={unitConfigForm.routing_target === 'head_unit'}
                        onChange={() => setUnitConfigForm({ ...unitConfigForm, routing_target: 'head_unit' })}
                        className="radio radio-primary radio-xs"
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 font-medium leading-tight">
                      Langkau Pengurus; terus ke Unit Head untuk semakan & lantik staf.
                    </span>
                  </label>

                  <label className={`p-3 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between gap-1.5 text-left ${
                    unitConfigForm.routing_target === 'staff'
                      ? 'bg-amber-50/70 border-amber-500 ring-2 ring-amber-500/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-white'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-800">⚡ Direct to Staff</span>
                      <input
                        type="radio"
                        name="unit_routing_target"
                        value="staff"
                        checked={unitConfigForm.routing_target === 'staff'}
                        onChange={() => setUnitConfigForm({ ...unitConfigForm, routing_target: 'staff' })}
                        className="radio radio-primary radio-xs"
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 font-medium leading-tight">
                      Auto-approve & auto-assign terus ke staf pakar. Staf terus mula kerja!
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUnitConfigModalOpen(false)}
                  className="btn btn-ghost btn-sm rounded-xl font-bold text-xs text-slate-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingUnitConfig}
                  className="btn bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-xl px-5 h-10 border-none shadow-md shadow-indigo-500/20"
                >
                  {isSavingUnitConfig ? 'Saving...' : 'Save Unit Settings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: DELETE DEPARTMENT CONFIRMATION                      */}
      {/* ========================================================= */}
      {deptToDelete && (
        <div className="fixed inset-0 z-50 !mt-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/20 text-white flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base tracking-tight">Delete Department</h3>
                  <p className="text-[11px] text-white/80 font-medium">Safety Confirmation</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeptToDelete(null)}
                className="btn btn-sm btn-ghost btn-circle text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-medium leading-relaxed">
                Are you sure you want to delete department <strong>"{deptToDelete.name}"</strong>?
                <br />
                <span className="text-[11px] text-rose-700 font-normal mt-1 block">
                  All units under this department ({deptToDelete.units?.length || 0}) and staff will have their department unassigned. No units or jobs will be deleted.
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDeptToDelete(null)}
                  className="btn btn-ghost btn-sm rounded-xl font-bold text-xs text-slate-500"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteDept}
                  disabled={deletingDept}
                  className="btn bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-xl px-5 h-10 border-none shadow-md shadow-rose-500/20"
                >
                  {deletingDept ? 'Deleting...' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: DELETE UNIT CONFIRMATION                            */}
      {/* ========================================================= */}
      {unitToDelete && (
        <div className="fixed inset-0 z-50 !mt-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/20 text-white flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base tracking-tight">Delete Unit</h3>
                  <p className="text-[11px] text-white/80 font-medium">Safety Confirmation</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUnitToDelete(null)}
                className="btn btn-sm btn-ghost btn-circle text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-medium leading-relaxed">
                Are you sure you want to delete unit <strong>"{unitToDelete.name}"</strong>?
                <br />
                <span className="text-[11px] text-rose-700 font-normal mt-1 block">
                  This action cannot be undone. Units with existing job requests cannot be deleted.
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUnitToDelete(null)}
                  className="btn btn-ghost btn-sm rounded-xl font-bold text-xs text-slate-500"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteUnit}
                  disabled={deletingUnit}
                  className="btn bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-xl px-5 h-10 border-none shadow-md shadow-rose-500/20"
                >
                  {deletingUnit ? 'Deleting...' : 'Delete Unit'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: ADD / EDIT CUSTOM SERVICE                          */}
      {/* ========================================================= */}
      {customServiceModalOpen && (
        <div className="fixed inset-0 z-50 !mt-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 bg-purple-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 text-purple-300 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base tracking-tight">
                    {editingCustomService ? 'Edit Custom Service' : 'Add Custom Service'}
                  </h3>
                  <p className="text-[11px] text-purple-200 font-medium">
                    Create a dedicated client button without adding a new unit
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomServiceModalOpen(false)}
                className="btn btn-sm btn-ghost btn-circle text-purple-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomService} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">Service Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Photography"
                    value={customServiceForm.name}
                    onChange={(e) => setCustomServiceForm({ ...customServiceForm, name: e.target.value })}
                    className="input input-bordered w-full text-xs rounded-xl bg-slate-50 border-slate-200 h-10 font-bold focus:bg-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">Public Button Label *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Photography"
                    value={customServiceForm.display_label}
                    onChange={(e) => setCustomServiceForm({ ...customServiceForm, display_label: e.target.value })}
                    className="input input-bordered w-full text-xs rounded-xl bg-slate-50 border-slate-200 h-10 font-bold focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1 block">Service Description / Deliverable</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Official event photo coverage, corporate portraits & documentation..."
                  value={customServiceForm.description}
                  onChange={(e) => setCustomServiceForm({ ...customServiceForm, description: e.target.value })}
                  className="textarea textarea-bordered w-full text-xs rounded-xl bg-slate-50 border-slate-200 font-medium focus:bg-white resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">Fulfillment Unit *</label>
                  <select
                    required
                    value={customServiceForm.target_unit_id}
                    onChange={(e) => {
                      const uId = e.target.value;
                      const matchedUnit = units.find((u) => String(u.id) === uId);
                      setCustomServiceForm({
                        ...customServiceForm,
                        target_unit_id: uId,
                        department_id: matchedUnit?.department_id ? String(matchedUnit.department_id) : customServiceForm.department_id,
                        suggested_staff_ids: [],
                      });
                    }}
                    className="select select-bordered w-full text-xs rounded-xl bg-slate-50 border-slate-200 h-10 font-bold focus:bg-white"
                  >
                    <option value="">Select Target Unit</option>
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} {u.department_name ? `(${u.department_name})` : ''}
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-slate-400 mt-1 font-medium">Tickets will be routed to this unit's queue.</p>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 mb-1 block">Department Tag</label>
                  <select
                    value={customServiceForm.department_id}
                    onChange={(e) => setCustomServiceForm({ ...customServiceForm, department_id: e.target.value })}
                    className="select select-bordered w-full text-xs rounded-xl bg-slate-50 border-slate-200 h-10 font-medium focus:bg-white"
                  >
                    <option value="">Select Department</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-slate-400 mt-1 font-medium">Badge displayed on the public card.</p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Suggested Specialist Staff / Direct Assign Staff (Pilihan)
                  </label>
                  {customServiceForm.suggested_staff_ids.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCustomServiceForm({ ...customServiceForm, suggested_staff_ids: [] })}
                      className="text-[11px] font-bold text-rose-500 hover:text-rose-700 hover:underline"
                    >
                      Kosongkan Pilihan
                    </button>
                  )}
                </div>

                {(() => {
                  const eligibleStaff = usersList.filter((u) => {
                    if (!customServiceForm.target_unit_id) return false;
                    const selectedUnitObj = units.find((unit) => String(unit.id) === customServiceForm.target_unit_id);
                    if (!selectedUnitObj) return false;
                    return (
                      Number(u.unit_id) === Number(selectedUnitObj.id) ||
                      (u.unit && u.unit.toLowerCase().trim() === selectedUnitObj.name.toLowerCase().trim())
                    );
                  });

                  if (!customServiceForm.target_unit_id) {
                    return (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-400">
                        Sila pilih <strong>Fulfillment Unit</strong> terlebih dahulu untuk melihat senarai staf.
                      </div>
                    );
                  }

                  if (eligibleStaff.length === 0) {
                    return (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500">
                        Tiada staf didaftarkan di bawah unit ini.
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-xl">
                        {eligibleStaff.map((u) => {
                          const isSelected = customServiceForm.suggested_staff_ids.includes(u.id);
                          return (
                            <label
                              key={u.id}
                              className={`flex items-center gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition-all ${
                                isSelected
                                  ? 'bg-purple-50 border-purple-400 text-purple-950 font-semibold shadow-sm'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100/60'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => {
                                  const nextIds = isSelected
                                    ? customServiceForm.suggested_staff_ids.filter((id) => id !== u.id)
                                    : [...customServiceForm.suggested_staff_ids, u.id];
                                  setCustomServiceForm({ ...customServiceForm, suggested_staff_ids: nextIds });
                                }}
                                className="checkbox checkbox-xs checkbox-primary rounded"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="truncate font-bold text-slate-800">{u.name}</div>
                                <div className="text-[10px] text-slate-400 truncate">{u.email}</div>
                              </div>
                              {u.is_unit_head === 1 && (
                                <span className="text-[9px] bg-amber-100 text-amber-800 px-1 py-0.5 rounded font-black shrink-0">HEAD</span>
                              )}
                            </label>
                          );
                        })}
                      </div>

                      <div className="text-[11px] text-slate-500 font-medium">
                        {customServiceForm.routing_target === 'staff' ? (
                          customServiceForm.suggested_staff_ids.length > 0 ? (
                            <span className="text-purple-700 font-semibold">
                              ✓ {customServiceForm.suggested_staff_ids.length} staf dipilih. Permohonan akan terus ditugaskan kepada staf ini dengan status <strong>Staff Processing</strong>.
                            </span>
                          ) : (
                            <span className="text-amber-700 bg-amber-50 px-2.5 py-1.5 rounded-lg block border border-amber-200/80">
                              ⚡ <strong>Failsafe Aktif:</strong> Tiada staf khusus dipilih. Sistem akan menugaskan <strong>semua staf unit</strong> ({eligibleStaff.length} orang) secara automatik sekiranya laluan <em>Direct to Staff</em> dipilih.
                            </span>
                          )
                        ) : (
                          <span>
                            Cadangan staf untuk rujukan pantas Ketua Unit semasa membuat agihan tugas.
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 mb-1.5 block">
                  Workflow Entry Route (Laluan Permohonan Awal) *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className={`p-3 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between gap-1.5 text-left ${
                    customServiceForm.routing_target === 'manager'
                      ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-white'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-800">🏢 Manager (Default)</span>
                      <input
                        type="radio"
                        name="routing_target"
                        value="manager"
                        checked={customServiceForm.routing_target === 'manager'}
                        onChange={() => setCustomServiceForm({ ...customServiceForm, routing_target: 'manager' })}
                        className="radio radio-primary radio-xs"
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 font-medium leading-tight">
                      Melalui semakan & kelulusan Pengurus Jabatan biasa.
                    </span>
                  </label>

                  <label className={`p-3 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between gap-1.5 text-left ${
                    customServiceForm.routing_target === 'head_unit'
                      ? 'bg-teal-50/70 border-teal-500 ring-2 ring-teal-500/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-white'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-800">👑 Head of Unit</span>
                      <input
                        type="radio"
                        name="routing_target"
                        value="head_unit"
                        checked={customServiceForm.routing_target === 'head_unit'}
                        onChange={() => setCustomServiceForm({ ...customServiceForm, routing_target: 'head_unit' })}
                        className="radio radio-primary radio-xs"
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 font-medium leading-tight">
                      Langkau Pengurus; terus ke Unit Head (cth: Laurence) untuk assign staf.
                    </span>
                  </label>

                  <label className={`p-3 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between gap-1.5 text-left ${
                    customServiceForm.routing_target === 'staff'
                      ? 'bg-amber-50/70 border-amber-500 ring-2 ring-amber-500/20'
                      : 'bg-slate-50 border-slate-200 hover:bg-white'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-800">⚡ Direct to Staff</span>
                      <input
                        type="radio"
                        name="routing_target"
                        value="staff"
                        checked={customServiceForm.routing_target === 'staff'}
                        onChange={() => setCustomServiceForm({ ...customServiceForm, routing_target: 'staff' })}
                        className="radio radio-primary radio-xs"
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 font-medium leading-tight">
                      Auto-approve & auto-assign terus ke staf (cth: Zainal). Staf terus mula kerja!
                    </span>
                  </label>
                </div>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={customServiceForm.is_active}
                    onChange={(e) => setCustomServiceForm({ ...customServiceForm, is_active: e.target.checked })}
                    className="checkbox checkbox-primary checkbox-sm rounded-lg"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    Show as active button on public job request form
                  </span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCustomServiceModalOpen(false)}
                  className="btn btn-ghost btn-sm rounded-xl font-bold text-xs text-slate-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCustomService}
                  className="btn bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs rounded-xl px-5 h-10 border-none shadow-md shadow-purple-500/20"
                >
                  {isSavingCustomService ? 'Saving...' : editingCustomService ? 'Save Changes' : 'Create Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: DELETE CUSTOM SERVICE CONFIRMATION                 */}
      {/* ========================================================= */}
      {serviceToDelete && (
        <div className="fixed inset-0 z-50 !mt-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6 bg-rose-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/20 text-white flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base tracking-tight">Delete Custom Service</h3>
                  <p className="text-[11px] text-white/80 font-medium">Confirmation</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setServiceToDelete(null)}
                className="btn btn-sm btn-ghost btn-circle text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-medium leading-relaxed">
                Are you sure you want to delete custom service <strong>"{serviceToDelete.name}"</strong>?
                <br />
                <span className="text-[11px] text-rose-700 font-normal mt-1 block">
                  The button will be removed from the public form. Existing submitted jobs will not be affected.
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setServiceToDelete(null)}
                  className="btn btn-ghost btn-sm rounded-xl font-bold text-xs text-slate-500"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteService}
                  disabled={deletingService}
                  className="btn bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-xl px-5 h-10 border-none shadow-md shadow-rose-500/20"
                >
                  {deletingService ? 'Deleting...' : 'Delete Service'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: CUSTOM ALERT NOTIFICATION                          */}
      {/* ========================================================= */}
      {alertModal && (
        <div className="fixed inset-0 z-50 !mt-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div
              className={`p-6 text-white flex items-center justify-between ${
                alertModal.type === 'success'
                  ? 'bg-emerald-600'
                  : alertModal.type === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-rose-600'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/20 text-white flex items-center justify-center shrink-0">
                  {alertModal.type === 'success' ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <ShieldAlert className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="font-extrabold text-base tracking-tight">
                    {alertModal.title || (alertModal.type === 'success' ? 'Success' : 'Notice')}
                  </h3>
                  <p className="text-[11px] text-white/80 font-medium">System Notification</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAlertModal(null)}
                className="btn btn-sm btn-ghost btn-circle text-white/80 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div
                className={`p-4 rounded-2xl border text-xs font-medium leading-relaxed ${
                  alertModal.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : alertModal.type === 'warning'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {alertModal.message}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setAlertModal(null)}
                  className="btn bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs rounded-xl h-11 w-full border-none shadow-md shadow-slate-900/10"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
