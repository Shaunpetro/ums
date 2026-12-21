// Path: ums-app/src/pages/Tenders.tsx
// Purpose: Tenders pipeline - engagement list, rounds, checklist (grouped by category),
//          sub-projects, submission files, compliance attach, submit, outcome, bin, auto-expiry.
// Version: 0.4.3

import { useState, useEffect, useCallback, useMemo, useRef, ReactNode } from 'react';
import { useOutletContext } from 'react-router-dom';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { open } from '@tauri-apps/plugin-dialog';
import {
  Plus, X, Trash2, RefreshCw, Building2, Search,
  Upload, FileText, ChevronRight, ChevronLeft, CheckCircle2,
  XCircle, Paperclip, Calendar, Archive, Undo2, Edit, Download,
  ShieldCheck,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { umsUuidv7 } from '../utils/uuid';
import {
  umsReadTendersFile,
  umsWriteTendersFile,
  umsUploadTendersFile,
  umsSeedChecklistTemplate,
  umsSubmitTenderRound,
  umsUnsubmitTenderRound,
  umsRecordRoundOutcome,
  umsGenerateTrackerNo,
  TenderClient,
  TenderEngagement,
  TenderRound,
  SubProject,
  RoundChecklistItem,
  ChecklistTemplate,
  ChecklistTemplateItem,
  TenderFile,
} from '../utils/tendersApi';
import { ComplianceFamily, ComplianceVersion, getCurrentVersion } from '../utils/compliance';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ROUND_TYPES = ['rfi', 'eoi', 'rfq', 'rfp', 'tender'] as const;

const ROUND_TYPE_LABELS: Record<string, string> = {
  rfi: 'RFI', eoi: 'EOI', rfq: 'RFQ', rfp: 'RFP', tender: 'Tender',
};

const NEXT_TYPE_SUGGESTION: Record<string, string> = {
  rfi: 'rfq',
  eoi: 'tender',
  rfq: 'tender',
  rfp: 'tender',
  tender: 'tender',
};

const ROUND_STATE_LABELS: Record<string, string> = {
  preparing: 'Preparing', submitted: 'Submitted', closed: 'Closed',
};

const ROUND_OUTCOME_LABELS: Record<string, string> = {
  pending: 'Pending',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
  awarded_to_next: 'Awarded to next round',
  awarded_to_project: 'Awarded to project',
  expired: 'Expired',
  no_bid: 'No bid',
  superseded: 'Superseded',
};

const ROUND_OUTCOME_VALUES = Object.keys(ROUND_OUTCOME_LABELS);

const SUBPROJECT_STATUS_LABELS: Record<string, string> = {
  not_started: 'Not started', in_progress: 'In progress',
  review: 'Review', done: 'Done', archived: 'Archived',
};

const SUBPROJECT_STATUS_VALUES = ['not_started', 'in_progress', 'review', 'done'];

// State model per DEC-090
const CHECKLIST_STATE_LABELS: Record<string, string> = {
  pending: 'Pending',
  attached: 'Attached',
  done: 'Done',
  blocked: 'Blocked',
  not_required: 'Not required',
};

const CHECKLIST_STATE_ORDER: string[] = ['pending', 'attached', 'done', 'blocked', 'not_required'];

const CHECKLIST_CLASSIFICATION_LABELS: Record<string, string> = {
  sign_only: 'Sign only',
  fill_and_sign: 'Fill and sign',
  attach_from_profile: 'From compliance',
  attach_new: 'Attach new',
  pricing_data: 'Pricing data',
  reference_only: 'Reference only',
  conditional: 'Conditional',
  evaluation_rubric: 'Evaluation rubric',
  verification_check: 'Verification check',
};

const CHECKLIST_CLASSIFICATION_VALUES = Object.keys(CHECKLIST_CLASSIFICATION_LABELS);

const DEFAULT_VALIDITY_DAYS = 180;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function templateItemAppliesToRound(item: ChecklistTemplateItem, roundType: string): boolean {
  const col = ['rfi', 'eoi'].includes(roundType) ? 'rfi' : 'tender';
  const app = item.applicability_by_round as Record<string, unknown> | null;
  if (!app) return true;
  const v = app[col];
  if (v === undefined || v === null) return true;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    return s !== '' && s !== '0' && s !== 'false' && s !== 'no';
  }
  return Boolean(v);
}

function computeExpiry(round: TenderRound): {
  daysLeft: number | null;
  warn: boolean;
  expired: boolean;
  basis: 'closing' | 'validity' | null;
} {
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  if (round.state === 'preparing' && round.closing_date) {
    const closing = new Date(round.closing_date);
    if (isNaN(closing.getTime())) return { daysLeft: null, warn: false, expired: false, basis: null };
    closing.setHours(0, 0, 0, 0);
    const daysLeft = Math.ceil((closing.getTime() - now.getTime()) / 86400000);
    return {
      daysLeft,
      warn: daysLeft <= 7 && daysLeft >= 0,
      expired: daysLeft < 0,
      basis: 'closing',
    };
  }

  if (round.state === 'submitted' && round.submitted_at) {
    const submitted = new Date(round.submitted_at);
    if (isNaN(submitted.getTime())) return { daysLeft: null, warn: false, expired: false, basis: null };
    const validity = round.validity_period_days ?? DEFAULT_VALIDITY_DAYS;
    const expiryMs = submitted.getTime() + validity * 86400000;
    const expiry = new Date(expiryMs);
    expiry.setHours(0, 0, 0, 0);
    const daysLeft = Math.ceil((expiry.getTime() - now.getTime()) / 86400000);
    const warnAt = Math.floor(validity * 0.1);
    return {
      daysLeft,
      warn: daysLeft <= warnAt && daysLeft >= 0,
      expired: daysLeft < 0,
      basis: 'validity',
    };
  }

  return { daysLeft: null, warn: false, expired: false, basis: null };
}

function roundShouldAutoExpire(round: TenderRound): boolean {
  if (round.state !== 'submitted') return false;
  if (round.outcome && round.outcome !== 'pending') return false;
  if (!round.submitted_at) return false;
  const submitted = new Date(round.submitted_at);
  if (isNaN(submitted.getTime())) return false;
  const validity = round.validity_period_days ?? DEFAULT_VALIDITY_DAYS;
  const expiryMs = submitted.getTime() + validity * 86400000;
  return expiryMs <= Date.now();
}

function stateColor(state: string): string {
  switch (state) {
    case 'done': return 'var(--ubv-success)';
    case 'attached': return '#4B9CD3';
    case 'blocked': return 'var(--ubv-danger)';
    case 'not_required': return 'var(--ubv-text-muted)';
    default: return 'var(--ubv-border)';
  }
}

