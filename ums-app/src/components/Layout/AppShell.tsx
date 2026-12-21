// Path: ums-app/src/components/Layout/AppShell.tsx
// Purpose: Main layout with theme-aware company logo, compliance alerts, company switcher, sync mode banners, and tray-aware UI.
// Version: 0.4.0

import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, HardDrive, FileText, Receipt, Briefcase, CheckSquare, HelpCircle, Sun, Moon, Building2, LogOut, Activity, RefreshCw, ChevronDown, Settings, Plus, Check, AlertTriangle, XCircle, Calendar as CalendarIcon } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { listen } from '@tauri-apps/api/event';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import SyncSetupModal from './SyncSetupModal';
import FileLuSetupModal from './FileLuSetupModal';
import HelpModal from './HelpModal';
import CompanyProfile from '../Company/CompanyProfile';
import AddCompanyModal from '../Company/AddCompanyModal';
import './AppShell.css';

const NAV_ITEMS = [
    { path: '/', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
    { path: '/storage', label: 'Storage Drive', icon: <HardDrive size={18} /> },
    { path: '/clients', label: 'Clients & CRM', icon: <Building2 size={18} /> },
    { path: '/calendar', label: 'Calendar', icon: <CalendarIcon size={18} /> },
    { path: '/tenders', label: 'Tenders', icon: <FileText size={18} /> },
    { path: '/invoices', label: 'Invoices', icon: <Receipt size={18} /> },
    { path: '/projects', label: 'Projects', icon: <Briefcase size={18} /> },
    { path: '/tasks', label: 'Tasks', icon: <CheckSquare size={18} /> },
];

interface ComplianceAlert { name: string; status: string; days_until_expiry: number; }

export default function AppShell() {
    const { user, logout, syncMode } = useAuth();
    const { toast } = useToast();
    const navigate = useNavigate();
    const location = useLocation();
    const [isDarkMode, setIsDarkMode] = useState(() => {
        const savedTheme = localStorage.getItem('ums-theme');
        return savedTheme ? savedTheme === 'dark' : true;
    });

    const [isHelpOpen, setIsHelpOpen] = useState(false);
    const [isCompanyOpen, setIsCompanyOpen] = useState(false);
    const [isAddCompanyOpen, setIsAddCompanyOpen] = useState(false);
    const [isCredModalOpen, setIsCredModalOpen] = useState(false);
    const [isCompanyDropdownOpen, setIsCompanyDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const [appVersion, setAppVersion] = useState('');
    const [credChecked, setCredChecked] = useState(false);
    const [credsSet, setCredsSet] = useState(false);
    const [syncChecked, setSyncChecked] = useState(false);
    const [syncReady, setSyncReady] = useState(false);
    const [syncConfig, setSyncConfig] = useState<any>(null);

    const [storageUsed, setStorageUsed] = useState<number>(0);
    const [storageQuota, setStorageQuota] = useState<number>(10 * 1024 * 1024 * 1024);

    const [isConnected, setIsConnected] = useState(true);
    const [apiError, setApiError] = useState<string | null>(null);
    const [pendingCount, setPendingCount] = useState(0);
    const [isFlushing, setIsFlushing] = useState(false);
    const [complianceAlerts, setComplianceAlerts] = useState<ComplianceAlert[]>([]);

    const [companyLogos, setCompanyLogos] = useState<{ light: string; dark: string }>({ light: '', dark: '' });
    const [resolvedLogo, setResolvedLogo] = useState<string>('');
    const logoCacheRef = useRef<Record<string, string>>({});

    const [authServerOffline, setAuthServerOffline] = useState(false);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsCompanyDropdownOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    useEffect(() => {
        localStorage.setItem('ums-last-route', location.pathname);
    }, [location.pathname]);

    useEffect(() => {
        const savedRoute = localStorage.getItem('ums-last-route');
        if (savedRoute && savedRoute !== '/' && location.pathname === '/') {
            navigate(savedRoute, { replace: true });
        }
    }, []);

    useEffect(() => {
        getVersion().then(setAppVersion);
    }, []);

    useEffect(() => {
        if (isDarkMode) {
            document.body.classList.remove('light-mode');
            localStorage.setItem('ums-theme', 'dark');
        } else {
            document.body.classList.add('light-mode');
            localStorage.setItem('ums-theme', 'light');
        }
    }, [isDarkMode]);

    useEffect(() => {
        const unlisten = listen<any>('sync-status', (event) => {
            const { status } = event.payload;
            if (status === 'pending') setPendingCount(prev => prev + 1);
            else if (status === 'flushing') setIsFlushing(true);
            else if (status === 'success') { setPendingCount(0); setIsFlushing(false); }
        });
        return () => { unlisten.then(f => f()); };
    }, []);

    useEffect(() => {
        if (!user) return;
        setCredChecked(false);
        invoke<{ all_set: boolean }>('get_filelu_credentials_status')
            .then(status => { setCredsSet(status.all_set); setCredChecked(true); })
            .catch(() => { setCredsSet(false); setCredChecked(true); });
    }, [user]);

    // --- Daily compliance cache check (Stage 11 pre-stage) ---
    useEffect(() => {
        if (!user?.org) return;
        const orgId = user.org.replace(/ /g, '_');
        const checkCache = async () => {
            try {
                const status = await invoke<{ needs_refresh: boolean }>('get_compliance_cache_status', { orgId });
                if (status.needs_refresh) {
                    await invoke('refresh_compliance_cache', { orgId, force: false });
                }
            } catch (err) {
                console.warn('Compliance cache check failed:', err);
            }
        };
        checkCache();
        const interval = setInterval(checkCache, 60 * 60 * 1000);
        return () => clearInterval(interval);
    }, [user?.org]);

    // --- Auth Server Availability Poller ---
    useEffect(() => {
        if (!user) return;
        const checkAuthServer = async () => {
            try {
                await invoke('fetch_autentico_users');
                setAuthServerOffline(false);
            } catch (err) {
                console.warn("Auth server offline:", err);
                setAuthServerOffline(true);
            }
        };
        checkAuthServer();
        const interval = setInterval(checkAuthServer, 60000);
        return () => clearInterval(interval);
    }, [user]);

    useEffect(() => {
        if (!user || !credsSet) return;
        setSyncChecked(false);
        invoke<any[]>('get_all_sync_configs')
            .then(configs => {
                const cfg = configs.find(c => c.sync_target_prefix === `${user.path}/`);
                if (cfg) {
                    setSyncConfig(cfg);
                    invoke<boolean>('start_sync_for_user', { userPath: user.path })
                        .then(started => { setSyncReady(started); setSyncChecked(true); })
                        .catch(() => { setSyncReady(false); setSyncChecked(true); });
                } else {
                    setSyncConfig(null);
                    setSyncReady(false);
                    setSyncChecked(true);
                }
            })
            .catch(() => { setSyncReady(false); setSyncChecked(true); });
    }, [user, credsSet]);

    useEffect(() => {
        if (!credsSet) return;
        const checkConnection = async () => {
            try {
                const quota = await invoke<number>('get_storage_quota').catch(() => 10 * 1024 * 1024 * 1024);
                setStorageQuota(quota);

                const bytes = await invoke<number>('get_storage_usage');
                setStorageUsed(bytes);
                setIsConnected(true);
                setApiError(null);
            } catch (err: any) {
                let msg = "Connection failed.";
                const errStr = String(err);
                if (errStr.includes("AccessDenied")) msg = "Access denied. Check credentials.";
                else if (errStr.includes("limit exceeded")) msg = "S3 API limit exceeded.";
                else if (errStr.includes("dispatch failure") || errStr.includes("network") || errStr.includes("connect")) msg = "Network error.";
                else if (errStr.includes("storage is full") || errStr.includes("StorageLimitExceeded")) msg = "Storage is full. Upgrade plan.";

                setIsConnected(false);
                setApiError(msg);
            }
        };

        checkConnection();
        const interval = setInterval(checkConnection, 3600000);
        return () => clearInterval(interval);
    }, [credsSet]);

    useEffect(() => {
        if (!user) return;
        const sessionKey = `ums-compliance-checked-${user.org}-${new Date().toDateString()}`;
        if (sessionStorage.getItem(sessionKey)) return;
        sessionStorage.setItem(sessionKey, '1');
        const orgId = user.org.replace(/ /g, '_');
        invoke<ComplianceAlert[]>('check_compliance_alerts', { orgId })
            .then(alerts => {
                if (alerts && alerts.length > 0) {
                    setComplianceAlerts(alerts);
                    const expired = alerts.filter(a => a.status === 'expired').length;
                    const expiring = alerts.filter(a => a.status === 'expiring').length;
                    const parts: string[] = [];
                    if (expired) parts.push(`${expired} expired`);
                    if (expiring) parts.push(`${expiring} expiring soon`);
                    toast(`Compliance alert: ${parts.join(', ')}. Open Company Profile to review.`, 'error');
                }
            })
            .catch(() => { });
    }, [user, toast]);

    useEffect(() => {
        if (!user?.org) return;
        const orgId = user.org.replace(/ /g, '_');
        invoke<string>('get_company_profile', { orgId })
            .then(raw => {
                if (!raw || raw === '{}') {
                    setCompanyLogos({ light: '', dark: '' });
                    return;
                }
                try {
                    const parsed = JSON.parse(raw);
                    const branding = parsed.branding || {};
                    setCompanyLogos({
                        light: branding.logo_light_url || '',
                        dark: branding.logo_dark_url || '',
                    });
                } catch (e) {
                    console.error('Failed to parse company profile branding:', e);
                    setCompanyLogos({ light: '', dark: '' });
                }
            })
            .catch(() => setCompanyLogos({ light: '', dark: '' }));
    }, [user?.org]);

    useEffect(() => {
        let cancelled = false;
        const sourceKey = isDarkMode ? companyLogos.dark : companyLogos.light;

        if (!sourceKey) {
            setResolvedLogo('');
            return;
        }

        if (sourceKey.startsWith('/') || sourceKey.startsWith('http://') || sourceKey.startsWith('https://')) {
            setResolvedLogo(sourceKey);
            return;
        }

        const cached = logoCacheRef.current[sourceKey];
        if (cached) {
            setResolvedLogo(cached);
            return;
        }

        invoke<string>('get_share_url', { key: sourceKey })
            .then(url => {
                if (cancelled) return;
                logoCacheRef.current[sourceKey] = url;
                setResolvedLogo(url);
            })
            .catch(() => {
                if (cancelled) return;
                setResolvedLogo('');
            });

        return () => { cancelled = true; };
    }, [isDarkMode, companyLogos.light, companyLogos.dark]);

    const reportCloudStatus = (success: boolean, errorMsg?: string) => {
        if (success) { setIsConnected(true); setApiError(null); }
        else { setIsConnected(false); if (errorMsg) setApiError(errorMsg); }
    };

    const handleManualSync = async () => {
        setIsFlushing(true);
        try { await invoke('flush_pending_uploads'); }
        catch (err) { console.error(err); setIsFlushing(false); }
    };

    const getSearchPlaceholder = () => {
        const current = NAV_ITEMS.find(item => item.path === location.pathname);
        return current ? `Search in ${current.label}...` : 'Search all pipelines...';
    };

    const formatSize = (bytes: number) => {
        if (bytes === 0) return '0 B';
        const k = 1024; const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    if (!user) return null;
    if (!credChecked) {
        return <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--ubv-bg-primary)' }}>Loading UMS...</div>;
    }

    const capabilities = user.capabilities ?? [];
    const orgs = user.orgs ?? [user.org];
    const userName = user.name ?? 'Unknown';
    const userRole = user.role ?? '';
    const userInitial = userName.charAt(0);

    const quotaPercentage = Math.min((storageUsed / (storageQuota || 1)) * 100, 100);
    const lastUpdated = new Date().toLocaleDateString();
    const finalConnectedState = credsSet && isConnected;
    const isFullySyncing = syncReady && finalConnectedState && !isFlushing && syncMode === 'active';
    const canEditCompany = capabilities.includes('admin:profile') || capabilities.includes('admin:finance');
    const canViewCompany = canEditCompany || capabilities.includes('read:profile');
    const alertCount = complianceAlerts.length;

    return (
        <div className="app-container">
            <div className="bg-orb bg-orb-1"></div>
            <div className="bg-orb bg-orb-2"></div>
            <div className="bg-orb bg-orb-3"></div>

            {isHelpOpen && <HelpModal onClose={() => setIsHelpOpen(false)} />}
            {isCompanyOpen && <CompanyProfile onClose={() => setIsCompanyOpen(false)} />}
            {isAddCompanyOpen && <AddCompanyModal onClose={() => setIsAddCompanyOpen(false)} />}

            {(!credsSet) && <FileLuSetupModal onComplete={() => { setCredsSet(true); setIsConnected(true); setApiError(null); }} onLogout={logout} />}
            {credsSet && isCredModalOpen && (
                <FileLuSetupModal
                    onComplete={() => { setIsConnected(true); setApiError(null); setIsCredModalOpen(false); }}
                    onClose={() => setIsCredModalOpen(false)}
                    apiError={apiError}
                />
            )}
            {credsSet && syncChecked && !syncReady && !isCredModalOpen && (
                <SyncSetupModal userPath={user.path} onComplete={(path, prefix) => { setSyncConfig({ local_path: path, sync_target_prefix: prefix }); setSyncReady(true); }} />
            )}

            <aside className="sidebar glass-panel">
                <div className="brand">
                    <img
                        src={isDarkMode ? '/logo-horizontal-white.svg' : '/logo-horizontal-color.svg'}
                        alt="Ubuveil"
                        style={{ height: '32px', marginRight: '12px' }}
                        onError={(e) => {
                            e.currentTarget.style.display = 'none';
                            const parent = e.currentTarget.parentElement;
                            if (parent) {
                                const span = document.createElement('span');
                                span.innerText = 'UBUVEIL';
                                span.className = 'brand-title';
                                parent.appendChild(span);
                            }
                        }}
                    />
                </div>

                <button className="new-btn">+ New Upload</button>

                <nav className="nav-menu">
                    {NAV_ITEMS.map(item => (
                        <NavLink key={item.path} to={item.path} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                            {item.icon}{item.label}
                        </NavLink>
                    ))}
                </nav>

                <div className="sidebar-bottom">
                    <button
                        className="text-btn"
                        onClick={() => setIsCredModalOpen(true)}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', paddingLeft: '12px', width: '100%', justifyContent: 'flex-start', background: 'transparent', border: 'none', cursor: 'pointer' }}
                        title="Click to reconnect or change keys"
                    >
                        <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: finalConnectedState ? 'var(--ubv-success)' : 'var(--ubv-danger)' }}></div>
                        <span className="marker" style={{ fontSize: '12px', fontWeight: 600, color: finalConnectedState ? 'var(--ubv-text-main)' : 'var(--ubv-danger)' }}>
                            Storage {finalConnectedState ? 'Connected' : 'Disconnected'}
                        </span>
                        <span className="marker" style={{ fontSize: '11px', color: 'var(--ubv-warning)', marginLeft: 'auto', paddingRight: '12px' }}>
                            {isFlushing ? 'Syncing...' : pendingCount > 0 ? `${pendingCount} pending` : 'Synced'}
                        </span>
                    </button>

                    <div className="storage-quota">
                        <div className="flex-between" style={{ marginBottom: '8px' }}>
                            <span className="marker" style={{ fontSize: '11px' }}>Storage</span>
                            <span className="marker" style={{ fontSize: '11px' }}>{formatSize(storageUsed)} / {formatSize(storageQuota)}</span>
                        </div>
                        <div className="quota-bar"><div className="quota-fill" style={{ width: `${quotaPercentage}%`, background: quotaPercentage > 90 ? 'var(--ubv-danger)' : undefined }}></div></div>
                    </div>

                    <div className="sidebar-footer">
                        <div className="user-profile">
                            <div className="avatar-circle" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--ubv-brand-gradient)' }}>
                                <span style={{ color: 'white', fontWeight: 600 }}>{userInitial}</span>
                            </div>
                            <div className="user-info" style={{ flex: 1 }}>
                                <span className="user-name">{userName}</span>
                                <span className="user-role">{userRole}</span>
                            </div>
                            <button className="icon-btn" onClick={() => { void logout(); }} title="Log out"><LogOut size={16} /></button>
                        </div>
                    </div>
                </div>
            </aside>

            <main className="main-content" style={{ display: 'flex', flexDirection: 'column' }}>

                {syncMode === 'upload_only' && (
                    <div style={{ background: 'rgba(245, 171, 130, 0.15)', border: '1px solid var(--ubv-warning)', color: 'var(--ubv-warning)', padding: '12px 24px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '12px', margin: '0 16px 16px 16px' }}>
                        <AlertTriangle size={20} />
                        <div style={{ flex: 1 }}>
                            <strong>Device Suspended (Upload-Only Mode)</strong>
                            <div style={{ fontSize: '12px', marginTop: '2px' }}>Your account is suspended. Downloads are disabled. Your local work will still be uploaded to the cloud.</div>
                        </div>
                    </div>
                )}
                {syncMode === 'disabled' && (
                    <div style={{ background: 'rgba(235, 111, 101, 0.15)', border: '1px solid var(--ubv-danger)', color: 'var(--ubv-danger)', padding: '12px 24px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '12px', margin: '0 16px 16px 16px' }}>
                        <XCircle size={20} />
                        <div style={{ flex: 1 }}>
                            <strong>Device Revoked</strong>
                            <div style={{ fontSize: '12px', marginTop: '2px' }}>Your session has been revoked. Sync is completely disabled. Contact your administrator.</div>
                        </div>
                    </div>
                )}
                {authServerOffline && (
                    <div style={{ background: 'rgba(235, 111, 101, 0.15)', border: '1px solid var(--ubv-danger)', color: 'var(--ubv-danger)', padding: '12px 24px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '12px', margin: '0 16px 16px 16px' }}>
                        <AlertTriangle size={20} />
                        <div style={{ flex: 1 }}>
                            <strong>Auth Server Offline (Autentico)</strong>
                            <div style={{ fontSize: '12px', marginTop: '2px' }}>
                                The Autentico server is unreachable. You can continue working offline. New tasks, files, and project updates will sync when the server is back online.
                            </div>
                        </div>
                    </div>
                )}

                <header className="topbar glass-panel">
                    <div className="search-bar">
                        <input type="text" placeholder={getSearchPlaceholder()} className="search-input" />
                    </div>
                    <div className="topbar-actions">
                        <div style={{ position: 'relative' }} ref={dropdownRef}>
                            <button
                                className="text-btn"
                                onClick={() => setIsCompanyDropdownOpen(!isCompanyDropdownOpen)}
                                style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 12px', borderRadius: '6px', background: isCompanyDropdownOpen ? 'rgba(255,255,255,0.1)' : 'transparent', border: '1px solid var(--ubv-border)', position: 'relative' }}
                                title={user.org}
                            >
                                {resolvedLogo && (
                                    <img
                                        src={resolvedLogo}
                                        alt={user.org}
                                        style={{ height: '20px', maxWidth: '100px', objectFit: 'contain', display: 'block' }}
                                        onError={() => setResolvedLogo('')}
                                    />
                                )}
                                <span style={{ fontWeight: 700, color: 'var(--ubv-text-main)', fontSize: '12px' }}>{user.org}</span>
                                {alertCount > 0 && (
                                    <span style={{ position: 'absolute', top: '-4px', right: '-4px', width: '16px', height: '16px', borderRadius: '50%', background: 'var(--ubv-danger)', color: 'white', fontSize: '10px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        {alertCount}
                                    </span>
                                )}
                                <ChevronDown size={14} color="var(--ubv-text-muted)" />
                            </button>

                            {isCompanyDropdownOpen && (
                                <div className="glass-panel" style={{ position: 'absolute', top: '100%', right: 0, marginTop: '8px', width: '260px', zIndex: 1000, padding: '8px', display: 'flex', flexDirection: 'column', gap: '4px', background: 'var(--ubv-bg-elevated)' }}>
                                    {alertCount > 0 && (
                                        <div style={{ padding: '8px 12px', marginBottom: '4px', background: 'rgba(235,111,101,0.12)', border: '1px solid var(--ubv-danger)', borderRadius: '6px', display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                                            <AlertTriangle size={14} color="var(--ubv-danger)" style={{ marginTop: '2px', flexShrink: 0 }} />
                                            <div style={{ fontSize: '11px', color: 'var(--ubv-danger)' }}>
                                                {alertCount} compliance {alertCount === 1 ? 'document needs' : 'documents need'} attention.
                                            </div>
                                        </div>
                                    )}

                                    <div style={{ padding: '8px 12px', fontSize: '12px', fontWeight: 600, color: 'var(--ubv-text-muted)', borderBottom: '1px solid var(--ubv-border)', marginBottom: '4px' }}>
                                        YOUR WORKSPACES
                                    </div>
                                    {orgs.map((org: string) => (
                                        <button
                                            key={org}
                                            className="text-btn"
                                            onClick={() => {
                                                if (org !== user.org) console.info('Multi-company switching requires Autentico.');
                                                setIsCompanyDropdownOpen(false);
                                            }}
                                            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: '4px', background: org === user.org ? 'rgba(128,128,128,0.1)' : 'transparent', width: '100%' }}
                                        >
                                            <span style={{ fontSize: '13px', fontWeight: org === user.org ? 600 : 400 }}>{org}</span>
                                            {org === user.org && <Check size={14} color="var(--ubv-success)" />}
                                        </button>
                                    ))}
                                    <div style={{ height: '1px', background: 'var(--ubv-border)', margin: '4px 0' }} />
                                    <button className="text-btn" onClick={() => { setIsAddCompanyOpen(true); setIsCompanyDropdownOpen(false); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '4px', width: '100%' }}>
                                        <Plus size={14} /> Add Workspace
                                    </button>
                                    {canViewCompany && (
                                        <button className="text-btn" onClick={() => { setIsCompanyOpen(true); setIsCompanyDropdownOpen(false); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '4px', width: '100%' }}>
                                            <Settings size={14} /> Company Settings
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        <button className="icon-btn" onClick={() => setIsHelpOpen(true)} title="Help & Support"><HelpCircle size={20} /></button>
                        <button className="icon-btn" onClick={() => setIsDarkMode(!isDarkMode)}>
                            {isDarkMode ? <Sun size={20} /> : <Moon size={20} />}
                        </button>
                    </div>
                </header>

                <div className="page-content" style={{ flex: 1, overflowY: 'auto' }}>
                    <Outlet context={{ syncConfig, user, reportCloudStatus }} />
                </div>

                <footer style={{ padding: '12px 32px', borderTop: '1px solid var(--ubv-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: 'var(--ubv-text-muted)', background: 'rgba(0,0,0,0.2)' }}>
                    <div>Ubuveil MS (c) ARR</div>
                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
                        <button className="text-btn" onClick={handleManualSync} disabled={isFlushing || pendingCount === 0} style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px', color: pendingCount > 0 ? 'var(--ubv-warning)' : 'var(--ubv-text-muted)' }}>
                            <RefreshCw size={10} className={isFlushing ? 'spin' : ''} /> Sync Now
                        </button>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Activity size={12} color={syncMode !== 'active' ? 'var(--ubv-danger)' : isFullySyncing ? 'var(--ubv-success)' : 'var(--ubv-warning)'} />
                            {syncMode === 'upload_only' ? 'Upload Only' : syncMode === 'disabled' ? 'Sync Suspended' : isFullySyncing ? 'Sync Active' : 'Sync Paused'}
                        </div>
                        <span>v{appVersion} | Last Updated: {lastUpdated}</span>
                    </div>
                </footer>
            </main>
        </div>
    );
}