function relativeTime(iso: string | null): string {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (isNaN(t)) return '';
  const diff = Date.now() - t;
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

function complianceExpiryStatus(expiresAt: string | null): { label: string; color: string } | null {
  if (!expiresAt) return null;
  const d = new Date(expiresAt);
  if (isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.ceil((d.getTime() - today.getTime()) / 86400000);
  if (days < 0) return { label: `expired ${Math.abs(days)}d ago`, color: 'var(--ubv-danger)' };
  if (days <= 30) return { label: `expires in ${days}d`, color: 'var(--ubv-warning)' };
  return { label: `expires ${expiresAt}`, color: 'var(--ubv-text-muted)' };
}

// ---------------------------------------------------------------------------
// Modal shell
// ---------------------------------------------------------------------------

function ModalShell({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="modal-overlay open" onClick={onClose} style={{ zIndex: 99999 }}>
      <div
        className="modal-content glass-panel"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: wide ? '800px' : '560px', width: '90vw' }}
      >
        <div className="modal-header">
          <h2 className="modal-title">{title}</h2>
          <button className="modal-close" onClick={onClose}><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

type ModalType =
  | 'create-engagement'
  | 'create-round'
  | 'record-outcome'
  | 'add-subproject'
  | 'edit-subproject'
  | 'add-checklist-item'
  | 'attach-compliance'
  | 'submit-summary'
  | null;

export default function Tenders() {
  const { user } = useOutletContext<any>();
  const { toast } = useToast();
  const orgId = (user?.org || '').replace(/ /g, '_');

  const canWrite = user?.capabilities?.includes('write:tenders') ?? false;

  // State
  const [engagements, setEngagements] = useState<TenderEngagement[]>([]);
  const [rounds, setRounds] = useState<TenderRound[]>([]);
  const [subprojects, setSubprojects] = useState<SubProject[]>([]);
  const [checklistItems, setChecklistItems] = useState<RoundChecklistItem[]>([]);
  const [clients, setClients] = useState<TenderClient[]>([]);
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [templateItems, setTemplateItems] = useState<ChecklistTemplateItem[]>([]);
  const [files, setFiles] = useState<TenderFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [selectedEngagementId, setSelectedEngagementId] = useState<string | null>(null);
  const [selectedRoundId, setSelectedRoundId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'checklist' | 'subprojects' | 'files'>('checklist');

  const [searchQuery, setSearchQuery] = useState('');
  const [showBinned, setShowBinned] = useState(false);

  const [modal, setModal] = useState<ModalType>(null);
  const [editingSubproject, setEditingSubproject] = useState<SubProject | null>(null);
  const [attachingToItemId, setAttachingToItemId] = useState<string | null>(null);
  const [complianceFamilies, setComplianceFamilies] = useState<ComplianceFamily[]>([]);

  const [newEngagement, setNewEngagement] = useState({ title: '', client_name: '', description: '' });
  const [newRound, setNewRound] = useState({
    type: 'rfi',
    title: '',
    closing_date: '',
    client_reference: '',
    tracker_no: '',
    validity_period_days: '',
  });
  const [copySubprojects, setCopySubprojects] = useState(false);
  const [newSubproject, setNewSubproject] = useState({
    title: '', description: '', owner_person_id: '', deadline: '', becomes_workstream_on_award: false,
  });
  const [newChecklistItem, setNewChecklistItem] = useState({
    name: '', description: '', classification: 'attach_new', category: 'Manual', is_optional: false,
  });
  const [outcomeForm, setOutcomeForm] = useState({ outcome: 'pending', notes: '' });

  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set());
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [showBinnedItems, setShowBinnedItems] = useState(false);
  const [showBinnedFiles, setShowBinnedFiles] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  const engagementsRef = useRef(engagements);
  const roundsRef = useRef(rounds);
  const subprojectsRef = useRef(subprojects);
  const checklistItemsRef = useRef(checklistItems);
  const clientsRef = useRef(clients);
  const filesRef = useRef(files);
  const autoExpiringRef = useRef(false);
  useEffect(() => { engagementsRef.current = engagements; }, [engagements]);
  useEffect(() => { roundsRef.current = rounds; }, [rounds]);
  useEffect(() => { subprojectsRef.current = subprojects; }, [subprojects]);
  useEffect(() => { checklistItemsRef.current = checklistItems; }, [checklistItems]);
  useEffect(() => { clientsRef.current = clients; }, [clients]);
  useEffect(() => { filesRef.current = files; }, [files]);

  const toastRef = useRef(toast);
  useEffect(() => { toastRef.current = toast; }, [toast]);

  const saveEngagements = useCallback(async (updated: TenderEngagement[]) => {
    setEngagements(updated);
    await umsWriteTendersFile(orgId, 'tender_engagements.json', { schema_version: 1, engagements: updated });
  }, [orgId]);

  const saveRounds = useCallback(async (updated: TenderRound[]) => {
    setRounds(updated);
    await umsWriteTendersFile(orgId, 'tender_rounds.json', { schema_version: 1, rounds: updated });
  }, [orgId]);

  const saveSubprojects = useCallback(async (updated: SubProject[]) => {
    setSubprojects(updated);
    await umsWriteTendersFile(orgId, 'tender_subprojects.json', { schema_version: 1, subprojects: updated });
  }, [orgId]);

  const saveChecklistItems = useCallback(async (updated: RoundChecklistItem[]) => {
    setChecklistItems(updated);
    await umsWriteTendersFile(orgId, 'tender_checklist_items.json', { schema_version: 1, checklist_items: updated });
  }, [orgId]);

  const saveClients = useCallback(async (updated: TenderClient[]) => {
    setClients(updated);
    await umsWriteTendersFile(orgId, 'tender_clients.json', { schema_version: 1, clients: updated });
  }, [orgId]);

  const saveFiles = useCallback(async (updated: TenderFile[]) => {
    setFiles(updated);
    await umsWriteTendersFile(orgId, 'tender_files.json', { schema_version: 1, files: updated });
  }, [orgId]);

  // ---------------------------------------------------------------------------
  // Migration helper (DEC-090, DEC-091) - idempotent
  // ---------------------------------------------------------------------------

  const migrateChecklistData = useCallback(
    async (
      rawItems: RoundChecklistItem[],
      rawFiles: TenderFile[],
    ): Promise<{ items: RoundChecklistItem[]; files: TenderFile[]; migrated: boolean }> => {
      const itemsMigrated = rawItems.map(item => {
        if (item.state === 'in_progress') {
          const fileCount = rawFiles.filter(f => f.checklist_item_id === item.id && !f.deleted_at).length;
          const hasFile = fileCount > 0 || !!item.file_id;
          return { ...item, state: hasFile ? 'attached' : 'pending' };
        }
        if (item.state === 'not_applicable') {
          return { ...item, state: 'not_required' };
        }
        return item;
      });

      const filesMigrated = rawFiles.map(f => {
        if (!f.checklist_item_id) {
          const owner = itemsMigrated.find(i => i.file_id === f.id);
          if (owner) return { ...f, checklist_item_id: owner.id };
        }
        return f;
      });

      const itemsChanged = JSON.stringify(itemsMigrated) !== JSON.stringify(rawItems);
      const filesChanged = JSON.stringify(filesMigrated) !== JSON.stringify(rawFiles);

      return {
        items: itemsMigrated,
        files: filesMigrated,
        migrated: itemsChanged || filesChanged,
      };
    },
    [],
  );

  // ---------------------------------------------------------------------------
  // Load all
  // ---------------------------------------------------------------------------

  const loadAll = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setIsRefreshing(true);
    try {
      const [eng, rnd, sub, chk, cli, tpl, tpli, fil] = await Promise.all([
        umsReadTendersFile<{ engagements: TenderEngagement[] }>(orgId, 'tender_engagements.json', forceRefresh),
        umsReadTendersFile<{ rounds: TenderRound[] }>(orgId, 'tender_rounds.json', forceRefresh),
        umsReadTendersFile<{ subprojects: SubProject[] }>(orgId, 'tender_subprojects.json', forceRefresh),
        umsReadTendersFile<{ checklist_items: RoundChecklistItem[] }>(orgId, 'tender_checklist_items.json', forceRefresh),
        umsReadTendersFile<{ clients: TenderClient[] }>(orgId, 'tender_clients.json', forceRefresh),
        umsReadTendersFile<{ templates: ChecklistTemplate[] }>(orgId, 'checklist_templates.json', forceRefresh),
        umsReadTendersFile<{ template_items: ChecklistTemplateItem[] }>(orgId, 'checklist_template_items.json', forceRefresh),
        umsReadTendersFile<{ files: TenderFile[] }>(orgId, 'tender_files.json', forceRefresh),
      ]);

      const rawItems = chk.checklist_items || [];
      const rawFiles = fil.files || [];
      const { items: migratedItems, files: migratedFiles, migrated } = await migrateChecklistData(rawItems, rawFiles);

      setEngagements(eng.engagements || []);
      setRounds(rnd.rounds || []);
      setSubprojects(sub.subprojects || []);
      setChecklistItems(migratedItems);
      setClients(cli.clients || []);
      setTemplates(tpl.templates || []);
      setTemplateItems(tpli.template_items || []);
      setFiles(migratedFiles);

      if (migrated) {
        console.info('[Tenders] Running migration: state rename + orphan file link repair');
        try {
          await umsWriteTendersFile(orgId, 'tender_checklist_items.json', {
            schema_version: 1, checklist_items: migratedItems,
          });
          await umsWriteTendersFile(orgId, 'tender_files.json', {
            schema_version: 1, files: migratedFiles,
          });
        } catch (migErr) {
          console.warn('[Tenders] Migration write failed:', migErr);
        }
      }

      if ((tpl.templates || []).length === 0) {
        try {
          await umsSeedChecklistTemplate(orgId);
          const tpl2 = await umsReadTendersFile<{ templates: ChecklistTemplate[] }>(orgId, 'checklist_templates.json', false);
          const tpli2 = await umsReadTendersFile<{ template_items: ChecklistTemplateItem[] }>(orgId, 'checklist_template_items.json', false);
          setTemplates(tpl2.templates || []);
          setTemplateItems(tpli2.template_items || []);
        } catch (seedErr) {
          console.warn('Template seed failed:', seedErr);
        }
      }
    } catch (err) {
      toastRef.current(`Failed to load tenders: ${err}`, 'error');
    } finally {
      setLoading(false);
      if (forceRefresh) setIsRefreshing(false);
    }
  }, [orgId, migrateChecklistData]);

  useEffect(() => {
    loadAll(false);
    const unlisten = listen<string>('pipeline-updated', (event) => {
      if (event.payload === 'tenders') {
        loadAll(false);
      }
    });
    return () => { unlisten.then(f => f()); };
  }, [loadAll]);

  // Auto-expiry
  useEffect(() => {
    if (autoExpiringRef.current) return;
    if (!rounds || rounds.length === 0) return;
    const toExpire = rounds.filter(roundShouldAutoExpire);
    if (toExpire.length === 0) return;
    autoExpiringRef.current = true;
    (async () => {
      try {
        for (const round of toExpire) {
          try {
            await umsRecordRoundOutcome(
              orgId,
              round.id,
              'expired',
              'Auto-expired: validity period elapsed since submission',
            );
            console.info('Auto-expired round', round.id);
          } catch (err) {
            console.warn('Auto-expire failed for', round.id, err);
          }
        }
        await loadAll(false);
      } finally {
        autoExpiringRef.current = false;
      }
    })();
  }, [rounds, orgId, loadAll]);

  // Auto-fill tracker number
  useEffect(() => {
    if (modal === 'create-round' && !newRound.tracker_no) {
      umsGenerateTrackerNo(orgId)
        .then((t: string) => {
          setNewRound(r => (r.tracker_no ? r : { ...r, tracker_no: t }));
        })
        .catch(() => { /* backend will generate on save if this fails */ });
    }
  }, [modal, orgId, newRound.tracker_no]);

  // Load compliance docs
  useEffect(() => {
    if (modal === 'attach-compliance') {
      invoke<string>('get_company_profile', { orgId })
        .then(raw => {
          try {
            const p = JSON.parse(raw);
            setComplianceFamilies(p.compliance_docs || []);
          } catch {
            setComplianceFamilies([]);
          }
        })
        .catch(() => setComplianceFamilies([]));
    }
  }, [modal, orgId]);

  const visibleEngagements = useMemo(() => {
    return engagements
      .filter(e => showBinned ? !!e.deleted_at : !e.deleted_at)
      .filter(e => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        if (e.title.toLowerCase().includes(q)) return true;
        const c = clients.find(cl => cl.id === e.client_id);
        return c ? c.name.toLowerCase().includes(q) : false;
      })
      .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  }, [engagements, clients, searchQuery, showBinned]);

  const selectedEngagement = useMemo(
    () => engagements.find(e => e.id === selectedEngagementId) || null,
    [engagements, selectedEngagementId],
  );

  const selectedRound = useMemo(
    () => rounds.find(r => r.id === selectedRoundId) || null,
    [rounds, selectedRoundId],
  );

  const engagementRounds = useMemo(() => {
    if (!selectedEngagement) return [];
    return rounds
      .filter(r => r.engagement_id === selectedEngagement.id && !r.deleted_at)
      .sort((a, b) => b.round_number - a.round_number);
  }, [rounds, selectedEngagement]);

  const previousRoundForCopy = useMemo(
    () => (engagementRounds.length > 0 ? engagementRounds[0] : null),
    [engagementRounds],
  );

  const previousRoundSubprojectCount = useMemo(() => {
    if (!previousRoundForCopy) return 0;
    return subprojects.filter(s => s.round_id === previousRoundForCopy.id && !s.deleted_at).length;
  }, [previousRoundForCopy, subprojects]);

  const roundItems = useMemo(
    () => selectedRoundId ? checklistItems.filter(i => i.round_id === selectedRoundId && !i.deleted_at) : [],
    [checklistItems, selectedRoundId],
  );

  const binnedRoundItems = useMemo(
    () => selectedRoundId ? checklistItems.filter(i => i.round_id === selectedRoundId && !!i.deleted_at) : [],
    [checklistItems, selectedRoundId],
  );

  const checklistByCategory = useMemo(() => {
    const groups: Record<string, RoundChecklistItem[]> = {};
    for (const item of roundItems) {
      const cat = item.category || 'Uncategorised';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(item);
    }
    const cats = Object.keys(groups).sort((a, b) => {
      if (a === 'Uncategorised') return 1;
      if (b === 'Uncategorised') return -1;
      return a.localeCompare(b);
    });
    return cats.map(cat => ({ category: cat, items: groups[cat] }));
  }, [roundItems]);

  const roundSubprojects = useMemo(
    () => selectedRoundId ? subprojects.filter(s => s.round_id === selectedRoundId && !s.deleted_at) : [],
    [subprojects, selectedRoundId],
  );

  const roundFiles = useMemo(
    () => selectedRoundId ? files.filter(f => f.round_id === selectedRoundId && !f.deleted_at) : [],
    [files, selectedRoundId],
  );

  const binnedRoundFiles = useMemo(
    () => selectedRoundId ? files.filter(f => f.round_id === selectedRoundId && !!f.deleted_at) : [],
    [files, selectedRoundId],
  );

  const filesByItem = useMemo(() => {
    const map: Record<string, TenderFile[]> = {};
    for (const f of roundFiles) {
      if (f.checklist_item_id) {
        if (!map[f.checklist_item_id]) map[f.checklist_item_id] = [];
        map[f.checklist_item_id].push(f);
      }
    }
    return map;
  }, [roundFiles]);

  const templateItemsById = useMemo(() => {
    const map: Record<string, ChecklistTemplateItem> = {};
    for (const ti of templateItems) map[ti.id] = ti;
    return map;
  }, [templateItems]);

  const getClientName = useCallback((clientId: string): string => {
    const c = clients.find(cl => cl.id === clientId);
    return c ? c.name : '';
  }, [clients]);

  const toggleCategory = useCallback((cat: string) => {
    setCollapsedCategories(prev => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat); else next.add(cat);
      return next;
    });
  }, []);

  const ensureClient = useCallback(async (name: string): Promise<string> => {
    const trimmed = name.trim();
    const normalised = trimmed.toLowerCase().replace(/\s+/g, ' ');
    const existing = clientsRef.current.find(c => c.normalised_name === normalised);
    if (existing) return existing.id;

    const clientId = umsUuidv7();
    const now = new Date().toISOString();
    const newClient: TenderClient = {
      id: clientId,
      name: trimmed,
      normalised_name: normalised,
      is_government: false,
      is_soe: false,
      evaluation_timeout_days: null,
      evaluation_warning_days: null,
      expiry_cleanup_days: null,
      created_at: now,
      updated_at: now,
      archived_at: null,
      deleted_at: null,
      deleted_by: null,
      deleted_reason: null,
      restored_at: null,
    };
    await saveClients([...clientsRef.current, newClient]);
    return clientId;
  }, [saveClients]);

  const handleCreateEngagement = useCallback(async () => {
    if (!newEngagement.title.trim()) {
      toastRef.current('Title is required', 'error');
      return;
    }
    try {
      const clientId = newEngagement.client_name.trim()
        ? await ensureClient(newEngagement.client_name)
        : '';
      const now = new Date().toISOString();
      const engagement: TenderEngagement = {
        id: umsUuidv7(),
        client_id: clientId,
        title: newEngagement.title.trim(),
        description: newEngagement.description.trim(),
        owner_id: user.id,
        visibility: 'company',
        number_tender: null,
        current_round_id: null,
        bid_validity_period_days: null,
        is_government_tender: null,
        is_soe_tender: null,
        detected_sbds: null,
        expiry_cleanup_days: null,
        created_at: now,
        updated_at: now,
        archived_at: null,
        deleted_at: null,
        deleted_by: null,
        deleted_reason: null,
        restored_at: null,
      };
      await saveEngagements([engagement, ...engagementsRef.current]);
      setSelectedEngagementId(engagement.id);
      setSelectedRoundId(null);
      setModal(null);
      setNewEngagement({ title: '', client_name: '', description: '' });
      toastRef.current('Engagement created', 'success');
    } catch (err) {
      toastRef.current(`Create failed: ${err}`, 'error');
    }
  }, [newEngagement, user.id, ensureClient, saveEngagements]);

  const handleCreateRound = useCallback(async () => {
    if (!selectedEngagement) return;
    try {
      const now = new Date().toISOString();
      const existingForEng = roundsRef.current.filter(r => r.engagement_id === selectedEngagement.id);
      const nextNum = existingForEng.length > 0
        ? Math.max(...existingForEng.map(r => r.round_number)) + 1
        : 1;

      let trackerNo = newRound.tracker_no.trim();
      if (!trackerNo) {
        try {
          trackerNo = await umsGenerateTrackerNo(orgId);
        } catch {
          trackerNo = '';
        }
      }

      const round: TenderRound = {
        id: umsUuidv7(),
        engagement_id: selectedEngagement.id,
        round_number: nextNum,
        type: newRound.type,
        title: newRound.title.trim() || `${ROUND_TYPE_LABELS[newRound.type]} Round ${nextNum}`,
        client_reference: newRound.client_reference.trim() || null,
        tracker_no: trackerNo || null,
        closing_date: newRound.closing_date || null,
        submitted_at: null,
        outcome_at: null,
        state: 'preparing',
        outcome: null,
        outcome_notes: null,
        validity_period_days: newRound.validity_period_days ? Number(newRound.validity_period_days) : null,
        expected_response_by: null,
        snapshot_ref: null,
        archive_ref: null,
        created_at: now,
        updated_at: now,
        archived_at: null,
        deleted_at: null,
        deleted_by: null,
        deleted_reason: null,
        restored_at: null,
      };

      const activeTemplate = templates.find(t => t.is_active) || templates[0];
      const applicableTemplateItems = activeTemplate
        ? templateItems.filter(ti =>
            ti.template_id === activeTemplate.id && templateItemAppliesToRound(ti, newRound.type)
          )
        : [];

      const checklistInstances: RoundChecklistItem[] = applicableTemplateItems.map(ti => ({
        id: umsUuidv7(),
        round_id: round.id,
        template_item_id: ti.id,
        name: ti.name,
        description: ti.description,
        where_to_get: ti.where_to_get,
        validity_rule: ti.validity_rule,
        classification: ti.classification,
        category: ti.category,
        state: 'pending',
        state_changed_at: null,
        state_changed_by: null,
        file_id: null,
        form_data: null,
        linked_compliance_id: null,
        linked_self_assessment_id: null,
        notes: '',
        source: 'template',
        source_ref: null,
        issue_date: null,
        expiry_date: null,
        is_optional: false,
        created_at: now,
        updated_at: now,
        archived_at: null,
        deleted_at: null,
        deleted_by: null,
        deleted_reason: null,
        restored_at: null,
      }));

      await saveRounds([...roundsRef.current, round]);
      if (checklistInstances.length > 0) {
        await saveChecklistItems([...checklistItemsRef.current, ...checklistInstances]);
      }

      if (copySubprojects && previousRoundForCopy && previousRoundSubprojectCount > 0) {
        const sourceSubprojects = subprojectsRef.current.filter(
          s => s.round_id === previousRoundForCopy.id && !s.deleted_at
        );
        const copies: SubProject[] = sourceSubprojects.map(s => ({
          ...s,
          id: umsUuidv7(),
          round_id: round.id,
          status: 'not_started',
          created_at: now,
          updated_at: now,
          archived_at: null,
          deleted_at: null,
          deleted_by: null,
          deleted_reason: null,
          restored_at: null,
        }));
        if (copies.length > 0) {
          await saveSubprojects([...subprojectsRef.current, ...copies]);
        }
      }

      setSelectedRoundId(round.id);
      setActiveTab('checklist');
      setModal(null);
      setNewRound({
        type: 'rfi', title: '', closing_date: '',
        client_reference: '', tracker_no: '', validity_period_days: '',
      });
      setCopySubprojects(false);
      setCollapsedCategories(new Set());
      toastRef.current(
        `Round ${nextNum} created with ${checklistInstances.length} checklist item(s)${trackerNo ? ` · ${trackerNo}` : ''}`,
        'success',
      );
    } catch (err) {
      toastRef.current(`Create round failed: ${err}`, 'error');
    }
  }, [selectedEngagement, newRound, templates, templateItems, saveRounds, saveChecklistItems, saveSubprojects, orgId, copySubprojects, previousRoundForCopy, previousRoundSubprojectCount]);

  const handleStartNextRound = useCallback(() => {
    if (!selectedRound) return;
    const suggestion = NEXT_TYPE_SUGGESTION[selectedRound.type] || 'tender';
    setNewRound({
      type: suggestion,
      title: '',
      closing_date: '',
      client_reference: '',
      tracker_no: '',
      validity_period_days: selectedRound.validity_period_days ? String(selectedRound.validity_period_days) : '',
    });
    setCopySubprojects(previousRoundSubprojectCount > 0);
    setModal('create-round');
  }, [selectedRound, previousRoundSubprojectCount]);

  // ---------------------------------------------------------------------------
  // Submit (via summary modal)
  // ---------------------------------------------------------------------------

  const handleOpenSubmitSummary = useCallback(() => {
    if (!selectedRound) return;
    if (selectedRound.state !== 'preparing') {
      toastRef.current('Only a preparing round can be submitted', 'error');
      return;
    }
    setModal('submit-summary');
  }, [selectedRound]);

  const handleConfirmSubmit = useCallback(async () => {
    if (!selectedRound) return;
    try {
      await umsSubmitTenderRound(orgId, selectedRound.id, user.id);
      await loadAll(false);
      setModal(null);
      toastRef.current('Round submitted', 'success');
    } catch (err) {
      toastRef.current(`Submit failed: ${err}`, 'error');
    }
  }, [selectedRound, orgId, user.id, loadAll]);

  const handleUnsubmitRound = useCallback(async () => {
    if (!selectedRound) return;
    if (!window.confirm('Unsubmit this round? Files remain on S3 but the state reverts to preparing.')) return;
    try {
      await umsUnsubmitTenderRound(orgId, selectedRound.id);
      await loadAll(false);
      toastRef.current('Round unsubmitted', 'success');
    } catch (err) {
      toastRef.current(`Unsubmit failed: ${err}`, 'error');
    }
  }, [selectedRound, orgId, loadAll]);

  const handleRecordOutcome = useCallback(async () => {
    if (!selectedRound) return;
    try {
      await umsRecordRoundOutcome(orgId, selectedRound.id, outcomeForm.outcome, outcomeForm.notes || undefined);
      await loadAll(false);
      setModal(null);
      setOutcomeForm({ outcome: 'pending', notes: '' });
      toastRef.current(`Outcome recorded: ${ROUND_OUTCOME_LABELS[outcomeForm.outcome]}`, 'success');
    } catch (err) {
      toastRef.current(`Record outcome failed: ${err}`, 'error');
    }
  }, [selectedRound, outcomeForm, orgId, loadAll]);

  // ---------------------------------------------------------------------------
  // Checklist item actions
  // ---------------------------------------------------------------------------

  const handleItemStateChange = useCallback(async (itemId: string, newState: string) => {
    if (!canWrite) return;
    const now = new Date().toISOString();
    const updated = checklistItemsRef.current.map(i =>
      i.id === itemId
        ? { ...i, state: newState, state_changed_at: now, state_changed_by: user.id, updated_at: now }
        : i
    );
    await saveChecklistItems(updated);
  }, [canWrite, user.id, saveChecklistItems]);

  const handleSignOffItem = useCallback(async (itemId: string) => {
    if (!canWrite) return;
    const now = new Date().toISOString();
    const updated = checklistItemsRef.current.map(i =>
      i.id === itemId
        ? { ...i, state: 'done', state_changed_at: now, state_changed_by: user.id, updated_at: now }
        : i
    );
    await saveChecklistItems(updated);
  }, [canWrite, user.id, saveChecklistItems]);

  const handleSignOffAllAttached = useCallback(async () => {
    if (!canWrite || !selectedRound) return;
    const attachedInRound = checklistItemsRef.current.filter(
      i => i.round_id === selectedRound.id && i.state === 'attached' && !i.deleted_at
    );
    if (attachedInRound.length === 0) {
      toastRef.current('No attached items to sign off', 'info');
      return;
    }
    const now = new Date().toISOString();
    const attachedIds = new Set(attachedInRound.map(i => i.id));
    const updated = checklistItemsRef.current.map(i =>
      attachedIds.has(i.id)
        ? { ...i, state: 'done', state_changed_at: now, state_changed_by: user.id, updated_at: now }
        : i
    );
    await saveChecklistItems(updated);
    toastRef.current(`Signed off ${attachedInRound.length} item(s)`, 'success');
  }, [canWrite, selectedRound, user.id, saveChecklistItems]);

  const handleToggleOptional = useCallback(async (itemId: string) => {
    if (!canWrite) return;
    const now = new Date().toISOString();
    const updated = checklistItemsRef.current.map(i =>
      i.id === itemId ? { ...i, is_optional: !i.is_optional, updated_at: now } : i
    );
    await saveChecklistItems(updated);
  }, [canWrite, saveChecklistItems]);

  const handleNotesSave = useCallback(async (itemId: string, text: string) => {
    if (!canWrite) return;
    const now = new Date().toISOString();
    const updated = checklistItemsRef.current.map(i =>
      i.id === itemId ? { ...i, notes: text, updated_at: now } : i
    );
    await saveChecklistItems(updated);
    setEditingNoteId(null);
    setNoteDraft('');
  }, [canWrite, saveChecklistItems]);

  const handleDeleteChecklistItem = useCallback(async (itemId: string) => {
    if (!canWrite) return;
    if (!window.confirm('Delete this item? It moves to the bin and can be restored.')) return;
    const now = new Date().toISOString();
    const updated = checklistItemsRef.current.map(i =>
      i.id === itemId
        ? { ...i, deleted_at: now, deleted_by: user.id, updated_at: now }
        : i
    );
    await saveChecklistItems(updated);
    toastRef.current('Item binned', 'success');
  }, [canWrite, user.id, saveChecklistItems]);

  const handleRestoreChecklistItem = useCallback(async (itemId: string) => {
    if (!canWrite) return;
    const now = new Date().toISOString();
    const updated = checklistItemsRef.current.map(i =>
      i.id === itemId
        ? { ...i, deleted_at: null, deleted_by: null, restored_at: now, updated_at: now }
        : i
    );
    await saveChecklistItems(updated);
    toastRef.current('Item restored', 'success');
  }, [canWrite, saveChecklistItems]);

  const handleAddChecklistItem = useCallback(async () => {
    if (!selectedRound) return;
    const trimmed = newChecklistItem.name.trim();
    if (!trimmed) {
      toastRef.current('Item name is required', 'error');
      return;
    }
    const lower = trimmed.toLowerCase();
    const sameName = checklistItemsRef.current.filter(
      i => i.round_id === selectedRound.id && i.name.toLowerCase() === lower
    );
    const activeMatch = sameName.find(i => !i.deleted_at);
    const binnedMatch = sameName.find(i => !!i.deleted_at);

    if (activeMatch) {
      toastRef.current(
        'An item with this name already exists in this round. Use a different name or edit the existing one.',
        'error',
      );
      return;
    }
    if (binnedMatch) {
      const restore = window.confirm(
        `An item named "${binnedMatch.name}" is in the bin. Restore it instead?\n\nOK = Restore the binned item\nCancel = add a new item anyway`,
      );
      if (restore) {
        await handleRestoreChecklistItem(binnedMatch.id);
        setModal(null);
        setNewChecklistItem({ name: '', description: '', classification: 'attach_new', category: 'Manual', is_optional: false });
        return;
      }
    }
    try {
      const now = new Date().toISOString();
      const item: RoundChecklistItem = {
        id: umsUuidv7(),
        round_id: selectedRound.id,
        template_item_id: null,
        name: trimmed,
        description: newChecklistItem.description.trim(),
        where_to_get: null,
        validity_rule: null,
        classification: newChecklistItem.classification,
        category: newChecklistItem.category,
        state: 'pending',
        state_changed_at: null,
        state_changed_by: null,
        file_id: null,
        form_data: null,
        linked_compliance_id: null,
        linked_self_assessment_id: null,
        notes: '',
        source: 'manual',
        source_ref: null,
        issue_date: null,
        expiry_date: null,
        is_optional: newChecklistItem.is_optional,
        created_at: now,
        updated_at: now,
        archived_at: null,
        deleted_at: null,
        deleted_by: null,
        deleted_reason: null,
        restored_at: null,
      };
      await saveChecklistItems([...checklistItemsRef.current, item]);
      setModal(null);
      setNewChecklistItem({ name: '', description: '', classification: 'attach_new', category: 'Manual', is_optional: false });
      toastRef.current('Item added', 'success');
    } catch (err) {
      toastRef.current(`Add item failed: ${err}`, 'error');
    }
  }, [selectedRound, newChecklistItem, saveChecklistItems, handleRestoreChecklistItem]);

  // ---------------------------------------------------------------------------
  // File actions
  // ---------------------------------------------------------------------------

  const handleFileUpload = useCallback(async (roundId: string, checklistItemId?: string) => {
    if (!canWrite) return;
    try {
      const selected = await open({ multiple: false, title: 'Attach file' });
      if (!selected || typeof selected !== 'string') return;

      const fileId = umsUuidv7();
      const filename = selected.split(/[\\/]/).pop() || 'file';
      const localPath = await umsUploadTendersFile(orgId, fileId, roundId, selected, null);
      const now = new Date().toISOString();

      const newFile: TenderFile = {
        id: fileId,
        round_id: roundId,
        sub_project_id: null,
        checklist_item_id: checklistItemId || null,
        file_name: filename,
        local_path: localPath,
        file_size: 0,
        content_type: '',
        uploaded_by: user.id,
        uploaded_at: now,
        s3_key: null,
        snapshot_key: null,
        description: '',
        linked_compliance_id: null,
        compliance_expires_at: null,
        created_at: now,
        updated_at: now,
        deleted_at: null,
        deleted_by: null,
        deleted_reason: null,
        restored_at: null,
      };

      await saveFiles([...filesRef.current, newFile]);

      if (checklistItemId) {
        const updatedItems = checklistItemsRef.current.map(i =>
          i.id === checklistItemId
            ? {
                ...i,
                state: i.state === 'pending' ? 'attached' : i.state,
                state_changed_at: i.state === 'pending' ? now : i.state_changed_at,
                state_changed_by: i.state === 'pending' ? user.id : i.state_changed_by,
                updated_at: now,
              }
            : i
        );
        await saveChecklistItems(updatedItems);
      }

      toastRef.current(`Attached ${filename}`, 'success');
    } catch (err) {
      toastRef.current(`Upload failed: ${err}`, 'error');
    }
  }, [canWrite, orgId, user.id, saveFiles, saveChecklistItems]);

  const handleAttachCompliance = useCallback(async (family: ComplianceFamily) => {
    if (!selectedRound || !attachingToItemId) return;
    const current = getCurrentVersion(family) as ComplianceVersion | null;
    if (!current || !current.file_key) {
      toastRef.current('This compliance document has no attached file.', 'error');
      return;
    }
    try {
      const localPath = await invoke<string | null>('resolve_compliance_file', {
        orgId,
        familyId: family.id,
        versionId: current.id,
      });
      if (!localPath) {
        toastRef.current(
          'Compliance file not cached. Open Company Profile and click Refresh Cache, then try again.',
          'error',
        );
        return;
      }

      const fileId = umsUuidv7();
      const ext = localPath.split('.').pop() || 'pdf';
      const cleanName = `${family.name}.${ext}`;
      const destPath = await umsUploadTendersFile(orgId, fileId, selectedRound.id, localPath, cleanName);
      const now = new Date().toISOString();

      const newFile: TenderFile = {
        id: fileId,
        round_id: selectedRound.id,
        sub_project_id: null,
        checklist_item_id: attachingToItemId,
        file_name: cleanName,
        local_path: destPath,
        file_size: 0,
        content_type: '',
        uploaded_by: user.id,
        uploaded_at: now,
        s3_key: null,
        snapshot_key: null,
        description: '',
        linked_compliance_id: family.id,
        compliance_expires_at: current.expiry_date || null,
        created_at: now,
        updated_at: now,
        deleted_at: null,
        deleted_by: null,
        deleted_reason: null,
        restored_at: null,
      };
      await saveFiles([...filesRef.current, newFile]);

      const updatedItems = checklistItemsRef.current.map(i =>
        i.id === attachingToItemId
          ? {
              ...i,
              state: i.state === 'pending' ? 'attached' : i.state,
              state_changed_at: i.state === 'pending' ? now : i.state_changed_at,
              state_changed_by: i.state === 'pending' ? user.id : i.state_changed_by,
              updated_at: now,
            }
          : i
      );
      await saveChecklistItems(updatedItems);

      toastRef.current(`Attached: ${family.name}`, 'success');
      setModal(null);
      setAttachingToItemId(null);
    } catch (err) {
      toastRef.current(`Attach failed: ${err}`, 'error');
    }
  }, [selectedRound, attachingToItemId, orgId, user.id, saveFiles, saveChecklistItems]);

  const handleOpenFile = useCallback(async (file: TenderFile) => {
    try {
      await invoke('open_local_folder', { path: file.local_path });
    } catch (err) {
      toastRef.current(`Could not open file: ${err}`, 'error');
    }
  }, []);

  const handleDetachFile = useCallback(async (fileId: string) => {
    if (!canWrite) return;
    if (!window.confirm('Detach this file from the checklist item? The file remains in Submission files.')) return;
    const file = filesRef.current.find(f => f.id === fileId);
    if (!file) return;
    const now = new Date().toISOString();
    const updatedFiles = filesRef.current.map(f =>
      f.id === fileId ? { ...f, checklist_item_id: null, updated_at: now } : f
    );
    await saveFiles(updatedFiles);

    if (file.checklist_item_id) {
      const remaining = updatedFiles.filter(
        f => f.checklist_item_id === file.checklist_item_id && !f.deleted_at
      ).length;
      const updatedItems = checklistItemsRef.current.map(i => {
        if (i.id !== file.checklist_item_id) return i;
        if (i.state === 'attached' && remaining === 0) {
          return { ...i, state: 'pending', state_changed_at: now, state_changed_by: user.id, updated_at: now };
        }
        return { ...i, updated_at: now };
      });
      await saveChecklistItems(updatedItems);
    }
  }, [canWrite, user.id, saveFiles, saveChecklistItems]);

  const handleBinFile = useCallback(async (fileId: string) => {
    if (!canWrite) return;
    const file = filesRef.current.find(f => f.id === fileId);
    if (!file) return;
    if (!window.confirm(`Delete "${file.file_name}"? It moves to the bin and can be restored.`)) return;
    const now = new Date().toISOString();
    const updatedFiles = filesRef.current.map(f =>
      f.id === fileId ? { ...f, deleted_at: now, deleted_by: user.id, updated_at: now } : f
    );
    await saveFiles(updatedFiles);

    if (file.checklist_item_id) {
      const remaining = updatedFiles.filter(
        f => f.checklist_item_id === file.checklist_item_id && !f.deleted_at
      ).length;
      const updatedItems = checklistItemsRef.current.map(i => {
        if (i.id !== file.checklist_item_id) return i;
        if (i.state === 'attached' && remaining === 0) {
          return { ...i, state: 'pending', state_changed_at: now, state_changed_by: user.id, updated_at: now };
        }
        return { ...i, updated_at: now };
      });
      await saveChecklistItems(updatedItems);
    }

    toastRef.current('File binned', 'success');
  }, [canWrite, user.id, saveFiles, saveChecklistItems]);

  const handleRestoreFile = useCallback(async (fileId: string) => {
    if (!canWrite) return;
    const now = new Date().toISOString();
    const updatedFiles = filesRef.current.map(f =>
      f.id === fileId ? { ...f, deleted_at: null, deleted_by: null, restored_at: now, updated_at: now } : f
    );
    await saveFiles(updatedFiles);

    const restored = updatedFiles.find(f => f.id === fileId);
    if (restored?.checklist_item_id) {
      const item = checklistItemsRef.current.find(i => i.id === restored.checklist_item_id && !i.deleted_at);
      if (item && item.state === 'pending') {
        const updatedItems = checklistItemsRef.current.map(i =>
          i.id === item.id
            ? { ...i, state: 'attached', state_changed_at: now, state_changed_by: user.id, updated_at: now }
            : i
        );
        await saveChecklistItems(updatedItems);
      }
    }

    toastRef.current('File restored', 'success');
  }, [canWrite, user.id, saveFiles, saveChecklistItems]);

  const handleUpdateFile = useCallback(async (fileId: string, patch: Partial<TenderFile>) => {
    if (!canWrite) return;
    const now = new Date().toISOString();
    const updated = filesRef.current.map(f =>
      f.id === fileId ? { ...f, ...patch, updated_at: now } : f
    );
    await saveFiles(updated);
  }, [canWrite, saveFiles]);

  // ---------------------------------------------------------------------------
  // Sub-project actions
  // ---------------------------------------------------------------------------

  const handleAddSubproject = useCallback(async () => {
    if (!selectedRound) return;
    if (!newSubproject.title.trim()) {
      toastRef.current('Title is required', 'error');
      return;
    }
    try {
      const now = new Date().toISOString();
      const sp: SubProject = {
        id: umsUuidv7(),
        round_id: selectedRound.id,
        title: newSubproject.title.trim(),
        description: newSubproject.description.trim(),
        owner_person_id: newSubproject.owner_person_id.trim() || null,
        deadline: newSubproject.deadline || null,
        status: 'not_started',
        becomes_workstream_on_award: newSubproject.becomes_workstream_on_award,
        created_at: now,
        updated_at: now,
        archived_at: null,
        deleted_at: null,
        deleted_by: null,
        deleted_reason: null,
        restored_at: null,
      };
      await saveSubprojects([...subprojectsRef.current, sp]);
      setModal(null);
      setNewSubproject({ title: '', description: '', owner_person_id: '', deadline: '', becomes_workstream_on_award: false });
      toastRef.current('Sub-project added', 'success');
    } catch (err) {
      toastRef.current(`Add sub-project failed: ${err}`, 'error');
    }
  }, [selectedRound, newSubproject, saveSubprojects]);

  const handleEditSubproject = useCallback(async () => {
    if (!editingSubproject) return;
    try {
      const now = new Date().toISOString();
      const updated = subprojectsRef.current.map(s =>
        s.id === editingSubproject.id
          ? { ...s, ...newSubproject, deadline: newSubproject.deadline || null, owner_person_id: newSubproject.owner_person_id.trim() || null, updated_at: now }
          : s
      );
      await saveSubprojects(updated);
      setModal(null);
      setEditingSubproject(null);
      setNewSubproject({ title: '', description: '', owner_person_id: '', deadline: '', becomes_workstream_on_award: false });
      toastRef.current('Sub-project updated', 'success');
    } catch (err) {
      toastRef.current(`Edit failed: ${err}`, 'error');
    }
  }, [editingSubproject, newSubproject, saveSubprojects]);

  const handleSubprojectStatus = useCallback(async (subprojectId: string, status: string) => {
    if (!canWrite) return;
    const now = new Date().toISOString();
    const updated = subprojectsRef.current.map(s =>
      s.id === subprojectId ? { ...s, status, updated_at: now } : s
    );
    await saveSubprojects(updated);
  }, [canWrite, saveSubprojects]);

  const handleDeleteSubproject = useCallback(async (subprojectId: string) => {
    if (!canWrite) return;
    if (!window.confirm('Delete this sub-project? It moves to the bin.')) return;
    const now = new Date().toISOString();
    const updated = subprojectsRef.current.map(s =>
      s.id === subprojectId ? { ...s, deleted_at: now, deleted_by: user.id, updated_at: now } : s
    );
    await saveSubprojects(updated);
    toastRef.current('Sub-project binned', 'success');
  }, [canWrite, user.id, saveSubprojects]);

  const handleBinEngagement = useCallback(async (engagementId: string) => {
    if (!canWrite) return;
    if (!window.confirm('Bin this engagement? It can be restored later.')) return;
    const now = new Date().toISOString();
    const updated = engagementsRef.current.map(e =>
      e.id === engagementId ? { ...e, deleted_at: now, deleted_by: user.id, updated_at: now } : e
    );
    await saveEngagements(updated);
    setSelectedEngagementId(null);
    setSelectedRoundId(null);
    toastRef.current('Engagement binned', 'success');
  }, [canWrite, user.id, saveEngagements]);

  const handleRestoreEngagement = useCallback(async (engagementId: string) => {
    if (!canWrite) return;
    const now = new Date().toISOString();
    const updated = engagementsRef.current.map(e =>
      e.id === engagementId ? { ...e, deleted_at: null, deleted_by: null, restored_at: now, updated_at: now } : e
    );
    await saveEngagements(updated);
    toastRef.current('Engagement restored', 'success');
  }, [canWrite, saveEngagements]);

  const handleBinRound = useCallback(async (roundId: string) => {
    if (!canWrite) return;
    if (!window.confirm('Bin this round? It can be restored later.')) return;
    const now = new Date().toISOString();
    const updated = roundsRef.current.map(r =>
      r.id === roundId ? { ...r, deleted_at: now, deleted_by: user.id, updated_at: now } : r
    );
    await saveRounds(updated);
    setSelectedRoundId(null);
    toastRef.current('Round binned', 'success');
  }, [canWrite, user.id, saveRounds]);

  // ---------------------------------------------------------------------------
  // Submit summary computations
  // ---------------------------------------------------------------------------

  const submitSummary = useMemo(() => {
    if (!selectedRound) return null;
    const required = roundItems.filter(i => !i.is_optional);
    const optional = roundItems.filter(i => i.is_optional);
    const pendingItems = required.filter(i => i.state === 'pending');
    const blockedItems = required.filter(i => i.state === 'blocked');
    const attachedItems = required.filter(i => i.state === 'attached');
    const doneItems = required.filter(i => i.state === 'done');
    const notReqItems = required.filter(i => i.state === 'not_required');
    const verificationsPending = required.filter(
      i => i.classification === 'verification_check' && i.state !== 'done' && i.state !== 'not_required'
    );
    const optionalAttached = optional.filter(i => i.state === 'attached' || i.state === 'done');
    return {
      requiredTotal: required.length,
      pendingItems, blockedItems, attachedItems, doneItems, notReqItems,
      optionalTotal: optional.length,
      optionalAttached,
      verificationsPending,
      hardBlockers: [...blockedItems, ...verificationsPending],
    };
  }, [selectedRound, roundItems]);

  if (loading) {
    return (
      <div className="tenders-page">
        <div className="page-header" style={{ marginBottom: '24px' }}>
          <div>
            <div style={{ height: '32px', width: '280px', background: 'rgba(128,128,128,0.15)', borderRadius: '6px', marginBottom: '8px' }} />
            <div style={{ height: '14px', width: '380px', background: 'rgba(128,128,128,0.1)', borderRadius: '4px' }} />
          </div>
        </div>
        <div className="glass-panel" style={{ padding: '48px', textAlign: 'center' }}>
          <div className="marker">Loading tenders...</div>
        </div>
      </div>
    );
  }

  const openCount = rounds.filter(r => !r.deleted_at && r.state !== 'closed').length;

  // Tab progress label
  const tabChecklistProgress = () => {
    const done = roundItems.filter(i => i.state === 'done').length;
    const attached = roundItems.filter(i => i.state === 'attached').length;
    const total = roundItems.length;
    if (total === 0) return `Checklist (0)`;
    const ready = done + attached;
    return `Checklist (${ready}/${total})${attached > 0 ? ` · ${done} done, ${attached} attached` : ''}`;
  };

  return (
    <div className="tenders-page">
      <div className="page-header flex-between" style={{ marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 600, marginBottom: '4px' }}>Tender Workspace</h1>
          <p className="marker">
            {visibleEngagements.length} {showBinned ? 'binned' : 'active'} engagement{visibleEngagements.length === 1 ? '' : 's'} · {openCount} open round{openCount === 1 ? '' : 's'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <button className="icon-btn" onClick={() => loadAll(true)} disabled={isRefreshing} title="Refresh from cloud">
            <RefreshCw size={16} className={isRefreshing ? 'spin' : ''} />
          </button>
          <button
            className={`outline-btn ${showBinned ? 'active' : ''}`}
            onClick={() => setShowBinned(!showBinned)}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Archive size={16} /> {showBinned ? 'Show Active' : 'Show Bin'}
          </button>
          {canWrite && (
            <button
              className="action-btn"
              onClick={() => setModal('create-engagement')}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Plus size={16} /> New Engagement
            </button>
          )}
        </div>
      </div>

      <div className="glass-panel" style={{ padding: '12px 16px', marginBottom: '16px', display: 'flex', gap: '12px', alignItems: 'center' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <Search size={14} color="var(--ubv-text-muted)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            placeholder="Search engagements or clients..."
            className="search-input"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '32px', width: '100%', height: '36px' }}
          />
        </div>
        {searchQuery && (
          <button className="text-btn" onClick={() => setSearchQuery('')} style={{ fontSize: '12px' }}>
            Clear
          </button>
        )}
      </div>

      <div className="tender-layout">
        <div className="tender-list">
          {visibleEngagements.length === 0 ? (
            <div className="glass-panel" style={{ padding: '32px', textAlign: 'center' }}>
              <div className="marker" style={{ marginBottom: '12px' }}>
                {showBinned ? 'No binned engagements.' : 'No engagements yet.'}
              </div>
              {canWrite && !showBinned && (
                <button className="action-btn" onClick={() => setModal('create-engagement')}>
                  <Plus size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Create your first engagement
                </button>
              )}
            </div>
          ) : (
            visibleEngagements.map(engagement => {
              const engRounds = rounds.filter(r => r.engagement_id === engagement.id && !r.deleted_at);
              const latest = engRounds.sort((a, b) => b.round_number - a.round_number)[0];
              const isActive = engagement.id === selectedEngagementId;
              return (
                <div
                  key={engagement.id}
                  className={`tender-list-item ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedEngagementId(engagement.id);
                    setSelectedRoundId(null);
                  }}
                >
                  <div className="flex-between">
                    <span className="marker" style={{ fontSize: '11px' }}>
                      {engRounds.length} round{engRounds.length === 1 ? '' : 's'}
                    </span>
                    {engagement.deleted_at && (
                      <span className="badge danger" style={{ fontSize: '10px' }}>Binned</span>
                    )}
                  </div>
                  <h4>{engagement.title}</h4>
                  {engagement.client_id && (
                    <div className="marker" style={{ fontSize: '11px', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Building2 size={10} /> {getClientName(engagement.client_id) || '(unknown client)'}
                    </div>
                  )}
                  {latest && (
                    <div className="marker" style={{ fontSize: '11px', marginTop: '4px' }}>
                      Latest: {ROUND_TYPE_LABELS[latest.type]} (Round {latest.round_number}) · {ROUND_STATE_LABELS[latest.state]}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="tender-detail glass-panel" style={{ padding: '24px' }}>
          {!selectedEngagement && (
            <div style={{ textAlign: 'center', padding: '64px 24px' }}>
              <FileText size={48} color="var(--ubv-text-muted)" style={{ marginBottom: '16px' }} />
              <div className="marker" style={{ fontSize: '14px' }}>
                {visibleEngagements.length === 0
                  ? 'Create an engagement to start tracking tenders.'
                  : 'Select an engagement from the list, or create a new one.'}
              </div>
            </div>
          )}

          {selectedEngagement && !selectedRound && (
            <>
              <div className="flex-between" style={{ alignItems: 'flex-start', borderBottom: '1px solid var(--ubv-border)', paddingBottom: '16px', marginBottom: '16px' }}>
                <div style={{ flex: 1 }}>
                  <h2 style={{ fontSize: '22px', fontWeight: 600, margin: '0 0 8px 0' }}>{selectedEngagement.title}</h2>
                  <div className="marker" style={{ fontSize: '12px', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                    {selectedEngagement.client_id && (
                      <span><Building2 size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />{getClientName(selectedEngagement.client_id)}</span>
                    )}
                    {selectedEngagement.number_tender && (
                      <span>Ref: {selectedEngagement.number_tender}</span>
                    )}
                  </div>
                  {selectedEngagement.description && (
                    <p className="marker" style={{ fontSize: '12px', marginTop: '8px' }}>{selectedEngagement.description}</p>
                  )}
                </div>
                {canWrite && (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    {selectedEngagement.deleted_at ? (
                      <button className="outline-btn" onClick={() => handleRestoreEngagement(selectedEngagement.id)}>
                        <Undo2 size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Restore
                      </button>
                    ) : (
                      <button
                        className="outline-btn"
                        onClick={() => handleBinEngagement(selectedEngagement.id)}
                        style={{ color: 'var(--ubv-danger)', borderColor: 'var(--ubv-danger)' }}
                      >
                        <Trash2 size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Bin
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex-between" style={{ marginBottom: '12px' }}>
                <h3 style={{ fontSize: '14px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--ubv-text-muted)' }}>
                  Rounds ({engagementRounds.length})
                </h3>
                {canWrite && !selectedEngagement.deleted_at && (
                  <button className="outline-btn" onClick={() => { setNewRound({ type: 'rfi', title: '', closing_date: '', client_reference: '', tracker_no: '', validity_period_days: '' }); setCopySubprojects(false); setModal('create-round'); }} style={{ padding: '6px 12px', fontSize: '12px' }}>
                    <Plus size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> New Round
                  </button>
                )}
              </div>

              {engagementRounds.length === 0 ? (
                <div className="marker" style={{ padding: '32px', textAlign: 'center', fontSize: '13px' }}>
                  No rounds yet. Create a round when the client issues a call (RFI, RFQ, RFP, EOI, or Tender).
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {engagementRounds.map(round => {
                    const expiry = computeExpiry(round);
                    const itemCount = checklistItems.filter(i => i.round_id === round.id && !i.deleted_at).length;
                    const doneCount = checklistItems.filter(i => i.round_id === round.id && !i.deleted_at && (i.state === 'done' || i.state === 'attached')).length;
                    return (
                      <div
                        key={round.id}
                        className="vault-item"
                        onClick={() => {
                          setSelectedRoundId(round.id);
                          setActiveTab('checklist');
                          setCollapsedCategories(new Set());
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: '14px', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span className="badge" style={{ fontSize: '10px' }}>{ROUND_TYPE_LABELS[round.type]}</span>
                            {round.title}
                            <span className={`badge ${round.state === 'submitted' ? 'warning' : round.state === 'closed' ? '' : ''}`} style={{ fontSize: '10px' }}>
                              {ROUND_STATE_LABELS[round.state]}
                            </span>
                            {round.outcome && round.outcome !== 'pending' && (
                              <span className="badge success" style={{ fontSize: '10px' }}>
                                {ROUND_OUTCOME_LABELS[round.outcome]}
                              </span>
                            )}
                          </div>
                          <div className="marker" style={{ fontSize: '11px', marginTop: '4px' }}>
                            Round {round.round_number}
                            {round.tracker_no && ` · ${round.tracker_no}`}
                            {round.closing_date && ` · Closes ${round.closing_date}`}
                            {itemCount > 0 && ` · ${doneCount}/${itemCount} ready`}
                            {expiry.daysLeft !== null && expiry.daysLeft >= 0 && !expiry.expired && (
                              <span style={{ color: expiry.warn ? 'var(--ubv-warning)' : undefined, marginLeft: '8px' }}>
                                ({expiry.basis === 'validity' ? 'validity ' : ''}{expiry.daysLeft}d left)
                              </span>
                            )}
                            {expiry.expired && (
                              <span style={{ color: 'var(--ubv-danger)', marginLeft: '8px' }}>
                                (Past {expiry.basis === 'validity' ? 'validity' : 'closing'})
                              </span>
                            )}
                          </div>
                        </div>
                        <ChevronRight size={16} color="var(--ubv-text-muted)" />
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {selectedEngagement && selectedRound && (
            <>
              <div className="flex-between" style={{ alignItems: 'flex-start', borderBottom: '1px solid var(--ubv-border)', paddingBottom: '16px', marginBottom: '16px' }}>
                <div style={{ flex: 1 }}>
                  <button
                    className="text-btn"
                    onClick={() => setSelectedRoundId(null)}
                    style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '8px' }}
                  >
                    <ChevronLeft size={14} /> Back to {selectedEngagement.title}
                  </button>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <span className="badge" style={{ fontSize: '11px' }}>{ROUND_TYPE_LABELS[selectedRound.type]}</span>
                    <h2 style={{ fontSize: '20px', fontWeight: 600, margin: 0 }}>{selectedRound.title}</h2>
                  </div>
                  <div className="marker" style={{ fontSize: '12px', display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                    <span>Round {selectedRound.round_number}</span>
                    {selectedRound.tracker_no && <span>{selectedRound.tracker_no}</span>}
                    <span>State: {ROUND_STATE_LABELS[selectedRound.state]}</span>
                    {selectedRound.closing_date && (
                      <span><Calendar size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />Closes {selectedRound.closing_date}</span>
                    )}
                    {selectedRound.submitted_at && (
                      <span>Submitted {selectedRound.submitted_at.slice(0, 16).replace('T', ' ')}</span>
                    )}
                    {selectedRound.outcome && (
                      <span>Outcome: {ROUND_OUTCOME_LABELS[selectedRound.outcome]}</span>
                    )}
                  </div>
                </div>
                {canWrite && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {selectedRound.state === 'preparing' && (
                      <button className="action-btn" onClick={handleOpenSubmitSummary}>
                        <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Submit
                      </button>
                    )}
                    {selectedRound.state === 'submitted' && (
                      <button className="outline-btn" onClick={handleUnsubmitRound}>
                        <Undo2 size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Unsubmit
                      </button>
                    )}
                    {selectedRound.state !== 'closed' && (
                      <button className="outline-btn" onClick={() => setModal('record-outcome')}>
                        <XCircle size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Record Outcome
                      </button>
                    )}
                    {selectedRound.state !== 'preparing' && (
                      <button className="outline-btn" onClick={handleStartNextRound} title="Create the next round in the sequence">
                        <ChevronRight size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Create Next Round
                      </button>
                    )}
                    <button
                      className="outline-btn"
                      onClick={() => handleBinRound(selectedRound.id)}
                      style={{ color: 'var(--ubv-danger)', borderColor: 'var(--ubv-danger)' }}
                    >
                      <Trash2 size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Bin
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '16px', borderBottom: '1px solid var(--ubv-border)', marginBottom: '16px' }}>
                {(['checklist', 'subprojects', 'files'] as const).map(tab => (
                  <button
                    key={tab}
                    className={`text-btn ${activeTab === tab ? 'active' : ''}`}
                    onClick={() => setActiveTab(tab)}
                    style={{
                      paddingBottom: '10px',
                      borderBottom: activeTab === tab ? '2px solid var(--ubv-brand-gradient-start)' : 'none',
                      color: activeTab === tab ? 'var(--ubv-text-main)' : 'var(--ubv-text-muted)',
                    }}
                  >
                    {tab === 'checklist' && tabChecklistProgress()}
                    {tab === 'subprojects' && `Sub-projects (${roundSubprojects.length})`}
                    {tab === 'files' && `Submission files (${roundFiles.length})`}
                  </button>
                ))}
              </div>

              {activeTab === 'checklist' && (
                <div>
                  <div className="flex-between" style={{ marginBottom: '12px', gap: '12px', flexWrap: 'wrap' }}>
                    <div className="marker" style={{ fontSize: '12px' }}>
                      {roundItems.filter(i => i.state === 'done').length} done · {' '}
                      {roundItems.filter(i => i.state === 'attached').length} attached · {' '}
                      {roundItems.filter(i => i.state === 'pending').length} pending · {' '}
                      {roundItems.filter(i => i.state === 'blocked').length} blocked · {' '}
                      {roundItems.filter(i => i.state === 'not_required').length} not required
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {canWrite && roundItems.some(i => i.state === 'attached') && (
                        <button className="outline-btn" onClick={handleSignOffAllAttached} style={{ padding: '6px 12px', fontSize: '12px' }}>
                          <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Sign off all attached ({roundItems.filter(i => i.state === 'attached').length})
                        </button>
                      )}
                      {canWrite && (
                        <button className="outline-btn" onClick={() => setModal('add-checklist-item')} style={{ padding: '6px 12px', fontSize: '12px' }}>
                          <Plus size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Add Item
                        </button>
                      )}
                    </div>
                  </div>

                  {roundItems.length === 0 ? (
                    <div className="marker" style={{ padding: '32px', textAlign: 'center', fontSize: '13px' }}>
                      No checklist items. {canWrite && 'Click "Add Item" or re-create the round to pull from the template.'}
                    </div>
                  ) : (
                    <div>
                      {checklistByCategory.map(({ category, items }) => {
                        const isExpanded = !collapsedCategories.has(category);
                        const ready = items.filter(i => i.state === 'done' || i.state === 'attached').length;
                        return (
                          <div key={category} className="glass-panel" style={{ marginBottom: '12px', padding: '0' }}>
                            <button
                              onClick={() => toggleCategory(category)}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '12px 16px',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                background: 'transparent',
                                border: 'none',
                                cursor: 'pointer',
                                borderBottom: isExpanded ? '1px solid var(--ubv-border)' : 'none',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <ChevronRight size={16} style={{ transform: isExpanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }} />
                                <span style={{ fontSize: '13px', fontWeight: 600 }}>{category}</span>
                              </div>
                              <span className="marker" style={{ fontSize: '11px' }}>
                                {ready}/{items.length} ready
                              </span>
                            </button>
                            {isExpanded && (
                              <div style={{ padding: '12px 16px' }}>
                                {items.map(item => {
                                  const itemFiles = filesByItem[item.id] || [];
                                  const templateItem = item.template_item_id ? templateItemsById[item.template_item_id] : null;
                                  const itemNumber = templateItem?.item_number;
                                  const isVerification = item.classification === 'verification_check';
                                  const isEditingNote = editingNoteId === item.id;
                                  return (
                                    <div key={item.id} className="vault-item" style={{ alignItems: 'flex-start', marginBottom: '8px', flexDirection: 'column' }}>
                                      <div style={{ display: 'flex', width: '100%', alignItems: 'flex-start', gap: '8px' }}>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                                            {itemNumber && (
                                              <span className="marker" style={{ fontSize: '11px', fontWeight: 600 }}>#{itemNumber}</span>
                                            )}
                                            <div style={{ fontSize: '13px', fontWeight: 500 }}>{item.name}</div>
                                            <span className="badge" style={{ fontSize: '10px' }}>
                                              {CHECKLIST_CLASSIFICATION_LABELS[item.classification] || item.classification}
                                            </span>
                                            {item.is_optional && (
                                              <span className="badge warning" style={{ fontSize: '10px' }}>OPTIONAL</span>
                                            )}
                                          </div>
                                          {item.description && (
                                            <div className="marker" style={{ fontSize: '11px', marginBottom: '2px' }}>{item.description}</div>
                                          )}
                                          {item.where_to_get && (
                                            <div className="marker" style={{ fontSize: '10px', marginBottom: '2px', fontStyle: 'italic' }}>
                                              Where to get: {item.where_to_get}
                                            </div>
                                          )}
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                                            {canWrite ? (
                                              <select
                                                value={item.state}
                                                onChange={e => handleItemStateChange(item.id, e.target.value)}
                                                className="form-input"
                                                style={{
                                                  padding: '4px 8px', fontSize: '11px', minWidth: '130px', height: '28px',
                                                  borderColor: stateColor(item.state),
                                                  borderWidth: '2px',
                                                }}
                                              >
                                                {CHECKLIST_STATE_ORDER.map(k => (
                                                  <option key={k} value={k}>{CHECKLIST_STATE_LABELS[k]}</option>
                                                ))}
                                              </select>
                                            ) : (
                                              <span className="badge" style={{ fontSize: '10px', color: stateColor(item.state) }}>
                                                {CHECKLIST_STATE_LABELS[item.state] || item.state}
                                              </span>
                                            )}

                                            {canWrite && item.state === 'attached' && (
                                              <button
                                                className="text-btn"
                                                onClick={() => handleSignOffItem(item.id)}
                                                style={{ fontSize: '11px', color: 'var(--ubv-success)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}
                                              >
                                                <CheckCircle2 size={12} /> Sign off
                                              </button>
                                            )}

                                            {!isVerification && canWrite && itemFiles.length === 0 && (
                                              item.classification === 'attach_from_profile' ? (
                                                <button
                                                  className="text-btn"
                                                  onClick={() => { setAttachingToItemId(item.id); setModal('attach-compliance'); }}
                                                  style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                                                >
                                                  <Paperclip size={11} /> From compliance
                                                </button>
                                              ) : (
                                                <button
                                                  className="text-btn"
                                                  onClick={() => handleFileUpload(selectedRound.id, item.id)}
                                                  style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                                                >
                                                  <Upload size={11} /> Attach
                                                </button>
                                              )
                                            )}

                                            {canWrite && (
                                              <button
                                                className="text-btn"
                                                onClick={() => handleToggleOptional(item.id)}
                                                style={{ fontSize: '10px', color: 'var(--ubv-text-muted)' }}
                                                title={item.is_optional ? 'Mark as required' : 'Mark as optional'}
                                              >
                                                {item.is_optional ? 'Make required' : 'Mark optional'}
                                              </button>
                                            )}

                                            {canWrite && (
                                              <button
                                                className="text-btn"
                                                onClick={() => {
                                                  if (editingNoteId === item.id) {
                                                    setEditingNoteId(null);
                                                    setNoteDraft('');
                                                  } else {
                                                    setEditingNoteId(item.id);
                                                    setNoteDraft(item.notes || '');
                                                  }
                                                }}
                                                style={{ fontSize: '10px', color: 'var(--ubv-text-muted)' }}
                                              >
                                                {item.notes ? 'Edit note' : 'Add note'}
                                              </button>
                                            )}

                                            {item.state_changed_at && (
                                              <span className="marker" style={{ fontSize: '10px' }}>
                                                {relativeTime(item.state_changed_at)}
                                              </span>
                                            )}

                                            {canWrite && (
                                              <button
                                                className="icon-btn"
                                                onClick={() => handleDeleteChecklistItem(item.id)}
                                                title="Bin item"
                                                style={{ marginLeft: 'auto', color: 'var(--ubv-danger)' }}
                                              >
                                                <Trash2 size={12} />
                                              </button>
                                            )}
                                          </div>

                                          {item.notes && !isEditingNote && (
                                            <div className="marker" style={{ fontSize: '11px', marginTop: '6px', padding: '6px 8px', background: 'rgba(128,128,128,0.06)', borderRadius: '4px', fontStyle: 'italic' }}>
                                              Note: {item.notes}
                                            </div>
                                          )}

                                          {isEditingNote && (
                                            <div style={{ marginTop: '6px' }}>
                                              <textarea
                                                className="form-input"
                                                rows={2}
                                                value={noteDraft}
                                                onChange={e => setNoteDraft(e.target.value)}
                                                placeholder="Add a note (optional, e.g. reason if not required)"
                                                autoFocus
                                                style={{ fontSize: '11px' }}
                                              />
                                              <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                                                <button
                                                  className="action-btn"
                                                  onClick={() => handleNotesSave(item.id, noteDraft)}
                                                  style={{ padding: '4px 10px', fontSize: '11px' }}
                                                >
                                                  Save
                                                </button>
                                                <button
                                                  className="outline-btn"
                                                  onClick={() => { setEditingNoteId(null); setNoteDraft(''); }}
                                                  style={{ padding: '4px 10px', fontSize: '11px' }}
                                                >
                                                  Cancel
                                                </button>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      </div>

                                      {/* Files for this item */}
                                      {itemFiles.length > 0 && (
                                        <div style={{ width: '100%', marginTop: '8px', paddingLeft: '8px', borderLeft: '2px solid var(--ubv-border)' }}>
                                          {itemFiles.map(file => {
                                            const expiryStatus = complianceExpiryStatus(file.compliance_expires_at);
                                            return (
                                              <div key={file.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0', fontSize: '11px', flexWrap: 'wrap' }}>
                                                <button
                                                  className="text-btn"
                                                  onClick={() => handleOpenFile(file)}
                                                  style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--ubv-text-main)' }}
                                                >
                                                  <Paperclip size={11} /> {file.file_name}
                                                </button>
                                                {file.linked_compliance_id && (
                                                  <span className="badge success" style={{ fontSize: '9px' }}>from compliance</span>
                                                )}
                                                {expiryStatus && (
                                                  <span className="marker" style={{ fontSize: '10px', color: expiryStatus.color }}>
                                                    ({expiryStatus.label})
                                                  </span>
                                                )}
                                                {canWrite && (
                                                  <input
                                                    type="text"
                                                    className="form-input"
                                                    placeholder="Add label (optional)"
                                                    value={file.description || ''}
                                                    onChange={e => handleUpdateFile(file.id, { description: e.target.value })}
                                                    style={{ padding: '2px 6px', fontSize: '10px', height: '22px', minWidth: '150px', flex: '1 1 150px' }}
                                                  />
                                                )}
                                                {canWrite && roundSubprojects.length > 0 && (
                                                  <select
                                                    className="form-input"
                                                    value={file.sub_project_id || ''}
                                                    onChange={e => handleUpdateFile(file.id, { sub_project_id: e.target.value || null })}
                                                    style={{ padding: '2px 6px', fontSize: '10px', height: '22px', minWidth: '120px' }}
                                                  >
                                                    <option value="">No sub-project</option>
                                                    {roundSubprojects.map(sp => (
                                                      <option key={sp.id} value={sp.id}>{sp.title}</option>
                                                    ))}
                                                  </select>
                                                )}
                                                {canWrite && (
                                                  <button
                                                    className="icon-btn"
                                                    onClick={() => handleDetachFile(file.id)}
                                                    title="Detach file (keeps it in Submission files)"
                                                    style={{ color: 'var(--ubv-text-muted)' }}
                                                  >
                                                    <X size={12} />
                                                  </button>
                                                )}
                                                {canWrite && (
                                                  <button
                                                    className="icon-btn"
                                                    onClick={() => handleBinFile(file.id)}
                                                    title="Bin file (removable, restorable)"
                                                    style={{ color: 'var(--ubv-danger)' }}
                                                  >
                                                    <Trash2 size={12} />
                                                  </button>
                                                )}
                                              </div>
                                            );
                                          })}
                                          {canWrite && !isVerification && (
                                            <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                                              <button
                                                className="text-btn"
                                                onClick={() => handleFileUpload(selectedRound.id, item.id)}
                                                style={{ fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px' }}
                                              >
                                                <Plus size={10} /> Add another file
                                              </button>
                                              <button
                                                className="text-btn"
                                                onClick={() => { setAttachingToItemId(item.id); setModal('attach-compliance'); }}
                                                style={{ fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px' }}
                                              >
                                                <Paperclip size={10} /> From compliance
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {binnedRoundItems.length > 0 && (
                    <div className="glass-panel" style={{ marginTop: '16px', padding: '0' }}>
                      <button
                        onClick={() => setShowBinnedItems(!showBinnedItems)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '12px 16px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          background: 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                          borderBottom: showBinnedItems ? '1px solid var(--ubv-border)' : 'none',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <ChevronRight size={16} style={{ transform: showBinnedItems ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }} />
                          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ubv-text-muted)' }}>
                            Binned items ({binnedRoundItems.length})
                          </span>
                        </div>
                        <span className="marker" style={{ fontSize: '11px' }}>
                          {showBinnedItems ? 'Hide' : 'Show'}
                        </span>
                      </button>
                      {showBinnedItems && (
                        <div style={{ padding: '12px 16px' }}>
                          {binnedRoundItems.map(item => (
                            <div key={item.id} className="vault-item" style={{ opacity: 0.65, marginBottom: '6px' }}>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: '13px', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span style={{ textDecoration: 'line-through' }}>{item.name}</span>
                                  <span className="badge" style={{ fontSize: '10px' }}>
                                    {CHECKLIST_CLASSIFICATION_LABELS[item.classification] || item.classification}
                                  </span>
                                </div>
                                <div className="marker" style={{ fontSize: '11px', marginTop: '4px' }}>
                                  Binned {relativeTime(item.deleted_at)}
                                  {item.state !== 'pending' && ` · was ${CHECKLIST_STATE_LABELS[item.state] || item.state}`}
                                </div>
                              </div>
                              {canWrite && (
                                <button
                                  className="outline-btn"
                                  onClick={() => handleRestoreChecklistItem(item.id)}
                                  style={{ padding: '4px 10px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                                >
                                  <Undo2 size={11} /> Restore
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'subprojects' && (
                <div>
                  <div className="flex-between" style={{ marginBottom: '12px' }}>
                    <div className="marker" style={{ fontSize: '12px' }}>
                      Parallel workstreams for this round (Finance, HR, Technical, etc.)
                    </div>
                    {canWrite && (
                      <button
                        className="outline-btn"
                        onClick={() => { setEditingSubproject(null); setNewSubproject({ title: '', description: '', owner_person_id: '', deadline: '', becomes_workstream_on_award: false }); setModal('add-subproject'); }}
                        style={{ padding: '6px 12px', fontSize: '12px' }}
                      >
                        <Plus size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Add Sub-project
                      </button>
                    )}
                  </div>

                  {roundSubprojects.length === 0 ? (
                    <div className="marker" style={{ padding: '32px', textAlign: 'center', fontSize: '13px' }}>
                      No sub-projects yet. Add one for each parallel workstream.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {roundSubprojects.map(sp => (
                        <div key={sp.id} className="vault-item">
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: '13px', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '8px' }}>
                              {sp.title}
                              {sp.becomes_workstream_on_award && (
                                <span className="badge success" style={{ fontSize: '10px' }}>Workstream</span>
                              )}
                            </div>
                            {sp.description && (
                              <div className="marker" style={{ fontSize: '11px', marginBottom: '4px' }}>{sp.description}</div>
                            )}
                            <div className="marker" style={{ fontSize: '11px', display: 'flex', gap: '12px', marginTop: '4px' }}>
                              {sp.owner_person_id && <span>Owner: {sp.owner_person_id}</span>}
                              {sp.deadline && <span><Calendar size={10} style={{ verticalAlign: 'middle', marginRight: '3px' }} />{sp.deadline}</span>}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {canWrite ? (
                              <select
                                value={sp.status}
                                onChange={e => handleSubprojectStatus(sp.id, e.target.value)}
                                className="form-input"
                                style={{ padding: '4px 8px', fontSize: '11px', minWidth: '110px', height: '28px' }}
                              >
                                {SUBPROJECT_STATUS_VALUES.map(s => (
                                  <option key={s} value={s}>{SUBPROJECT_STATUS_LABELS[s]}</option>
                                ))}
                              </select>
                            ) : (
                              <span className="badge" style={{ fontSize: '10px' }}>{SUBPROJECT_STATUS_LABELS[sp.status]}</span>
                            )}
                            {canWrite && (
                              <>
                                <button
                                  className="icon-btn"
                                  onClick={() => {
                                    setEditingSubproject(sp);
                                    setNewSubproject({
                                      title: sp.title,
                                      description: sp.description,
                                      owner_person_id: sp.owner_person_id || '',
                                      deadline: sp.deadline || '',
                                      becomes_workstream_on_award: sp.becomes_workstream_on_award,
                                    });
                                    setModal('edit-subproject');
                                  }}
                                  title="Edit"
                                >
                                  <Edit size={14} />
                                </button>
                                <button
                                  className="icon-btn"
                                  onClick={() => handleDeleteSubproject(sp.id)}
                                  style={{ color: 'var(--ubv-danger)' }}
                                  title="Bin"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'files' && (
                <div>
                  <div className="flex-between" style={{ marginBottom: '12px' }}>
                    <div className="marker" style={{ fontSize: '12px' }}>
                      Tender documents the client requires. These are snapshotted to the cloud when you submit.
                    </div>
                    {canWrite && (
                      <button
                        className="outline-btn"
                        onClick={() => handleFileUpload(selectedRound.id)}
                        style={{ padding: '6px 12px', fontSize: '12px' }}
                      >
                        <Upload size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Upload to Round
                      </button>
                    )}
                  </div>

                  {roundFiles.length === 0 ? (
                    <div className="marker" style={{ padding: '32px', textAlign: 'center', fontSize: '13px' }}>
                      No submission files yet. Attach files from checklist items, or upload directly here.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {roundFiles.map(file => (
                        <div key={file.id} className="vault-item">
                          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <FileText size={16} color="var(--ubv-text-muted)" />
                            <div style={{ flex: 1 }}>
                              <div style={{ fontSize: '13px', fontWeight: 500 }}>
                                {file.file_name}
                                {file.description && (
                                  <span className="marker" style={{ fontSize: '11px', fontWeight: 400, marginLeft: '8px' }}>
                                    · {file.description}
                                  </span>
                                )}
                              </div>
                              <div className="marker" style={{ fontSize: '11px' }}>
                                Uploaded {file.uploaded_at.slice(0, 16).replace('T', ' ')}
                                {file.checklist_item_id && ' · From checklist'}
                                {file.sub_project_id && ' · Sub-project file'}
                                {file.snapshot_key && (
                                  <span className="badge success" style={{ fontSize: '10px', marginLeft: '8px' }}>Snapshotted</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              className="outline-btn"
                              onClick={() => handleOpenFile(file)}
                              style={{ padding: '6px 12px', fontSize: '12px' }}
                            >
                              <Download size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Open
                            </button>
                            {canWrite && (
                              <button
                                className="icon-btn"
                                onClick={() => handleBinFile(file.id)}
                                title="Bin file (removable, restorable)"
                                style={{ color: 'var(--ubv-danger)' }}
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {binnedRoundFiles.length > 0 && (
                    <div className="glass-panel" style={{ marginTop: '16px', padding: '0' }}>
                      <button
                        onClick={() => setShowBinnedFiles(!showBinnedFiles)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '12px 16px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          background: 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                          borderBottom: showBinnedFiles ? '1px solid var(--ubv-border)' : 'none',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <ChevronRight size={16} style={{ transform: showBinnedFiles ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }} />
                          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ubv-text-muted)' }}>
                            Binned files ({binnedRoundFiles.length})
                          </span>
                        </div>
                        <span className="marker" style={{ fontSize: '11px' }}>
                          {showBinnedFiles ? 'Hide' : 'Show'}
                        </span>
                      </button>
                      {showBinnedFiles && (
                        <div style={{ padding: '12px 16px' }}>
                          {binnedRoundFiles.map(file => (
                            <div key={file.id} className="vault-item" style={{ opacity: 0.65, marginBottom: '6px' }}>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: '13px', fontWeight: 500, textDecoration: 'line-through' }}>
                                  {file.file_name}
                                  {file.description && (
                                    <span className="marker" style={{ fontSize: '11px', fontWeight: 400, marginLeft: '8px', textDecoration: 'none' }}>
                                      · {file.description}
                                    </span>
                                  )}
                                </div>
                                <div className="marker" style={{ fontSize: '11px', marginTop: '4px' }}>
                                  Binned {relativeTime(file.deleted_at)}
                                  {file.checklist_item_id && ' · was linked to a checklist item'}
                                </div>
                              </div>
                              {canWrite && (
                                <button
                                  className="outline-btn"
                                  onClick={() => handleRestoreFile(file.id)}
                                  style={{ padding: '4px 10px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                                >
                                  <Undo2 size={11} /> Restore
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {modal === 'create-engagement' && (
        <ModalShell title="New Engagement" onClose={() => setModal(null)}>
          <div className="form-group">
            <label>Title *</label>
            <input
              type="text"
              className="form-input"
              value={newEngagement.title}
              onChange={e => setNewEngagement({ ...newEngagement, title: e.target.value })}
              placeholder="e.g. North Shaft Expansion Tender"
              autoFocus
            />
          </div>
          <div className="form-group">
            <label>Client</label>
            <input
              type="text"
              className="form-input"
              value={newEngagement.client_name}
              onChange={e => setNewEngagement({ ...newEngagement, client_name: e.target.value })}
              placeholder="e.g. VSC Mining"
              list="existing-clients"
            />
            <datalist id="existing-clients">
              {clients.filter(c => !c.deleted_at).map(c => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
            <div className="marker" style={{ fontSize: '11px', marginTop: '4px' }}>
              Type a new name to create the client, or pick from existing.
            </div>
          </div>
          <div className="form-group">
            <label>Description</label>
            <textarea
              className="form-input"
              rows={3}
              value={newEngagement.description}
              onChange={e => setNewEngagement({ ...newEngagement, description: e.target.value })}
              placeholder="Optional"
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
            <button className="outline-btn" onClick={() => setModal(null)}>Cancel</button>
            <button className="action-btn" onClick={handleCreateEngagement}>Create Engagement</button>
          </div>
        </ModalShell>
      )}

      {modal === 'create-round' && (
        <ModalShell title={`New Round on ${selectedEngagement?.title || ''}`} onClose={() => { setModal(null); setCopySubprojects(false); }}>
          <div className="form-group">
            <label>Round Type *</label>
            <select
              className="form-input"
              value={newRound.type}
              onChange={e => setNewRound({ ...newRound, type: e.target.value })}
            >
              {ROUND_TYPES.map(t => (
                <option key={t} value={t}>{ROUND_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Title</label>
            <input
              type="text"
              className="form-input"
              value={newRound.title}
              onChange={e => setNewRound({ ...newRound, title: e.target.value })}
              placeholder="Auto-generated if empty"
            />
          </div>
          <div className="form-group">
            <label>Tracker Number</label>
            <input
              type="text"
              className="form-input"
              value={newRound.tracker_no}
              onChange={e => setNewRound({ ...newRound, tracker_no: e.target.value })}
              placeholder="Auto-generated on open"
            />
          </div>
          <div className="form-group">
            <label>Closing Date</label>
            <input
              type="date"
              className="form-input"
              value={newRound.closing_date}
              onChange={e => setNewRound({ ...newRound, closing_date: e.target.value })}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="form-group">
              <label>Client Reference</label>
              <input
                type="text"
                className="form-input"
                value={newRound.client_reference}
                onChange={e => setNewRound({ ...newRound, client_reference: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label>Validity Period (days)</label>
              <input
                type="number"
                className="form-input"
                value={newRound.validity_period_days}
                onChange={e => setNewRound({ ...newRound, validity_period_days: e.target.value })}
                placeholder="e.g. 180"
              />
            </div>
          </div>
          {previousRoundForCopy && previousRoundSubprojectCount > 0 && (
            <div className="form-group">
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={copySubprojects}
                  onChange={e => setCopySubprojects(e.target.checked)}
                />
                Copy {previousRoundSubprojectCount} sub-project(s) from Round {previousRoundForCopy.round_number}
              </label>
            </div>
          )}
          <div className="marker" style={{ fontSize: '11px', marginBottom: '16px' }}>
            Checklist items will be applied from the active template, filtered by round type.
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button className="outline-btn" onClick={() => { setModal(null); setCopySubprojects(false); }}>Cancel</button>
            <button className="action-btn" onClick={handleCreateRound}>Create Round</button>
          </div>
        </ModalShell>
      )}

      {modal === 'record-outcome' && selectedRound && (
        <ModalShell title={`Record Outcome for Round ${selectedRound.round_number}`} onClose={() => setModal(null)}>
          <div className="form-group">
            <label>Outcome *</label>
            <select
              className="form-input"
              value={outcomeForm.outcome}
              onChange={e => setOutcomeForm({ ...outcomeForm, outcome: e.target.value })}
            >
              {ROUND_OUTCOME_VALUES.map(o => (
                <option key={o} value={o}>{ROUND_OUTCOME_LABELS[o]}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea
              className="form-input"
              rows={3}
              value={outcomeForm.notes}
              onChange={e => setOutcomeForm({ ...outcomeForm, notes: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button className="outline-btn" onClick={() => setModal(null)}>Cancel</button>
            <button className="action-btn" onClick={handleRecordOutcome}>Record Outcome</button>
          </div>
        </ModalShell>
      )}

      {(modal === 'add-subproject' || modal === 'edit-subproject') && (
        <ModalShell title={modal === 'add-subproject' ? 'Add Sub-project' : 'Edit Sub-project'} onClose={() => { setModal(null); setEditingSubproject(null); }}>
          <div className="form-group">
            <label>Title *</label>
            <input
              type="text"
              className="form-input"
              value={newSubproject.title}
              onChange={e => setNewSubproject({ ...newSubproject, title: e.target.value })}
              placeholder="e.g. Finance Pricing"
              autoFocus
            />
          </div>
          <div className="form-group">
            <label>Description</label>
            <textarea
              className="form-input"
              rows={2}
              value={newSubproject.description}
              onChange={e => setNewSubproject({ ...newSubproject, description: e.target.value })}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="form-group">
              <label>Owner</label>
              <input
                type="text"
                className="form-input"
                value={newSubproject.owner_person_id}
                onChange={e => setNewSubproject({ ...newSubproject, owner_person_id: e.target.value })}
                placeholder="User ID or name"
              />
            </div>
            <div className="form-group">
              <label>Deadline</label>
              <input
                type="date"
                className="form-input"
                value={newSubproject.deadline}
                onChange={e => setNewSubproject({ ...newSubproject, deadline: e.target.value })}
              />
            </div>
          </div>
          <div className="form-group">
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={newSubproject.becomes_workstream_on_award}
                onChange={e => setNewSubproject({ ...newSubproject, becomes_workstream_on_award: e.target.checked })}
              />
              Becomes workstream on award
            </label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
            <button className="outline-btn" onClick={() => { setModal(null); setEditingSubproject(null); }}>Cancel</button>
            <button className="action-btn" onClick={modal === 'add-subproject' ? handleAddSubproject : handleEditSubproject}>
              {modal === 'add-subproject' ? 'Add' : 'Save'}
            </button>
          </div>
        </ModalShell>
      )}

      {modal === 'add-checklist-item' && (
        <ModalShell title="Add Checklist Item" onClose={() => setModal(null)}>
          <div className="form-group">
            <label>Name *</label>
            <input
              type="text"
              className="form-input"
              value={newChecklistItem.name}
              onChange={e => setNewChecklistItem({ ...newChecklistItem, name: e.target.value })}
              autoFocus
            />
          </div>
          <div className="form-group">
            <label>Description</label>
            <textarea
              className="form-input"
              rows={2}
              value={newChecklistItem.description}
              onChange={e => setNewChecklistItem({ ...newChecklistItem, description: e.target.value })}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="form-group">
              <label>Classification</label>
              <select
                className="form-input"
                value={newChecklistItem.classification}
                onChange={e => setNewChecklistItem({ ...newChecklistItem, classification: e.target.value })}
              >
                {CHECKLIST_CLASSIFICATION_VALUES.map(c => (
                  <option key={c} value={c}>{CHECKLIST_CLASSIFICATION_LABELS[c]}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Category</label>
              <input
                type="text"
                className="form-input"
                value={newChecklistItem.category}
                onChange={e => setNewChecklistItem({ ...newChecklistItem, category: e.target.value })}
              />
            </div>
          </div>
          <div className="form-group">
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={newChecklistItem.is_optional}
                onChange={e => setNewChecklistItem({ ...newChecklistItem, is_optional: e.target.checked })}
              />
              Optional (not required, does not block submit)
            </label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
            <button className="outline-btn" onClick={() => setModal(null)}>Cancel</button>
            <button className="action-btn" onClick={handleAddChecklistItem}>Add Item</button>
          </div>
        </ModalShell>
      )}

      {modal === 'attach-compliance' && selectedRound && attachingToItemId && (
        <ModalShell title="Attach from Company Compliance" onClose={() => { setModal(null); setAttachingToItemId(null); }}>
          <div className="marker" style={{ fontSize: '12px', marginBottom: '12px' }}>
            Pick a compliance document from your Company Profile. The file will be copied into this round and linked to the checklist item.
          </div>
          {complianceFamilies.length === 0 ? (
            <div className="glass-panel" style={{ padding: '24px', textAlign: 'center' }}>
              <div className="marker">No compliance documents in your Company Profile.</div>
              <div className="marker" style={{ fontSize: '11px', marginTop: '8px' }}>
                Open Company Profile → Compliance to add documents, then refresh the cache.
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '400px', overflowY: 'auto' }}>
              {complianceFamilies.map(family => {
                const current = getCurrentVersion(family) as ComplianceVersion | null;
                return (
                  <button
                    key={family.id}
                    onClick={() => handleAttachCompliance(family)}
                    className="vault-item"
                    style={{ cursor: 'pointer', textAlign: 'left', width: '100%', border: '1px solid var(--ubv-border)' }}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '13px', fontWeight: 500 }}>{family.name}</div>
                      <div className="marker" style={{ fontSize: '11px', marginTop: '4px' }}>
                        {current
                          ? `Issued ${current.issued_date} · Expires ${current.expiry_date}`
                          : 'No version on file'}
                      </div>
                    </div>
                    <Paperclip size={14} color="var(--ubv-text-muted)" />
                  </button>
                );
              })}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
            <button className="outline-btn" onClick={() => { setModal(null); setAttachingToItemId(null); }}>Cancel</button>
          </div>
        </ModalShell>
      )}

      {modal === 'submit-summary' && selectedRound && submitSummary && (
        <ModalShell title={`Submit Round ${selectedRound.round_number}`} onClose={() => setModal(null)} wide>
          <div style={{ fontSize: '13px', marginBottom: '16px' }}>
            <div style={{ marginBottom: '8px' }}>
              <strong>{submitSummary.requiredTotal} required item(s):</strong>{' '}
              <span style={{ color: 'var(--ubv-success)' }}>{submitSummary.doneItems.length} done</span>, {' '}
              <span style={{ color: '#4B9CD3' }}>{submitSummary.attachedItems.length} attached</span>, {' '}
              <span style={{ color: 'var(--ubv-warning)' }}>{submitSummary.pendingItems.length} pending</span>
            </div>
            {submitSummary.notReqItems.length > 0 && (
              <div style={{ marginBottom: '4px' }}>
                <strong>{submitSummary.notReqItems.length} not required</strong>
              </div>
            )}
            {submitSummary.optionalTotal > 0 && (
              <div style={{ marginBottom: '4px' }}>
                <strong>{submitSummary.optionalTotal} optional:</strong> {submitSummary.optionalAttached.length} attached
              </div>
            )}
          </div>

          {submitSummary.hardBlockers.length > 0 && (
            <div style={{ marginBottom: '16px', padding: '12px', background: 'rgba(235,111,101,0.1)', border: '1px solid var(--ubv-danger)', borderRadius: '6px' }}>
              <div style={{ color: 'var(--ubv-danger)', fontWeight: 600, fontSize: '12px', marginBottom: '8px' }}>
                <ShieldCheck size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                Cannot submit - {submitSummary.hardBlockers.length} blocked item(s):
              </div>
              <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '12px' }}>
                {submitSummary.hardBlockers.map(i => (
                  <li key={i.id}>
                    {i.name}
                    {i.classification === 'verification_check' && ' (verification check)'}
                    {i.state === 'blocked' && ' (blocked)'}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {submitSummary.hardBlockers.length === 0 && submitSummary.pendingItems.length > 0 && (
            <div style={{ marginBottom: '16px', padding: '12px', background: 'rgba(245,171,130,0.1)', border: '1px solid var(--ubv-warning)', borderRadius: '6px' }}>
              <div style={{ color: 'var(--ubv-warning)', fontWeight: 600, fontSize: '12px', marginBottom: '8px' }}>
                {submitSummary.pendingItems.length} pending item(s) - you can still submit:
              </div>
              <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '12px' }}>
                {submitSummary.pendingItems.map(i => (
                  <li key={i.id}>{i.name}</li>
                ))}
              </ul>
            </div>
          )}

          {submitSummary.hardBlockers.length === 0 && submitSummary.pendingItems.length === 0 && (
            <div style={{ marginBottom: '16px', padding: '12px', background: 'rgba(43,182,115,0.1)', border: '1px solid var(--ubv-success)', borderRadius: '6px' }}>
              <div style={{ color: 'var(--ubv-success)', fontWeight: 600, fontSize: '12px' }}>
                <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                All required items are ready. Files will be snapshotted to the cloud on submit.
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button className="outline-btn" onClick={() => setModal(null)}>Cancel</button>
            <button
              className="action-btn"
              onClick={handleConfirmSubmit}
              disabled={submitSummary.hardBlockers.length > 0}
              style={submitSummary.hardBlockers.length > 0 ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
            >
              {submitSummary.pendingItems.length > 0 ? 'Submit anyway' : 'Submit'}
            </button>
          </div>
        </ModalShell>
      )}
    </div>
  );
}