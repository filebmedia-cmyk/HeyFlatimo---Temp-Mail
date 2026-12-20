'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Shield,
  Key,
  Lock,
  User,
  Copy,
  Check,
  Code2,
  Terminal,
  Send,
  Zap,
  ExternalLink,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Sparkles,
  Server,
  Database,
  CheckCircle2,
  Eye,
  EyeOff,
  LogOut,
  Play,
  Cpu,
  RefreshCw,
  Globe,
  Plus,
  Trash2,
  RotateCcw,
  AlertTriangle,
  AlertCircle,
  Info,
  X,
  Megaphone,
  Save,
  Sliders,
  Crown,
  Clock,
  Timer,
  Power,
  Edit3,
  ChevronDown,
  ChevronUp,
  Menu,
  Bot,
  LayoutDashboard,
  Sun,
  Moon,
  Search,
  Pause,
  Filter,
} from 'lucide-react';
import Toast from '@/components/Toast';
import { playSound, getSoundEnabled, setSoundEnabled, unlockAudio } from '@/lib/sound';
import { isDarkModeActive, applyTheme, initThemeListener } from '@/lib/theme';
import { copyToClipboard } from '@/lib/clipboard';

export interface ApiKeyItem {
  id: string;
  name: string;
  key: string;
  isSingleBot: boolean;
  boundIdentifier: string | null;
  boundAt: string | null;
  lastUsedAt: string | null;
  lastUsedIp: string | null;
  totalRequests: number;
  isActive: boolean;
  expiresAt?: string | null;
  dailyLimit?: number | null;
  usedLast24h?: number;
  requests24h?: number;
  successCount24h?: number;
  errorCount24h?: number;
  blockedCount24h?: number;
  avgLatencyMs?: number;
  createdAt: string;
}

export interface BotLogItem {
  id: string;
  action: string;
  keyName: string;
  apiKeySnippet: string;
  ip: string;
  botId: string;
  email: string;
  otp: string | null;
  link: string | null;
  status: 'success' | 'waiting' | 'error' | 'blocked';
  statusCode: number;
  message: string;
  responseTimeMs: number;
  createdAt: string;
}

export interface HourlyTrafficBucket {
  hourLabel: string;
  apiHits: number;
  emailsIn: number;
  blocked: number;
}

export interface BotLogStats {
  totalHits24h: number;
  otpSuccess24h: number;
  linkSuccess24h: number;
  blockedOrError24h: number;
  hourlyTraffic?: HourlyTrafficBucket[];
}

export interface AdminLoginAuditEntry {
  id: string;
  timestamp: string;
  ip: string;
  username: string;
  status: 'success' | 'wrong_password' | 'turnstile_failed' | 'locked';
  detail: string;
}

export interface LockedLoginIpEntry {
  ip: string;
  count: number;
  lockedUntil: string | null;
  remainingMs: number;
}

export interface SystemHealthData {
  checkedAt: string;
  database: {
    pingMs: number;
    usedBytes: number;
    dataBytes: number;
    indexBytes: number;
    storageBytes: number;
    quotaBytes: number;
    quotaMb: number;
    usagePercent: number;
    totalDocuments: number;
    messagesCount: number;
    logsCount: number;
    messagesBytes: number;
    logsBytes: number;
    trafficBytes24h: number;
  };
  runtime: {
    isServerless: boolean;
    runtimeLabel: string;
    region: string;
    nodeVersion: string;
    platform: string;
    uptimeSeconds: number;
    cpuCores: number;
    loadAvg1m: number;
    cpuPercent: number;
    ramUsedBytes: number;
    ramLimitBytes: number;
    ramPercent: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
    rssBytes: number;
  };
  network: {
    dbPingMs: number;
    externalPingMs: number | null;
    externalStatus: 'online' | 'degraded' | 'offline';
  };
}

function formatHealthBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatUptimeShort(totalSeconds?: number): string {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}h ${h}j`;
  if (h > 0) return `${h}j ${m}m`;
  return `${m}m ${s % 60}d`;
}

type AdminSection =
  | 'dashboard'
  | 'domains'
  | 'cfworker'
  | 'apikeys'
  | 'keylimits'
  | 'endpoints'
  | 'telegram'
  | 'credentials'
  | 'access'
  | 'hero'
  | 'welcome'
  | 'characters'
  | 'announcement'
  | 'cleaner';

export default function AdminPage() {
  const [isDark, setIsDark] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [adminAuth, setAdminAuth] = useState<string>('');
  const [adminToken, setAdminToken] = useState<string>('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // Cloudflare Turnstile CAPTCHA State (Admin Login Gate)
  const [turnstileRequired, setTurnstileRequired] = useState(false);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [isLoadingTurnstileConfig, setIsLoadingTurnstileConfig] = useState(true);
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const [apiKey, setApiKey] = useState('hfl_key_8899aabbccddeeff00112233');
  const [showApiKey, setShowApiKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');

  // Active Sidebar Section & Mobile Drawer State
  const [activeSection, setActiveSection] = useState<AdminSection>('dashboard');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Live Terminal Bot Logs State
  const [botLogs, setBotLogs] = useState<BotLogItem[]>([]);
  const [botLogStats, setBotLogStats] = useState<BotLogStats>({
    totalHits24h: 0,
    otpSuccess24h: 0,
    linkSuccess24h: 0,
    blockedOrError24h: 0,
  });
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [isLiveStreaming, setIsLiveStreaming] = useState(true);
  const [logsFilter, setLogsFilter] = useState<'all' | 'generate' | 'otp' | 'links' | 'inbox' | 'error'>('all');
  const [logsSearch, setLogsSearch] = useState('');
  const [isClearingLogs, setIsClearingLogs] = useState(false);
  const [showConfirmClearLogsModal, setShowConfirmClearLogsModal] = useState(false);
  const [autoScrollLogs, setAutoScrollLogs] = useState(true);
  const [logViewMode, setLogViewMode] = useState<'compact' | 'wrap'>('compact');
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);
  const [showScrollTopBtn, setShowScrollTopBtn] = useState(false);
  const [systemHealth, setSystemHealth] = useState<SystemHealthData | null>(null);
  const [isLoadingSystemHealth, setIsLoadingSystemHealth] = useState(false);
  const [clientApiPingMs, setClientApiPingMs] = useState<number | null>(null);
  const terminalLogContainerRef = useRef<HTMLDivElement | null>(null);

  // Multi API Key & Single-Bot Lock State
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [isLoadingKeys, setIsLoadingKeys] = useState(false);
  const [newKeyTitle, setNewKeyTitle] = useState('');
  const [newKeyValue, setNewKeyValue] = useState('');
  const [newKeySingleBot, setNewKeySingleBot] = useState(true);
  const [isCreatingKey, setIsCreatingKey] = useState(false);
  const [visibleKeyIds, setVisibleKeyIds] = useState<Set<string>>(new Set());
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [selectedApiKey, setSelectedApiKey] = useState<string>('');
  const [keyToDelete, setKeyToDelete] = useState<ApiKeyItem | null>(null);
  const [isDeletingKey, setIsDeletingKey] = useState(false);
  const [keyNotice, setKeyNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Private REST API & Webhook Docs State (Playable Runner)
  const [expandedEndpoints, setExpandedEndpoints] = useState<Set<string>>(
    new Set(['generate', 'otp', 'links', 'inbox'])
  );
  const [copiedEndpointId, setCopiedEndpointId] = useState<string | null>(null);
  const [copiedCurlId, setCopiedCurlId] = useState<string | null>(null);
  const [playApiKeyChoice, setPlayApiKeyChoice] = useState<string>('');
  const [isPlayApiKeyDropdownOpen, setIsPlayApiKeyDropdownOpen] = useState(false);
  const playApiKeyDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isPlayApiKeyDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (playApiKeyDropdownRef.current && !playApiKeyDropdownRef.current.contains(e.target as Node)) {
        setIsPlayApiKeyDropdownOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPlayApiKeyDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isPlayApiKeyDropdownOpen]);
  const [endpointPlayParams, setEndpointPlayParams] = useState<Record<string, Record<string, string>>>({
    generate: { prefix: '', domain: '' },
    inbox: { email: '' },
    otp: { email: '' },
    links: { email: '' },
    message_detail: { id: '' },
    domains: {},
    stats: {},
    webhook_email: {
      to: '',
      from: 'tester@heyflatimo.local',
      subject: 'Kode Verifikasi Anda: 849201',
      text: 'Gunakan kode OTP 849201 atau klik https://example.com/verify?token=test123',
      secret: '',
    },
    webhook_telegram: {
      chatId: '',
      text: '/start',
    },
  });
  const [endpointRunningId, setEndpointRunningId] = useState<string | null>(null);
  const [endpointPlayResults, setEndpointPlayResults] = useState<
    Record<
      string,
      {
        statusCode: number;
        ok: boolean;
        latencyMs: number;
        requestUrl: string;
        body: any;
        executedAt: string;
      }
    >
  >({});
  const [copiedPlayJsonId, setCopiedPlayJsonId] = useState<string | null>(null);

  const toggleEndpointExpand = (id: string) => {
    playSound('click');
    setExpandedEndpoints((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleCopyEndpointUrl = (url: string, id: string) => {
    playSound('success');
    navigator.clipboard.writeText(url);
    setCopiedEndpointId(id);
    showToast('URL Endpoint berhasil disalin ke clipboard!');
    setTimeout(() => setCopiedEndpointId(null), 2000);
  };

  const handleCopyEndpointCurl = (curlCommand: string, id: string) => {
    playSound('success');
    navigator.clipboard.writeText(curlCommand);
    setCopiedCurlId(id);
    showToast('Perintah cURL berhasil disalin ke clipboard!');
    setTimeout(() => setCopiedCurlId(null), 2000);
  };

  // Edit API Key Modal State
  const [keyToEdit, setKeyToEdit] = useState<ApiKeyItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editValue, setEditValue] = useState('');
  const [editSingleBot, setEditSingleBot] = useState(false);
  const [isSavingEditKey, setIsSavingEditKey] = useState(false);

  // Domain Management State
  type AdminDomainItem = {
    domain: string;
    isVip: boolean;
    createdAt?: string;
    requests24h?: number;
    emailsIn24h?: number;
    activeMessages?: number;
    activeMailboxes?: number;
    totalRequests?: number;
    totalEmailsReceived?: number;
    lastUsedAt?: string | null;
  };
  const [domains, setDomains] = useState<AdminDomainItem[]>([]);

  const normalizeAdminDomains = (list: any[]): AdminDomainItem[] =>
    list.map((d: any) =>
      typeof d === 'string'
        ? { domain: d, isVip: false }
        : {
            domain: d.domain,
            isVip: Boolean(d.isVip),
            createdAt: d.createdAt,
            requests24h: Number(d.requests24h || 0),
            emailsIn24h: Number(d.emailsIn24h || 0),
            activeMessages: Number(d.activeMessages || 0),
            activeMailboxes: Number(d.activeMailboxes || 0),
            totalRequests: Number(d.totalRequests || 0),
            totalEmailsReceived: Number(d.totalEmailsReceived || 0),
            lastUsedAt: d.lastUsedAt || null,
          }
    );
  const [newDomainInput, setNewDomainInput] = useState('');
  const [isNewDomainVip, setIsNewDomainVip] = useState(false);
  const [isAddingDomain, setIsAddingDomain] = useState(false);
  const [isResettingKey, setIsResettingKey] = useState(false);
  const [domainToAdd, setDomainToAdd] = useState<string | null>(null);
  const [domainToDelete, setDomainToDelete] = useState<string | null>(null);
  const [domainToToggleVip, setDomainToToggleVip] = useState<{ domain: string; isVip: boolean } | null>(null);
  const [isTogglingVip, setIsTogglingVip] = useState(false);
  const [domainNotice, setDomainNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [dnsCheckResults, setDnsCheckResults] = useState<
    Record<
      string,
      {
        domain: string;
        status: 'ready' | 'no_mx' | 'error';
        summary: string;
        mxRecords: { exchange: string; priority: number }[];
        spfRecord?: string | null;
        nsRecords?: string[];
        checkedAt: string;
      }
    >
  >({});
  const [checkingDnsDomains, setCheckingDnsDomains] = useState<Record<string, boolean>>({});
  const [isCheckingAllDns, setIsCheckingAllDns] = useState(false);

  // Database Cleaner & Retention State
  const [cleanupStats, setCleanupStats] = useState<{
    totalMessages?: number;
    expiredCount?: number;
    retentionDays?: number;
    activeMessages?: number;
    uniqueActiveMailboxes?: number;
    totalDeletedAllTime?: number;
    totalReceivedAllTime?: number;
    status?: string;
  } | null>(null);
  const [isCleaningExpired, setIsCleaningExpired] = useState(false);
  const [showCleanAllModal, setShowCleanAllModal] = useState(false);
  const [isCleaningAll, setIsCleaningAll] = useState(false);

  // Admin Credentials State
  const [adminUserInput, setAdminUserInput] = useState('');
  const [adminPassInput, setAdminPassInput] = useState('');
  const [isSavingCreds, setIsSavingCreds] = useState(false);

  // Cloudflare Turnstile Admin Settings State
  const [turnstileEnabledInput, setTurnstileEnabledInput] = useState(false);
  const [turnstileSiteKeyInput, setTurnstileSiteKeyInput] = useState('');
  const [turnstileSecretKeyInput, setTurnstileSecretKeyInput] = useState('');
  const [turnstileHasSecret, setTurnstileHasSecret] = useState(false);
  const [isSavingTurnstile, setIsSavingTurnstile] = useState(false);

  // Mode Maintenance Web State
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(false);
  const [maintenanceTitleInput, setMaintenanceTitleInput] = useState('SISTEM SEDANG PEMELIHARAAN');
  const [maintenanceMessageInput, setMaintenanceMessageInput] = useState(
    'Layanan temporary email sedang dalam pemeliharaan berkala. Silakan coba beberapa saat lagi.'
  );
  const [isSavingMaintenance, setIsSavingMaintenance] = useState(false);
  const [showMaintenanceEditor, setShowMaintenanceEditor] = useState(false);

  // Riwayat Login Admin & Anti-Lockout State
  const [loginHistory, setLoginHistory] = useState<AdminLoginAuditEntry[]>([]);
  const [lockedLoginIps, setLockedLoginIps] = useState<LockedLoginIpEntry[]>([]);
  const [isLoadingSecurity, setIsLoadingSecurity] = useState(false);
  const [isClearingLocks, setIsClearingLocks] = useState(false);

  // Access Gate State
  const [accessEnabled, setAccessEnabled] = useState(false);
  const [accessKeyInput, setAccessKeyInput] = useState('');
  const [accessMessageInput, setAccessMessageInput] = useState('');
  const [isSavingAccess, setIsSavingAccess] = useState(false);

  // Announcement State
  const [announcementEnabled, setAnnouncementEnabled] = useState(false);
  const [announcementTagInput, setAnnouncementTagInput] = useState('INFO');
  const [announcementTitleInput, setAnnouncementTitleInput] = useState('');
  const [announcementContentInput, setAnnouncementContentInput] = useState('');
  const [announcementDisplayModeInput, setAnnouncementDisplayModeInput] = useState<'always' | 'once_per_session' | 'once_per_device'>('once_per_device');
  const [announcementButtonEnabled, setAnnouncementButtonEnabled] = useState(false);
  const [announcementButtonTextInput, setAnnouncementButtonTextInput] = useState('Kunjungi Tautan');
  const [announcementButtonLinkInput, setAnnouncementButtonLinkInput] = useState('');
  const [isSavingAnnouncement, setIsSavingAnnouncement] = useState(false);
  const [showAnnouncementPreview, setShowAnnouncementPreview] = useState(false);

  // Hero Header Banner Text State
  const [heroBadgeInput, setHeroBadgeInput] = useState('DISPOSABLE INBOX SYSTEM');
  const [heroTitlePrefixInput, setHeroTitlePrefixInput] = useState('TEMPORARY');
  const [heroTitleHighlightInput, setHeroTitleHighlightInput] = useState('INBOX');
  const [heroSubtitleInput, setHeroSubtitleInput] = useState('Terima kode OTP & verifikasi instan. Otomatis terhapus, aman & tanpa data pribadi.');
  const [isSavingHeroHeader, setIsSavingHeroHeader] = useState(false);

  // Welcome Loading Screen State
  const [welcomeEnabled, setWelcomeEnabled] = useState(true);
  const [welcomeDisplayModeInput, setWelcomeDisplayModeInput] = useState<'once_per_session' | 'once_per_device'>('once_per_session');
  const [isSavingWelcomeScreen, setIsSavingWelcomeScreen] = useState(false);

  // Characters Display State
  const [charactersEnabled, setCharactersEnabled] = useState(true);
  const [isSavingCharacters, setIsSavingCharacters] = useState(false);

  // Admin Auto-Save & Unsaved Changes Snapshot State
  const [autoSaveAdminToggles, setAutoSaveAdminToggles] = useState(false);
  const [savedSettingsSnapshot, setSavedSettingsSnapshot] = useState<{
    access: { enabled: boolean; key: string; message: string };
    hero: { badgeText: string; titlePrefix: string; titleHighlight: string; subtitle: string };
    welcome: { enabled: boolean; displayMode: 'once_per_session' | 'once_per_device' };
    characters: { enabled: boolean };
    announcement: {
      enabled: boolean;
      tag: string;
      title: string;
      content: string;
      displayMode: 'always' | 'once_per_session' | 'once_per_device';
      buttonEnabled: boolean;
      buttonText: string;
      buttonLink: string;
    };
  } | null>(null);

  // Telegram Bot State
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramBotTokenInput, setTelegramBotTokenInput] = useState('');
  const [telegramAdminIdInput, setTelegramAdminIdInput] = useState('');
  const [telegramApiBaseUrlInput, setTelegramApiBaseUrlInput] = useState('');
  const [telegramAlertLoginLock, setTelegramAlertLoginLock] = useState(true);
  const [telegramAlertDbHigh, setTelegramAlertDbHigh] = useState(true);
  const [telegramAlertDbThreshold, setTelegramAlertDbThreshold] = useState(80);
  const [isTestingTelegramAlert, setIsTestingTelegramAlert] = useState(false);
  const [isSavingTelegram, setIsSavingTelegram] = useState(false);

  // Dedicated Menu States: API Key Limits & Cloudflare Email Worker
  const [keyLimitDrafts, setKeyLimitDrafts] = useState<
    Record<string, { expiresAt: string; dailyLimit: string }>
  >({});
  const [savingLimitKeyId, setSavingLimitKeyId] = useState<string | null>(null);
  const [cfWorkerSecretInput, setCfWorkerSecretInput] = useState('');
  const [copiedCfWorkerScript, setCopiedCfWorkerScript] = useState(false);
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);
  const [telegramTestResult, setTelegramTestResult] = useState<{ success: boolean; botName?: string; username?: string; error?: string } | null>(null);
  const [isSettingWebhook, setIsSettingWebhook] = useState(false);
  const [isDeletingWebhook, setIsDeletingWebhook] = useState(false);
  const [telegramWebhookInfo, setTelegramWebhookInfo] = useState<{ url?: string; has_custom_certificate?: boolean; pending_update_count?: number; last_error_message?: string } | null>(null);

  // Interactive API Tester State
  const [activeCodeTab, setActiveCodeTab] = useState<'python' | 'node' | 'curl' | 'php'>('python');
  const [testEmail, setTestEmail] = useState('');
  const [testResult, setTestResult] = useState<any>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [stats, setStats] = useState<any>(null);
  const [origin, setOrigin] = useState('https://heyflatimo.com');
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    setToastMsg(message);
    setToastType(type);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMsg(null);
    }, 3000);
  };

  // Auto-dismiss keyNotice setelah 6 detik
  useEffect(() => {
    if (!keyNotice) return;
    const timer = setTimeout(() => {
      setKeyNotice(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [keyNotice]);

  // Auto-dismiss domainNotice setelah 6 detik
  useEffect(() => {
    if (!domainNotice) return;
    const timer = setTimeout(() => {
      setDomainNotice(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [domainNotice]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const activeDark = isDarkModeActive();
      setIsDark(activeDark);
      applyTheme(activeDark);

      const unsubscribeTheme = initThemeListener((dark) => {
        setIsDark(dark);
      });

      setOrigin(window.location.origin);
      try {
        const savedLogMode = localStorage.getItem('tmail_admin_log_mode');
        if (savedLogMode === 'wrap' || savedLogMode === 'compact') {
          setLogViewMode(savedLogMode);
        }
        const savedAutoSave = localStorage.getItem('tmail_admin_autosave');
        if (savedAutoSave === 'true') {
          setAutoSaveAdminToggles(true);
        }
      } catch {}
      // Strict Security: Selalu wajib login ulang setiap refresh halaman / buka browser
      sessionStorage.removeItem('heyflatimo_admin_logged');
      sessionStorage.removeItem('heyflatimo_admin_auth');
      sessionStorage.removeItem('heyflatimo_admin_token');
      sessionStorage.removeItem('heyflatimo_admin_key');
      setIsLoggedIn(false);
      setAdminAuth('');
      setAdminToken('');
      // Sinkronkan daftar domain publik & status Cloudflare Turnstile segera saat halaman dibuka
      fetchDomains();
      fetchTurnstileLoginConfig();

      const handleWindowScroll = () => {
        setShowScrollTopBtn(window.scrollY > 360);
      };
      window.addEventListener('scroll', handleWindowScroll, { passive: true });
      handleWindowScroll();

      return () => {
        unsubscribeTheme();
        window.removeEventListener('scroll', handleWindowScroll);
      };
    }
  }, []);

  const toggleTheme = () => {
    playSound('click');
    const nextDark = !isDark;
    setIsDark(nextDark);
    applyTheme(nextDark);
  };

  const getAdminHeaders = (authOverride?: any, tokenOverride?: any, keyOverride?: any): Record<string, string> => {
    const auth = typeof authOverride === 'string' ? authOverride : adminAuth;
    const token = typeof tokenOverride === 'string' ? tokenOverride : adminToken;
    const key = typeof keyOverride === 'string' ? keyOverride : apiKey;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (auth) {
      headers['Authorization'] = `Basic ${auth}`;
    } else if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    if (token) {
      headers['x-admin-token'] = token;
    }
    if (key) {
      headers['x-api-key'] = key;
    }
    return headers;
  };

  const fetchTurnstileLoginConfig = async () => {
    setIsLoadingTurnstileConfig(true);
    try {
      const res = await fetch('/api/admin/login', { cache: 'no-store' });
      const data = await res.json();
      if (data.success) {
        setTurnstileRequired(Boolean(data.turnstileEnabled && data.siteKey));
        setTurnstileSiteKey(data.siteKey || '');
      }
    } catch {
      setTurnstileRequired(false);
      setTurnstileSiteKey('');
    } finally {
      setIsLoadingTurnstileConfig(false);
    }
  };

  const resetTurnstileWidget = () => {
    setTurnstileToken('');
    if (typeof window === 'undefined') return;
    const ts = (window as any).turnstile;
    if (ts && turnstileWidgetIdRef.current) {
      try {
        ts.reset(turnstileWidgetIdRef.current);
      } catch {}
    }
  };

  // Render Cloudflare Turnstile Widget on Admin Login Screen
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isLoggedIn || !turnstileRequired || !turnstileSiteKey) {
      const ts = (window as any).turnstile;
      if (ts && turnstileWidgetIdRef.current) {
        try {
          ts.remove(turnstileWidgetIdRef.current);
        } catch {}
        turnstileWidgetIdRef.current = null;
      }
      return;
    }

    let cancelled = false;

    const renderWidget = () => {
      if (cancelled) return;
      const ts = (window as any).turnstile;
      if (!ts || !turnstileContainerRef.current) return;
      try {
        if (turnstileWidgetIdRef.current) {
          ts.remove(turnstileWidgetIdRef.current);
          turnstileWidgetIdRef.current = null;
        }
        turnstileContainerRef.current.innerHTML = '';
        setTurnstileToken('');
        turnstileWidgetIdRef.current = ts.render(turnstileContainerRef.current, {
          sitekey: turnstileSiteKey,
          theme: isDark ? 'dark' : 'light',
          callback: (token: string) => {
            if (!cancelled) setTurnstileToken(token);
          },
          'expired-callback': () => {
            if (!cancelled) setTurnstileToken('');
          },
          'error-callback': () => {
            if (!cancelled) setTurnstileToken('');
          },
        });
      } catch (err) {
        console.error('Turnstile render error:', err);
      }
    };

    if ((window as any).turnstile) {
      renderWidget();
    } else {
      const existingScript = document.getElementById('cf-turnstile-script') as HTMLScriptElement | null;
      if (existingScript) {
        existingScript.addEventListener('load', renderWidget, { once: true });
      } else {
        const script = document.createElement('script');
        script.id = 'cf-turnstile-script';
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.addEventListener('load', renderWidget, { once: true });
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, turnstileRequired, turnstileSiteKey, isDark]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (turnstileRequired && !turnstileToken) {
      playSound('error');
      showToast('Silakan selesaikan verifikasi CAPTCHA Cloudflare terlebih dahulu.', 'error');
      return;
    }

    setLoading(true);
    try {
      const basicAuth = btoa(`${username}:${password}`);
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Basic ${basicAuth}`,
        },
        body: JSON.stringify({ username, password, turnstileToken }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        setAdminAuth(basicAuth);
        const sessionTok = data.sessionToken || '';
        if (sessionTok) {
          setAdminToken(sessionTok);
        }
        const activeApiKey = data.apiKey || data.admin?.apiKey || apiKey;
        if (activeApiKey) {
          setApiKey(activeApiKey);
        }
        setTurnstileToken('');
        setIsLoggedIn(true);
        showToast('Login Admin Berhasil!', 'success');
        fetchApiKeys(basicAuth, sessionTok, activeApiKey);
        fetchDomains(basicAuth, sessionTok);
        fetchCleanupStats(basicAuth, sessionTok);
        fetchSettings(basicAuth, sessionTok);
        fetchStats(activeApiKey);
        fetchBotLogs(basicAuth, sessionTok);
        fetchSystemHealth(basicAuth, sessionTok);
        fetchAdminSecurity(basicAuth, sessionTok);
      } else {
        playSound('error');
        resetTurnstileWidget();
        showToast(data.error || 'Username atau password salah!', 'error');
      }
    } catch (err) {
      playSound('error');
      resetTurnstileWidget();
      showToast('Gagal terhubung ke server', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    playSound('click');
    sessionStorage.removeItem('heyflatimo_admin_logged');
    sessionStorage.removeItem('heyflatimo_admin_auth');
    sessionStorage.removeItem('heyflatimo_admin_token');
    sessionStorage.removeItem('heyflatimo_admin_key');
    setIsLoggedIn(false);
    setAdminAuth('');
    setAdminToken('');
    setApiKey('hfl_key_8899aabbccddeeff00112233');
    setUsername('');
    setPassword('');
    setIsMobileMenuOpen(false);
    resetTurnstileWidget();
    fetchTurnstileLoginConfig();
    showToast('Berhasil logout dari panel admin.', 'info');
  };

  const formatLogTime = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    } catch {
      return '--:--:--';
    }
  };

  const fetchBotLogs = async (
    authOverride?: string,
    tokenOverride?: string,
    filterOverride?: string,
    searchOverride?: string
  ) => {
    setIsLoadingLogs(true);
    try {
      const activeFilter = filterOverride !== undefined ? filterOverride : logsFilter;
      const activeSearch = searchOverride !== undefined ? searchOverride : logsSearch;
      let url = `/api/admin/logs?limit=300`;
      if (activeFilter && activeFilter !== 'all') {
        url += `&action=${encodeURIComponent(activeFilter)}`;
      }
      if (activeSearch && activeSearch.trim()) {
        url += `&q=${encodeURIComponent(activeSearch.trim())}`;
      }
      const res = await fetch(url, { headers: getAdminHeaders(authOverride, tokenOverride) });
      const data = await res.json();
      if (data.success && Array.isArray(data.logs)) {
        setBotLogs(data.logs);
        if (data.stats) {
          setBotLogStats(data.stats);
        }
      }
    } catch (err) {
      console.error('Error fetching bot logs:', err);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  const handleClearLogs = async () => {
    setIsClearingLogs(true);
    try {
      const res = await fetch('/api/admin/logs', {
        method: 'DELETE',
        headers: getAdminHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        setBotLogs([]);
        setBotLogStats({
          totalHits24h: 0,
          otpSuccess24h: 0,
          linkSuccess24h: 0,
          blockedOrError24h: 0,
        });
        showToast(data.message || 'Semua logs berhasil dibersihkan.', 'success');
        setShowConfirmClearLogsModal(false);
      } else {
        playSound('error');
        showToast(data.error || 'Gagal membersihkan logs', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Gagal terhubung ke server', 'error');
    } finally {
      setIsClearingLogs(false);
    }
  };

  const handleCopyLogLine = async (log: BotLogItem) => {
    const clientSnippet = log.action === 'email_in' || log.keyName === 'Incoming Mail Server' ? '' : ` [${log.keyName || 'Master'} | ${log.ip}]`;
    const textToCopy = `[${formatLogTime(log.createdAt)}] [${log.action.toUpperCase()}]${clientSnippet} -> ${log.message} ${log.otp ? `| OTP: ${log.otp}` : ''} ${log.link ? `| Link: ${log.link}` : ''} (${log.statusCode} - ${log.responseTimeMs}ms)`;
    const ok = await copyToClipboard(textToCopy);
    if (ok) {
      playSound('success');
      setCopiedLogId(log.id);
      showToast('Baris log berhasil disalin!', 'success');
      setTimeout(() => setCopiedLogId(null), 2000);
    } else {
      playSound('error');
      showToast('Gagal menyalin baris log', 'error');
    }
  };

  // Auto-polling for live terminal logs on Dashboard
  useEffect(() => {
    if (!isLoggedIn || activeSection !== 'dashboard' || !isLiveStreaming) return;
    const interval = setInterval(() => {
      fetchBotLogs(undefined, undefined, logsFilter, logsSearch);
    }, 2500);
    return () => clearInterval(interval);
  }, [isLoggedIn, activeSection, isLiveStreaming, logsFilter, logsSearch]);

  useEffect(() => {
    if (activeSection === 'dashboard') {
      fetchBotLogs(undefined, undefined, logsFilter, logsSearch);
    }
  }, [activeSection, logsFilter]);

  const fetchSystemHealth = async (authOverride?: string, tokenOverride?: string, notify = false) => {
    setIsLoadingSystemHealth(true);
    const start = Date.now();
    try {
      const res = await fetch('/api/admin/system', {
        headers: getAdminHeaders(authOverride, tokenOverride),
        cache: 'no-store',
      });
      const elapsed = Math.max(1, Date.now() - start);
      const data = await res.json();
      if (res.ok && data.success) {
        setClientApiPingMs(elapsed);
        setSystemHealth(data);
        if (notify) {
          playSound('success');
          showToast('Status CPU, RAM, Koneksi & MongoDB diperbarui!', 'success');
        }
      } else if (notify) {
        playSound('error');
        showToast(data.error || 'Gagal membaca metrik sistem', 'error');
      }
    } catch {
      if (notify) {
        playSound('error');
        showToast('Gagal terhubung ke endpoint monitor sistem', 'error');
      }
    } finally {
      setIsLoadingSystemHealth(false);
    }
  };

  const fetchApiKeys = async (authOverride?: string, tokenOverride?: string, keyOverride?: string) => {
    setIsLoadingKeys(true);
    try {
      const res = await fetch('/api/admin/apikeys', { headers: getAdminHeaders(authOverride, tokenOverride, keyOverride) });
      const data = await res.json();
      if (data.success && Array.isArray(data.keys)) {
        setApiKeys(data.keys);
        if (data.keys.length > 0 && !selectedApiKey) {
          setSelectedApiKey(data.keys[0].key);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingKeys(false);
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyTitle.trim()) {
      showToast('Harap isi judul/nama untuk API Key ini!', 'error');
      return;
    }
    setIsCreatingKey(true);
    try {
      const res = await fetch('/api/admin/apikeys', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          name: newKeyTitle.trim(),
          key: newKeyValue.trim() || undefined,
          isSingleBot: newKeySingleBot,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        showToast('API Key baru berhasil dibuat!', 'success');
        setKeyNotice({ type: 'success', message: `API Key "${data.key.name}" berhasil dibuat dan siap digunakan.` });
        setNewKeyTitle('');
        setNewKeyValue('');
        setNewKeySingleBot(true);
        fetchApiKeys();
      } else {
        playSound('error');
        showToast(data.error || 'Gagal membuat API Key', 'error');
        setKeyNotice({ type: 'error', message: data.error || 'Gagal membuat API Key.' });
      }
    } catch (err) {
      playSound('error');
      showToast('Koneksi gagal saat membuat API Key', 'error');
    } finally {
      setIsCreatingKey(false);
    }
  };

  const handleGenerateRandomKeyInput = () => {
    playSound('pop');
    const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(12)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    setNewKeyValue(`hfl_key_${randomHex}`);
    showToast('Nilai random API Key digenerate!', 'info');
  };

  const toggleKeyVisibility = (id: string) => {
    playSound('click');
    setVisibleKeyIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopySingleKey = (keyString: string, id: string) => {
    playSound('success');
    navigator.clipboard.writeText(keyString);
    setCopiedKeyId(id);
    showToast('API Key berhasil disalin ke clipboard!');
    setTimeout(() => setCopiedKeyId(null), 2000);
  };

  const handleResetKeyBinding = async (id: string, name: string) => {
    playSound('click');
    try {
      const res = await fetch(`/api/admin/apikeys/${id}`, {
        method: 'PATCH',
        headers: getAdminHeaders(),
        body: JSON.stringify({ resetBinding: true }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        showToast(`Ikatan 1-Bot untuk "${name}" berhasil direset!`, 'success');
        setKeyNotice({ type: 'success', message: `Status kunci API Key "${name}" berhasil direset. Bot lain kini dapat mengikat kembali.` });
        fetchApiKeys();
      } else {
        playSound('error');
        showToast(data.error || 'Gagal mereset ikatan bot', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Gagal mereset ikatan bot', 'error');
    }
  };

  const handleToggleKeyActive = async (id: string, currentStatus: boolean) => {
    playSound('click');
    try {
      const res = await fetch(`/api/admin/apikeys/${id}`, {
        method: 'PATCH',
        headers: getAdminHeaders(),
        body: JSON.stringify({ isActive: !currentStatus }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        showToast(`Status API Key berhasil diubah ke ${!currentStatus ? 'AKTIF' : 'NONAKTIF'}!`, 'success');
        fetchApiKeys();
      } else {
        playSound('error');
        showToast(data.error || 'Gagal mengubah status API Key', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Gagal mengubah status API Key', 'error');
    }
  };

  const handleOpenEditKeyModal = (item: ApiKeyItem) => {
    playSound('click');
    setKeyToEdit(item);
    setEditTitle(item.name);
    setEditValue(item.key);
    setEditSingleBot(item.isSingleBot);
  };

  const handleSaveEditKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyToEdit) return;
    if (!editTitle.trim()) {
      showToast('Judul API Key tidak boleh kosong!', 'error');
      return;
    }
    if (!editValue.trim()) {
      showToast('Nilai API Key tidak boleh kosong!', 'error');
      return;
    }
    setIsSavingEditKey(true);
    try {
      const res = await fetch(`/api/admin/apikeys/${keyToEdit.id}`, {
        method: 'PATCH',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          name: editTitle.trim(),
          key: editValue.trim(),
          isSingleBot: editSingleBot,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        showToast('API Key berhasil diperbarui!', 'success');
        setKeyNotice({ type: 'success', message: `API Key "${data.key.name}" berhasil diperbarui.` });
        setKeyToEdit(null);
        fetchApiKeys();
      } else {
        playSound('error');
        showToast(data.error || 'Gagal memperbarui API Key', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Gagal memperbarui API Key', 'error');
    } finally {
      setIsSavingEditKey(false);
    }
  };

  const handleDeleteApiKey = async () => {
    if (!keyToDelete) return;
    setIsDeletingKey(true);
    try {
      const res = await fetch(`/api/admin/apikeys/${keyToDelete.id}`, {
        method: 'DELETE',
        headers: getAdminHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('delete');
        showToast(`API Key "${keyToDelete.name}" berhasil dihapus!`, 'success');
        setKeyNotice({ type: 'success', message: `API Key "${keyToDelete.name}" telah berhasil dihapus dari sistem.` });
        setKeyToDelete(null);
        fetchApiKeys();
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menghapus API Key', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Gagal menghapus API Key', 'error');
    } finally {
      setIsDeletingKey(false);
    }
  };

  const fetchDomains = async (authOverride?: string, tokenOverride?: string) => {
    try {
      const res = await fetch('/api/admin/domains', { headers: getAdminHeaders(authOverride, tokenOverride) });
      const data = await res.json();
      if (data.success && Array.isArray(data.domains) && data.domains.length > 0) {
        setDomains(normalizeAdminDomains(data.domains));
        return;
      }
    } catch (err) {
      console.error('Error fetching admin domains:', err);
    }

    // Fallback sync with public domain endpoint if admin API response is empty or unauthenticated
    try {
      const pubRes = await fetch('/api/domains');
      const pubData = await pubRes.json();
      if (pubData.domainDetails && Array.isArray(pubData.domainDetails) && pubData.domainDetails.length > 0) {
        setDomains(normalizeAdminDomains(pubData.domainDetails));
      } else if (pubData.domains && Array.isArray(pubData.domains) && pubData.domains.length > 0) {
        setDomains(normalizeAdminDomains(pubData.domains));
      }
    } catch (pubErr) {
      console.error('Error fetching public fallback domains:', pubErr);
    }
  };

  const fetchStats = async (keyToUse?: string) => {
    try {
      const activeKey = keyToUse || apiKey || 'hfl_key_8899aabbccddeeff00112233';
      const res = await fetch(`/api/v1/stats`, {
        headers: { 'x-api-key': activeKey },
      });
      const data = await res.json();
      if (data.success) setStats(data);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchCleanupStats = async (authOverride?: string, tokenOverride?: string) => {
    try {
      const res = await fetch('/api/admin/cleanup', { headers: getAdminHeaders(authOverride, tokenOverride) });
      const data = await res.json();
      if (data.success) setCleanupStats(data);
    } catch (err) {
      console.error('Error fetching cleanup stats:', err);
    }
  };

  const fetchSettings = async (authOverride?: string, tokenOverride?: string) => {
    try {
      const res = await fetch('/api/admin/settings', { headers: getAdminHeaders(authOverride, tokenOverride) });
      const data = await res.json();
      if (data.success) {
        const nextAccess = {
          enabled: data.access ? Boolean(data.access.enabled) : accessEnabled,
          key: data.access?.key ? String(data.access.key) : accessKeyInput,
          message: data.access?.message ? String(data.access.message) : accessMessageInput,
        };
        if (data.access) {
          setAccessEnabled(nextAccess.enabled);
          if (data.access.key) setAccessKeyInput(data.access.key);
          if (data.access.message) setAccessMessageInput(data.access.message);
        }
        if (data.credentials) {
          if (data.credentials.username) setAdminUserInput(data.credentials.username);
          setAdminPassInput('');
        }
        const nextAnnouncement = {
          enabled: data.announcement ? Boolean(data.announcement.enabled) : announcementEnabled,
          tag: data.announcement?.tag ? String(data.announcement.tag) : announcementTagInput,
          title: data.announcement?.title ? String(data.announcement.title) : announcementTitleInput,
          content: data.announcement?.content ? String(data.announcement.content) : announcementContentInput,
          displayMode: (data.announcement?.displayMode || announcementDisplayModeInput) as 'always' | 'once_per_session' | 'once_per_device',
          buttonEnabled: data.announcement ? Boolean(data.announcement.buttonEnabled) : announcementButtonEnabled,
          buttonText: data.announcement?.buttonText ? String(data.announcement.buttonText) : announcementButtonTextInput,
          buttonLink: data.announcement?.buttonLink ? String(data.announcement.buttonLink) : announcementButtonLinkInput,
        };
        if (data.announcement) {
          setAnnouncementEnabled(nextAnnouncement.enabled);
          if (data.announcement.tag) setAnnouncementTagInput(data.announcement.tag);
          if (data.announcement.title) setAnnouncementTitleInput(data.announcement.title);
          if (data.announcement.content) setAnnouncementContentInput(data.announcement.content);
          if (data.announcement.displayMode) setAnnouncementDisplayModeInput(data.announcement.displayMode);
          setAnnouncementButtonEnabled(nextAnnouncement.buttonEnabled);
          if (data.announcement.buttonText) setAnnouncementButtonTextInput(data.announcement.buttonText);
          if (data.announcement.buttonLink) setAnnouncementButtonLinkInput(data.announcement.buttonLink);
        }
        if (data.telegram) {
          setTelegramEnabled(Boolean(data.telegram.enabled));
          if (data.telegram.botToken) setTelegramBotTokenInput(data.telegram.botToken);
          if (data.telegram.adminId !== undefined) setTelegramAdminIdInput(data.telegram.adminId || '');
          if (data.telegram.apiBaseUrl) setTelegramApiBaseUrlInput(data.telegram.apiBaseUrl);
          if (data.telegram.alertOnLoginLock !== undefined) {
            setTelegramAlertLoginLock(Boolean(data.telegram.alertOnLoginLock));
          }
          if (data.telegram.alertOnDbHigh !== undefined) {
            setTelegramAlertDbHigh(Boolean(data.telegram.alertOnDbHigh));
          }
          if (typeof data.telegram.dbAlertThresholdPercent === 'number') {
            setTelegramAlertDbThreshold(data.telegram.dbAlertThresholdPercent);
          }
        }
        const nextHero = {
          badgeText: data.heroHeader?.badgeText !== undefined ? String(data.heroHeader.badgeText) : heroBadgeInput,
          titlePrefix: data.heroHeader?.titlePrefix !== undefined ? String(data.heroHeader.titlePrefix) : heroTitlePrefixInput,
          titleHighlight: data.heroHeader?.titleHighlight !== undefined ? String(data.heroHeader.titleHighlight) : heroTitleHighlightInput,
          subtitle: data.heroHeader?.subtitle !== undefined ? String(data.heroHeader.subtitle) : heroSubtitleInput,
        };
        if (data.heroHeader) {
          if (data.heroHeader.badgeText !== undefined) setHeroBadgeInput(data.heroHeader.badgeText);
          if (data.heroHeader.titlePrefix !== undefined) setHeroTitlePrefixInput(data.heroHeader.titlePrefix);
          if (data.heroHeader.titleHighlight !== undefined) setHeroTitleHighlightInput(data.heroHeader.titleHighlight);
          if (data.heroHeader.subtitle !== undefined) setHeroSubtitleInput(data.heroHeader.subtitle);
        }
        const nextWelcomeMode: 'once_per_session' | 'once_per_device' =
          data.welcomeScreen?.displayMode === 'once_per_device' || data.welcomeScreen?.displayMode === 'once_per_session'
            ? data.welcomeScreen.displayMode
            : welcomeDisplayModeInput;
        const nextWelcome = {
          enabled: data.welcomeScreen ? Boolean(data.welcomeScreen.enabled) : welcomeEnabled,
          displayMode: nextWelcomeMode,
        };
        if (data.welcomeScreen) {
          setWelcomeEnabled(nextWelcome.enabled);
          setWelcomeDisplayModeInput(nextWelcomeMode);
        }
        const nextCharacters = {
          enabled: data.characters ? Boolean(data.characters.enabled) : charactersEnabled,
        };
        if (data.characters) {
          setCharactersEnabled(nextCharacters.enabled);
        }
        if (data.turnstile) {
          setTurnstileEnabledInput(Boolean(data.turnstile.enabled));
          if (data.turnstile.siteKey !== undefined) {
            setTurnstileSiteKeyInput(data.turnstile.siteKey || '');
          }
          setTurnstileHasSecret(Boolean(data.turnstile.hasSecretKey));
          setTurnstileSecretKeyInput('');
        }
        if (data.maintenance) {
          setMaintenanceEnabled(Boolean(data.maintenance.enabled));
          if (data.maintenance.title) setMaintenanceTitleInput(data.maintenance.title);
          if (data.maintenance.message) setMaintenanceMessageInput(data.maintenance.message);
        }
        setSavedSettingsSnapshot({
          access: {
            enabled: nextAccess.enabled,
            key: nextAccess.key.trim(),
            message: nextAccess.message.trim(),
          },
          hero: {
            badgeText: nextHero.badgeText.trim(),
            titlePrefix: nextHero.titlePrefix.trim(),
            titleHighlight: nextHero.titleHighlight.trim(),
            subtitle: nextHero.subtitle.trim(),
          },
          welcome: nextWelcome,
          characters: nextCharacters,
          announcement: {
            ...nextAnnouncement,
            tag: nextAnnouncement.tag.trim(),
            title: nextAnnouncement.title.trim(),
            content: nextAnnouncement.content.trim(),
            buttonText: nextAnnouncement.buttonText.trim(),
            buttonLink: nextAnnouncement.buttonLink.trim(),
          },
        });
      }
    } catch (err) {
      console.error('Error fetching settings:', err);
    }
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUserInput.trim()) {
      showToast('Username admin tidak boleh kosong!', 'error');
      return;
    }
    setIsSavingCreds(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          section: 'credentials',
          data: {
            username: adminUserInput.trim(),
            password: adminPassInput.trim() || undefined,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        showToast('Kredensial Admin berhasil diperbarui!', 'success');
        if (adminPassInput.trim()) {
          const newAuth = btoa(`${adminUserInput.trim()}:${adminPassInput.trim()}`);
          setAdminAuth(newAuth);
        }
        setAdminPassInput('');
      } else {
        playSound('error');
        showToast(data.error || 'Gagal memperbarui kredensial', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Koneksi gagal saat menyimpan kredensial', 'error');
    } finally {
      setIsSavingCreds(false);
    }
  };

  const handleSaveTurnstile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSite = turnstileSiteKeyInput.trim();
    const cleanSecret = turnstileSecretKeyInput.trim();

    if (turnstileEnabledInput && (!cleanSite || (!cleanSecret && !turnstileHasSecret))) {
      playSound('error');
      showToast('Site Key dan Secret Key Cloudflare wajib diisi untuk mengaktifkan CAPTCHA.', 'error');
      return;
    }

    setIsSavingTurnstile(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          section: 'turnstile',
          data: {
            enabled: turnstileEnabledInput,
            siteKey: cleanSite,
            secretKey: cleanSecret || undefined,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        if (data.turnstile) {
          setTurnstileEnabledInput(Boolean(data.turnstile.enabled));
          setTurnstileSiteKeyInput(data.turnstile.siteKey || '');
          setTurnstileHasSecret(Boolean(data.turnstile.hasSecretKey));
          const active = Boolean(data.turnstile.enabled && data.turnstile.siteKey && data.turnstile.hasSecretKey);
          setTurnstileRequired(active);
          setTurnstileSiteKey(active ? data.turnstile.siteKey : '');
        }
        setTurnstileSecretKeyInput('');
        showToast(
          turnstileEnabledInput
            ? 'Cloudflare Turnstile CAPTCHA berhasil diaktifkan!'
            : 'Cloudflare Turnstile CAPTCHA dinonaktifkan.',
          'success'
        );
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menyimpan pengaturan Cloudflare Turnstile', 'error');
      }
    } catch {
      playSound('error');
      showToast('Koneksi gagal saat menyimpan Cloudflare Turnstile', 'error');
    } finally {
      setIsSavingTurnstile(false);
    }
  };

  const handleSaveMaintenance = async (enabledOverride?: boolean, e?: React.FormEvent) => {
    e?.preventDefault();
    const targetEnabled = enabledOverride !== undefined ? enabledOverride : maintenanceEnabled;
    setIsSavingMaintenance(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          maintenance: {
            enabled: targetEnabled,
            title: maintenanceTitleInput.trim() || 'SISTEM SEDANG PEMELIHARAAN',
            message:
              maintenanceMessageInput.trim() ||
              'Layanan temporary email sedang dalam pemeliharaan berkala. Silakan coba beberapa saat lagi.',
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        if (data.maintenance) {
          setMaintenanceEnabled(Boolean(data.maintenance.enabled));
          setMaintenanceTitleInput(data.maintenance.title || 'SISTEM SEDANG PEMELIHARAAN');
          setMaintenanceMessageInput(
            data.maintenance.message ||
              'Layanan temporary email sedang dalam pemeliharaan berkala. Silakan coba beberapa saat lagi.'
          );
        } else {
          setMaintenanceEnabled(targetEnabled);
        }
        showToast(
          targetEnabled
            ? 'Mode Maintenance AKTIF — Halaman publik sekarang menampilkan info pemeliharaan.'
            : 'Mode Maintenance NONAKTIF — Halaman publik kembali normal!',
          'success'
        );
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menyimpan status Maintenance Mode', 'error');
      }
    } catch {
      playSound('error');
      showToast('Koneksi gagal saat menyimpan Maintenance Mode', 'error');
    } finally {
      setIsSavingMaintenance(false);
    }
  };

  const fetchAdminSecurity = async (authOverride?: string, tokenOverride?: string) => {
    setIsLoadingSecurity(true);
    try {
      const res = await fetch('/api/admin/security', {
        headers: getAdminHeaders(authOverride, tokenOverride),
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setLoginHistory(Array.isArray(data.loginHistory) ? data.loginHistory : []);
        setLockedLoginIps(Array.isArray(data.lockedIps) ? data.lockedIps : []);
      }
    } catch (err) {
      console.error('Error fetching admin security audit:', err);
    } finally {
      setIsLoadingSecurity(false);
    }
  };

  const handleClearLoginLocks = async (ip?: string) => {
    setIsClearingLocks(true);
    try {
      const res = await fetch('/api/admin/security', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({ action: 'clear_locks', ip }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        setLockedLoginIps(Array.isArray(data.lockedIps) ? data.lockedIps : []);
        showToast(data.message || 'Lockout login berhasil dibersihkan!', 'success');
      } else {
        playSound('error');
        showToast(data.error || 'Gagal membuka kunci IP', 'error');
      }
    } catch {
      playSound('error');
      showToast('Gagal menghubungi server security', 'error');
    } finally {
      setIsClearingLocks(false);
    }
  };

  const handleClearLoginHistory = async () => {
    try {
      const res = await fetch('/api/admin/security', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({ action: 'clear_history' }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        setLoginHistory([]);
        showToast('Riwayat login admin berhasil dibersihkan.', 'success');
      }
    } catch {
      playSound('error');
      showToast('Gagal menghapus riwayat login', 'error');
    }
  };

  const updateEndpointParam = (endpointId: string, field: string, value: string) => {
    setEndpointPlayParams((prev) => ({
      ...prev,
      [endpointId]: {
        ...(prev[endpointId] || {}),
        [field]: value,
      },
    }));
  };

  const handlePlayEndpoint = async (endpointId: string) => {
    playSound('click');
    const activePlayKey = (playApiKeyChoice || safeKey || '').trim();
    const params = endpointPlayParams[endpointId] || {};
    const isAdminEndpointTest = endpointId.startsWith('webhook_');
    const headers: Record<string, string> = {};
    if (!isAdminEndpointTest && activePlayKey) {
      headers['x-api-key'] = activePlayKey;
    }

    let requestUrl = '';
    let fetchInit: RequestInit = { method: 'GET', headers };

    if (endpointId === 'generate') {
      const q = new URLSearchParams();
      if (params.prefix?.trim()) q.set('prefix', params.prefix.trim());
      if (params.domain?.trim()) q.set('domain', params.domain.trim());
      requestUrl = `/api/v1/generate${q.toString() ? `?${q.toString()}` : ''}`;
    } else if (endpointId === 'inbox') {
      const emailVal = (params.email || '').trim();
      requestUrl = `/api/v1/inbox${emailVal ? `?email=${encodeURIComponent(emailVal)}` : ''}`;
    } else if (endpointId === 'otp') {
      const emailVal = (params.email || '').trim();
      requestUrl = `/api/v1/otp${emailVal ? `?email=${encodeURIComponent(emailVal)}` : ''}`;
    } else if (endpointId === 'links') {
      const emailVal = (params.email || '').trim();
      requestUrl = `/api/v1/links${emailVal ? `?email=${encodeURIComponent(emailVal)}` : ''}`;
    } else if (endpointId === 'message_detail') {
      const idVal = (params.id || '').trim() || 'missing-id';
      requestUrl = `/api/v1/messages/${encodeURIComponent(idVal)}`;
    } else if (endpointId === 'domains') {
      requestUrl = `/api/v1/domains`;
    } else if (endpointId === 'stats') {
      requestUrl = `/api/v1/stats`;
    } else if (endpointId === 'webhook_email') {
      requestUrl = `/api/webhook/email`;
      headers['Content-Type'] = 'application/json';
      if (params.secret?.trim()) {
        headers['x-webhook-secret'] = params.secret.trim();
      }
      const fallbackDomain = domains[0]?.domain || 'example.com';
      const fallbackTo =
        params.to?.trim() ||
        endpointPlayParams.inbox?.email?.trim() ||
        `testplay@${fallbackDomain}`;
      fetchInit = {
        method: 'POST',
        headers,
        body: JSON.stringify({
          to: fallbackTo,
          from: params.from?.trim() || 'tester@heyflatimo.local',
          subject: params.subject?.trim() || 'Test Webhook Email Masuk',
          text: params.text || 'Kode verifikasi Anda adalah 849201.',
        }),
      };
    } else if (endpointId === 'webhook_telegram') {
      requestUrl = `/api/webhook/telegram`;
      headers['Content-Type'] = 'application/json';
      const numericChatId = Number(params.chatId) || 0;
      fetchInit = {
        method: 'POST',
        headers,
        body: JSON.stringify({
          update_id: Date.now(),
          message: {
            message_id: Math.floor(Date.now() / 1000),
            from: { id: numericChatId, is_bot: false, first_name: 'AdminTester' },
            chat: { id: numericChatId, type: 'private' },
            date: Math.floor(Date.now() / 1000),
            text: params.text?.trim() || '/start',
          },
        }),
      };
    }

    setExpandedEndpoints((prev) => {
      const next = new Set(prev);
      next.add(endpointId);
      return next;
    });

    setEndpointRunningId(endpointId);
    const startMs = performance.now();
    try {
      const res = await fetch(requestUrl, fetchInit);
      const latencyMs = Math.max(1, Math.round(performance.now() - startMs));
      let parsedBody: any = null;
      const rawText = await res.text();
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        parsedBody = { raw: rawText };
      }

      setEndpointPlayResults((prev) => ({
        ...prev,
        [endpointId]: {
          statusCode: res.status,
          ok: res.ok,
          latencyMs,
          requestUrl: `${origin}${requestUrl}`,
          body: parsedBody,
          executedAt: new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
          }),
        },
      }));

      // Auto-sync email & message ID to other playable cards so testing flow is seamless
      if (res.ok && parsedBody?.email && typeof parsedBody.email === 'string') {
        const genEmail = parsedBody.email;
        setEndpointPlayParams((prev) => ({
          ...prev,
          inbox: { ...prev.inbox, email: genEmail },
          otp: { ...prev.otp, email: genEmail },
          links: { ...prev.links, email: genEmail },
          webhook_email: { ...prev.webhook_email, to: prev.webhook_email?.to || genEmail },
        }));
      }
      if (res.ok && Array.isArray(parsedBody?.messages) && parsedBody.messages[0]?.id) {
        const firstMsgId = String(parsedBody.messages[0].id);
        setEndpointPlayParams((prev) => ({
          ...prev,
          message_detail: { ...prev.message_detail, id: firstMsgId },
        }));
      }

      if (res.ok) {
        playSound('success');
      } else {
        playSound('error');
      }
    } catch (err: any) {
      const latencyMs = Math.max(1, Math.round(performance.now() - startMs));
      playSound('error');
      setEndpointPlayResults((prev) => ({
        ...prev,
        [endpointId]: {
          statusCode: 0,
          ok: false,
          latencyMs,
          requestUrl: `${origin}${requestUrl}`,
          body: { error: err?.message || 'Network failure saat memanggil endpoint' },
          executedAt: new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
          }),
        },
      }));
    } finally {
      setEndpointRunningId(null);
    }
  };

  const handleSaveAccess = async (e?: React.FormEvent, enabledOverride?: boolean) => {
    e?.preventDefault();
    const targetEnabled = enabledOverride !== undefined ? enabledOverride : accessEnabled;
    const trimmedKey = accessKeyInput.trim();
    const trimmedMsg = accessMessageInput.trim();
    setIsSavingAccess(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          section: 'access',
          data: {
            enabled: targetEnabled,
            key: trimmedKey,
            message: trimmedMsg,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        setSavedSettingsSnapshot((prev) =>
          prev
            ? {
                ...prev,
                access: { enabled: targetEnabled, key: trimmedKey, message: trimmedMsg },
              }
            : prev
        );
        showToast('Pengaturan Kode Akses TMail berhasil disimpan!', 'success');
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menyimpan pengaturan kode akses', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Koneksi gagal saat menyimpan akses', 'error');
    } finally {
      setIsSavingAccess(false);
    }
  };

  const handleSaveAnnouncement = async (e?: React.FormEvent, enabledOverride?: boolean) => {
    e?.preventDefault();
    const targetEnabled = enabledOverride !== undefined ? enabledOverride : announcementEnabled;
    const trimmedTag = announcementTagInput.trim();
    const trimmedTitle = announcementTitleInput.trim();
    const trimmedContent = announcementContentInput.trim();
    const trimmedBtnText = announcementButtonTextInput.trim();
    const trimmedBtnLink = announcementButtonLinkInput.trim();
    setIsSavingAnnouncement(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          section: 'announcement',
          data: {
            enabled: targetEnabled,
            tag: trimmedTag,
            title: trimmedTitle,
            content: trimmedContent,
            displayMode: announcementDisplayModeInput,
            buttonEnabled: announcementButtonEnabled,
            buttonText: trimmedBtnText,
            buttonLink: trimmedBtnLink,
          },
          announcement: {
            enabled: targetEnabled,
            tag: trimmedTag,
            title: trimmedTitle,
            content: trimmedContent,
            displayMode: announcementDisplayModeInput,
            buttonEnabled: announcementButtonEnabled,
            buttonText: trimmedBtnText,
            buttonLink: trimmedBtnLink,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        setSavedSettingsSnapshot((prev) =>
          prev
            ? {
                ...prev,
                announcement: {
                  enabled: targetEnabled,
                  tag: trimmedTag,
                  title: trimmedTitle,
                  content: trimmedContent,
                  displayMode: announcementDisplayModeInput,
                  buttonEnabled: announcementButtonEnabled,
                  buttonText: trimmedBtnText,
                  buttonLink: trimmedBtnLink,
                },
              }
            : prev
        );
        showToast('Pengaturan Pengumuman Pop-Up berhasil disimpan!', 'success');
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menyimpan pengumuman', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Koneksi gagal saat menyimpan pengumuman', 'error');
    } finally {
      setIsSavingAnnouncement(false);
    }
  };

  const handleSaveTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingTelegram(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          section: 'telegram',
          telegram: {
            enabled: telegramEnabled,
            botToken: telegramBotTokenInput.trim(),
            adminId: telegramAdminIdInput.trim(),
            apiBaseUrl: telegramApiBaseUrlInput.trim() || undefined,
            alertOnLoginLock: telegramAlertLoginLock,
            alertOnDbHigh: telegramAlertDbHigh,
            dbAlertThresholdPercent: telegramAlertDbThreshold,
          },
          data: {
            enabled: telegramEnabled,
            botToken: telegramBotTokenInput.trim(),
            adminId: telegramAdminIdInput.trim(),
            apiBaseUrl: telegramApiBaseUrlInput.trim() || undefined,
            alertOnLoginLock: telegramAlertLoginLock,
            alertOnDbHigh: telegramAlertDbHigh,
            dbAlertThresholdPercent: telegramAlertDbThreshold,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        showToast('Pengaturan Bot & Alert Telegram berhasil disimpan!', 'success');
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menyimpan pengaturan telegram', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Koneksi gagal saat menyimpan pengaturan bot', 'error');
    } finally {
      setIsSavingTelegram(false);
    }
  };

  const handleTestTelegramAlert = async () => {
    if (!telegramBotTokenInput.trim()) {
      playSound('error');
      showToast('Masukkan Bot Token Telegram terlebih dahulu.', 'error');
      return;
    }
    if (!telegramAdminIdInput.trim()) {
      playSound('pop');
      showToast('ID Admin Telegram masih kosong — isi ID Admin nanti jika ingin mengetes kirim alert.', 'info');
      return;
    }
    setIsTestingTelegramAlert(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          telegramAction: 'test_alert',
          botToken: telegramBotTokenInput.trim(),
          adminId: telegramAdminIdInput.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        showToast(data.message || 'Pesan tes alert terkirim ke Telegram Admin!', 'success');
      } else {
        playSound('error');
        showToast(data.error || 'Gagal mengirim tes alert Telegram', 'error');
      }
    } catch {
      playSound('error');
      showToast('Gagal menghubungi server Telegram', 'error');
    } finally {
      setIsTestingTelegramAlert(false);
    }
  };

  const toDatetimeLocalValue = (iso: string | null | undefined): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const getKeyLimitDraft = (k: ApiKeyItem): { expiresAt: string; dailyLimit: string } => {
    if (keyLimitDrafts[k.id]) return keyLimitDrafts[k.id];
    return {
      expiresAt: toDatetimeLocalValue(k.expiresAt),
      dailyLimit: typeof k.dailyLimit === 'number' && k.dailyLimit > 0 ? String(k.dailyLimit) : '',
    };
  };

  const setKeyLimitDraftField = (k: ApiKeyItem, field: 'expiresAt' | 'dailyLimit', value: string) => {
    const current = getKeyLimitDraft(k);
    setKeyLimitDrafts((prev) => ({
      ...prev,
      [k.id]: {
        ...current,
        [field]: value,
      },
    }));
  };

  const handleSaveKeyLimits = async (k: ApiKeyItem, override?: { expiresAt?: string; dailyLimit?: string }) => {
    const draft = override ? { ...getKeyLimitDraft(k), ...override } : getKeyLimitDraft(k);
    setSavingLimitKeyId(k.id);
    try {
      const payloadExpiresAt = draft.expiresAt.trim() ? new Date(draft.expiresAt).toISOString() : null;
      const numericLimit = Number(draft.dailyLimit.trim());
      const payloadDailyLimit =
        !draft.dailyLimit.trim() || isNaN(numericLimit) || numericLimit <= 0
          ? null
          : Math.floor(numericLimit);

      const res = await fetch(`/api/admin/apikeys/${k.id}`, {
        method: 'PATCH',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          expiresAt: payloadExpiresAt,
          dailyLimit: payloadDailyLimit,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        await fetchApiKeys();
        showToast(`Limit & masa aktif untuk "${k.name}" berhasil diperbarui!`, 'success');
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menyimpan limit API Key', 'error');
      }
    } catch {
      playSound('error');
      showToast('Koneksi gagal saat menyimpan limit API Key', 'error');
    } finally {
      setSavingLimitKeyId(null);
    }
  };

  const handleSaveHeroHeader = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmedBadge = heroBadgeInput.trim();
    const trimmedPrefix = heroTitlePrefixInput.trim();
    const trimmedHighlight = heroTitleHighlightInput.trim();
    const trimmedSubtitle = heroSubtitleInput.trim();
    setIsSavingHeroHeader(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          section: 'heroHeader',
          data: {
            badgeText: trimmedBadge,
            titlePrefix: trimmedPrefix,
            titleHighlight: trimmedHighlight,
            subtitle: trimmedSubtitle,
          },
          heroHeader: {
            badgeText: trimmedBadge,
            titlePrefix: trimmedPrefix,
            titleHighlight: trimmedHighlight,
            subtitle: trimmedSubtitle,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        setSavedSettingsSnapshot((prev) =>
          prev
            ? {
                ...prev,
                hero: {
                  badgeText: trimmedBadge,
                  titlePrefix: trimmedPrefix,
                  titleHighlight: trimmedHighlight,
                  subtitle: trimmedSubtitle,
                },
              }
            : prev
        );
        showToast('Pengaturan Banner & Header Web berhasil disimpan!', 'success');
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menyimpan pengaturan header', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Koneksi gagal saat menyimpan pengaturan header', 'error');
    } finally {
      setIsSavingHeroHeader(false);
    }
  };

  const handleResetHeroHeader = () => {
    playSound('click');
    setHeroBadgeInput('DISPOSABLE INBOX SYSTEM');
    setHeroTitlePrefixInput('TEMPORARY');
    setHeroTitleHighlightInput('INBOX');
    setHeroSubtitleInput('Terima kode OTP & verifikasi instan. Otomatis terhapus, aman & tanpa data pribadi.');
    showToast('Teks header direset ke bawaan sistem.', 'info');
  };

  const handleSaveWelcomeScreen = async (
    e?: React.FormEvent,
    enabledOverride?: boolean,
    displayModeOverride?: 'once_per_session' | 'once_per_device'
  ) => {
    e?.preventDefault();
    const targetEnabled = enabledOverride !== undefined ? enabledOverride : welcomeEnabled;
    const targetDisplayMode = displayModeOverride !== undefined ? displayModeOverride : welcomeDisplayModeInput;
    setIsSavingWelcomeScreen(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          section: 'welcomeScreen',
          data: {
            enabled: targetEnabled,
            displayMode: targetDisplayMode,
          },
          welcomeScreen: {
            enabled: targetEnabled,
            displayMode: targetDisplayMode,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('tmail_welcome_enabled', targetEnabled ? 'true' : 'false');
            localStorage.setItem('tmail_welcome_mode', targetDisplayMode);
          } catch {}
        }
        setSavedSettingsSnapshot((prev) =>
          prev
            ? {
                ...prev,
                welcome: { enabled: targetEnabled, displayMode: targetDisplayMode },
              }
            : prev
        );
        showToast(
          targetEnabled
            ? 'Loading Screen Welcome berhasil diaktifkan (ON)!'
            : 'Loading Screen Welcome berhasil dinonaktifkan (OFF)!',
          'success'
        );
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menyimpan pengaturan welcome screen', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Koneksi gagal saat menyimpan pengaturan welcome screen', 'error');
    } finally {
      setIsSavingWelcomeScreen(false);
    }
  };

  const handleSaveCharacters = async (e?: React.FormEvent, enabledOverride?: boolean) => {
    e?.preventDefault();
    const targetEnabled = enabledOverride !== undefined ? enabledOverride : charactersEnabled;
    setIsSavingCharacters(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          section: 'characters',
          data: {
            enabled: targetEnabled,
          },
          characters: {
            enabled: targetEnabled,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        setSavedSettingsSnapshot((prev) =>
          prev
            ? {
                ...prev,
                characters: { enabled: targetEnabled },
              }
            : prev
        );
        showToast(
          targetEnabled
            ? 'Karakter & Arena Web berhasil diaktifkan (ON)!'
            : 'Karakter & Arena Web berhasil dinonaktifkan (OFF)!',
          'success'
        );
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menyimpan pengaturan karakter', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Koneksi gagal saat menyimpan pengaturan karakter', 'error');
    } finally {
      setIsSavingCharacters(false);
    }
  };

  const handleTestTelegramConnection = async () => {
    playSound('click');
    setIsTestingTelegram(true);
    setTelegramTestResult(null);
    try {
      const res = await fetch('/api/webhook/telegram?action=test', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({ botToken: telegramBotTokenInput.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        setTelegramTestResult({
          success: true,
          botName: data.botName,
          username: data.username,
        });
        showToast(`Bot Telegram Terhubung: @${data.username}`, 'success');
      } else {
        playSound('error');
        setTelegramTestResult({
          success: false,
          error: data.error || 'Gagal memverifikasi token Bot Telegram',
        });
        showToast('Token Bot Telegram tidak valid atau gagal terhubung!', 'error');
      }
    } catch (err: any) {
      playSound('error');
      setTelegramTestResult({
        success: false,
        error: err.message || 'Koneksi ke server Telegram gagal',
      });
    } finally {
      setIsTestingTelegram(false);
    }
  };

  const handleSetWebhook = async () => {
    playSound('click');
    setIsSettingWebhook(true);
    try {
      const res = await fetch('/api/webhook/telegram?action=set-webhook', {
        method: 'POST',
        headers: getAdminHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        showToast('Webhook Telegram berhasil didaftarkan!', 'success');
        if (data.webhookInfo) setTelegramWebhookInfo(data.webhookInfo);
      } else {
        playSound('error');
        showToast(data.error || 'Gagal mendaftarkan webhook', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Gagal mendaftarkan webhook Telegram', 'error');
    } finally {
      setIsSettingWebhook(false);
    }
  };

  const handleDeleteWebhook = async () => {
    playSound('delete');
    setIsDeletingWebhook(true);
    try {
      const res = await fetch('/api/webhook/telegram?action=delete-webhook', {
        method: 'POST',
        headers: getAdminHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        showToast('Webhook Telegram berhasil dihapus!', 'info');
        setTelegramWebhookInfo(null);
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menghapus webhook', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Gagal menghapus webhook Telegram', 'error');
    } finally {
      setIsDeletingWebhook(false);
    }
  };

  const handleCleanExpired = async () => {
    playSound('click');
    setIsCleaningExpired(true);
    try {
      const res = await fetch('/api/admin/cleanup', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({ action: 'clean_expired' }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        showToast(`Pembersihan selesai! ${data.deletedCount || 0} pesan kedaluwarsa dihapus.`, 'success');
        fetchCleanupStats();
        fetchStats();
      } else {
        playSound('error');
        showToast(data.error || 'Gagal membersihkan pesan', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Gagal membersihkan pesan', 'error');
    } finally {
      setIsCleaningExpired(false);
    }
  };

  const handleCleanAll = async () => {
    setIsCleaningAll(true);
    try {
      const res = await fetch('/api/admin/cleanup', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({ action: 'clean_all' }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('delete');
        showToast(`Seluruh database pesan (${data.deletedCount || 0} pesan) telah dimusnahkan!`, 'success');
        setShowCleanAllModal(false);
        fetchCleanupStats();
        fetchStats();
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menghapus seluruh pesan', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Gagal menghapus seluruh pesan', 'error');
    } finally {
      setIsCleaningAll(false);
    }
  };

  const handleAddDomainSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newDomainInput.trim().toLowerCase().replace(/^@+/, '');
    if (!clean) return;
    setDomainToAdd(clean);
  };

  const handleConfirmAddDomain = async () => {
    if (!domainToAdd) return;
    setIsAddingDomain(true);
    try {
      const res = await fetch('/api/admin/domains', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({ domain: domainToAdd, isVip: isNewDomainVip }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        setNewDomainInput('');
        setIsNewDomainVip(false);
        setDomainToAdd(null);
        if (Array.isArray(data.domains)) {
          setDomains(normalizeAdminDomains(data.domains));
        } else {
          fetchDomains();
        }
        showToast(`Domain @${domainToAdd} berhasil ditambahkan!`, 'success');
        setDomainNotice({ type: 'success', message: `Domain @${domainToAdd} berhasil ditambahkan dan siap digunakan.` });
      } else {
        playSound('error');
        const errorText = data.error || 'Gagal menambahkan domain';
        showToast(errorText, 'error');
        setDomainNotice({ type: 'error', message: errorText });
      }
    } catch (err: any) {
      playSound('error');
      showToast('Gagal menambahkan domain', 'error');
      setDomainNotice({ type: 'error', message: 'Koneksi ke database gagal saat menambahkan domain.' });
    } finally {
      setIsAddingDomain(false);
    }
  };

  const handleConfirmToggleVip = async () => {
    if (!domainToToggleVip) return;
    setIsTogglingVip(true);
    try {
      const res = await fetch('/api/admin/domains', {
        method: 'PATCH',
        headers: getAdminHeaders(),
        body: JSON.stringify({ domain: domainToToggleVip.domain, isVip: domainToToggleVip.isVip }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('success');
        if (Array.isArray(data.domains)) {
          setDomains(normalizeAdminDomains(data.domains));
        } else {
          fetchDomains();
        }
        const successMsg = `Status @${domainToToggleVip.domain} diubah ke ${domainToToggleVip.isVip ? 'VIP' : 'FREE'}!`;
        showToast(successMsg, 'success');
        setDomainNotice({ type: 'success', message: successMsg });
        setDomainToToggleVip(null);
      } else {
        playSound('error');
        showToast(data.error || 'Gagal mengubah status VIP domain', 'error');
      }
    } catch (err) {
      playSound('error');
      showToast('Gagal mengubah status VIP domain', 'error');
    } finally {
      setIsTogglingVip(false);
    }
  };

  const handleDeleteClick = (dom: string) => {
    playSound('pop');
    setDomainToDelete(dom);
  };

  const handleConfirmDeleteDomain = async () => {
    if (!domainToDelete) return;
    const target = domainToDelete;
    setDomainToDelete(null);
    try {
      const res = await fetch(`/api/admin/domains?domain=${encodeURIComponent(target)}`, {
        method: 'DELETE',
        headers: getAdminHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        playSound('delete');
        if (Array.isArray(data.domains)) {
          setDomains(normalizeAdminDomains(data.domains));
        } else {
          fetchDomains();
        }
        showToast(`Domain @${target} berhasil dihapus!`, 'success');
        setDomainNotice({ type: 'success', message: `Domain @${target} telah berhasil dihapus dari sistem.` });
      } else {
        playSound('error');
        showToast(data.error || 'Gagal menghapus domain', 'error');
        setDomainNotice({ type: 'error', message: data.error || 'Gagal menghapus domain' });
      }
    } catch (err: any) {
      playSound('error');
      showToast('Gagal menghapus domain', 'error');
      setDomainNotice({ type: 'error', message: 'Koneksi ke database gagal saat menghapus domain.' });
    }
  };

  const handleCheckDomainDns = async (dom: string, silent = false) => {
    const cleanDom = dom.trim().toLowerCase();
    if (!cleanDom) return null;
    if (!silent) playSound('click');
    setCheckingDnsDomains((prev) => ({ ...prev, [cleanDom]: true }));
    try {
      const res = await fetch(`/api/admin/domains/dns?domain=${encodeURIComponent(cleanDom)}`, {
        headers: getAdminHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDnsCheckResults((prev) => ({ ...prev, [cleanDom]: data }));
        if (!silent) {
          if (data.status === 'ready') {
            playSound('success');
            showToast(`@${cleanDom}: MX Aktif & siap menerima email`, 'success');
          } else {
            playSound('error');
            showToast(`@${cleanDom}: ${data.summary}`, 'error');
          }
        }
        return data;
      } else {
        if (!silent) {
          playSound('error');
          showToast(data.error || `Gagal cek DNS @${cleanDom}`, 'error');
        }
        return null;
      }
    } catch {
      if (!silent) {
        playSound('error');
        showToast(`Koneksi gagal saat mengecek DNS @${cleanDom}`, 'error');
      }
      return null;
    } finally {
      setCheckingDnsDomains((prev) => ({ ...prev, [cleanDom]: false }));
    }
  };

  const handleCheckAllDomainsDns = async () => {
    if (domains.length === 0 || isCheckingAllDns) return;
    playSound('click');
    setIsCheckingAllDns(true);
    try {
      const results = await Promise.all(
        domains.map((d) => {
          const dom = typeof d === 'string' ? d : d.domain;
          return handleCheckDomainDns(dom, true);
        })
      );
      const validResults = results.filter(Boolean);
      const readyCount = validResults.filter((r) => r.status === 'ready').length;
      const issueCount = validResults.length - readyCount;
      if (issueCount === 0 && readyCount > 0) {
        playSound('success');
        showToast(`Semua ${readyCount} domain punya MX record aktif!`, 'success');
      } else {
        showToast(`Cek DNS selesai: ${readyCount} MX aktif, ${issueCount} perlu dicek.`, 'info');
      }
    } finally {
      setIsCheckingAllDns(false);
    }
  };

  const safeKey = selectedApiKey || (apiKeys.length > 0 ? apiKeys[0].key : apiKey);

  const runTest = async (endpoint: string, params: string = '') => {
    playSound('click');
    setIsTesting(true);
    setTestResult('Memproses request...');
    try {
      const fullUrl = `${origin}/api/v1/${endpoint}${params ? '?' + params : ''}`;
      const res = await fetch(fullUrl, {
        headers: { 'x-api-key': safeKey },
      });
      const data = await res.json();
      setTestResult(data);
      if (data.error || !res.ok) playSound('error');
      else playSound('success');
      if (data.email && !testEmail) setTestEmail(data.email);
    } catch (err: any) {
      playSound('error');
      setTestResult({ error: err.message });
    } finally {
      setIsTesting(false);
    }
  };

  const codeSnippets = {
    python: `# Contoh Bot Python: Integrasi HeyFlatimo TMail API
import requests
import time

BASE_URL = "` + origin + `"
API_KEY = "` + safeKey + `"
HEADERS = {"x-api-key": API_KEY}

# 1. Generate Email Baru
gen_res = requests.get(f"{BASE_URL}/api/v1/generate", headers=HEADERS).json()
email = gen_res["email"]
print(f"[+] Email Terdaftar: {email}")

# 2. Tunggu dan Ekstrak OTP Otomatis
print("[*] Menunggu kode OTP masuk...")
for _ in range(12):  # Polling hingga 60 detik
    time.sleep(5)
    otp_res = requests.get(f"{BASE_URL}/api/v1/otp?email={email}", headers=HEADERS).json()
    if otp_res.get("found"):
        print(f"[SUCCESS] Kode OTP Ditemukan: {otp_res['otp']}")
        print(f"[+] Dari: {otp_res['sender']} | Subjek: {otp_res['subject']}")
        break
`,
    node: `// Contoh Bot Node.js / JavaScript (Axios / Fetch)
const axios = require('axios');

const BASE_URL = '` + origin + `';
const API_KEY = '` + safeKey + `';
const headers = { 'x-api-key': API_KEY };

async function runBot() {
  // 1. Buat Email Baru
  const { data: gen } = await axios.get(\`\${BASE_URL}/api/v1/generate\`, { headers });
  console.log(\`[+] Email Baru: \${gen.email}\`);

  // 2. Tunggu dan Ekstrak OTP Otomatis
  console.log('[*] Menunggu OTP...');
  for (let i = 0; i < 12; i++) {
    await new Promise(r => setTimeout(r, 5000));
    const { data: otpData } = await axios.get(\`\${BASE_URL}/api/v1/otp?email=\${gen.email}\`, { headers });
    if (otpData.found) {
      console.log(\`[SUCCESS] OTP Didapat: \${otpData.otp}\`);
      return otpData.otp;
    }
  }
}

runBot();`,
    curl: `# 1. Dapatkan Daftar Domain
curl -X GET "` + origin + `/api/v1/domains" -H "x-api-key: ` + safeKey + `"

# 2. Generate Email Baru
curl -X GET "` + origin + `/api/v1/generate" -H "x-api-key: ` + safeKey + `"

# 3. Baca Inbox Pesan
curl -X GET "` + origin + `/api/v1/inbox?email=user@domain.com" -H "x-api-key: ` + safeKey + `"

# 4. Auto-Extract OTP
curl -X GET "` + origin + `/api/v1/otp?email=user@domain.com" -H "x-api-key: ` + safeKey + `"

# 5. Auto-Extract Link Verifikasi
curl -X GET "` + origin + `/api/v1/links?email=user@domain.com" -H "x-api-key: ` + safeKey + `"`,
    php: `<?php
// Contoh Integrasi HeyFlatimo API di PHP
$baseUrl = "` + origin + `";
$apiKey = "` + safeKey + `";

function requestApi($endpoint, $apiKey) {
    $ch = curl_init($endpoint);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, ["x-api-key: $apiKey"]);
    $response = curl_exec($ch);
    curl_close($ch);
    return json_decode($response, true);
}

// 1. Generate Email
$gen = requestApi("$baseUrl/api/v1/generate", $apiKey);
$email = $gen['email'];
echo "Email: $email\\n";

// 2. Ekstrak OTP
$otpData = requestApi("$baseUrl/api/v1/otp?email=$email", $apiKey);
if (!empty($otpData['found'])) {
    echo "Kode OTP: " . $otpData['otp'] . "\\n";
}
?>`,
  };

  type NavMenuItem = {
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | null;
    count?: number;
  };

  const navMenuGroups: { title: string; items: NavMenuItem[] }[] = [
    {
      title: 'MONITORING & API',
      items: [
        { id: 'dashboard', label: 'Ringkasan Sistem', icon: Server, badge: 'KPI' },
        { id: 'domains', label: 'Kelola Domain', icon: Globe, count: domains.length },
        { id: 'cfworker', label: 'Cloudflare Email Worker', icon: Code2, badge: 'CF' },
        { id: 'apikeys', label: 'Multi-API Key & 1-Bot', icon: Key, count: apiKeys.length },
        { id: 'keylimits', label: 'Limit & Masa Aktif Key', icon: Timer, badge: 'QUOTA' },
        { id: 'endpoints', label: 'Dokumentasi REST API', icon: Code2, badge: '9 API' },
        { id: 'telegram', label: 'Bot Telegram & Tester', icon: Bot, badge: telegramEnabled ? 'ON' : 'OFF' },
      ],
    },
    {
      title: 'TAMPILAN WEB (UI)',
      items: [
        { id: 'hero', label: 'Kustom Banner & Header', icon: Sparkles, badge: 'UI' },
        { id: 'welcome', label: 'Welcome Loading Screen', icon: Power, badge: welcomeEnabled ? 'ON' : 'OFF' },
        { id: 'characters', label: 'Karakter & Arena Web', icon: Crown, badge: charactersEnabled ? 'ON' : 'OFF' },
        { id: 'announcement', label: 'Pop-Up Broadcast', icon: Megaphone, badge: announcementEnabled ? 'ON' : 'OFF' },
      ],
    },
    {
      title: 'KEAMANAN & DATA',
      items: [
        { id: 'access', label: 'Kode Akses TMail', icon: Lock, badge: accessEnabled ? 'ON' : 'OFF' },
        { id: 'credentials', label: 'Kredensial Admin', icon: User, badge: null },
        { id: 'cleaner', label: 'Database Cleaner', icon: Database, badge: '72 Jam' },
      ],
    },
  ];

  const getAdminBadgeClass = (badge: string): string => {
    const upper = badge.toUpperCase();
    if (upper === 'ON') {
      return 'bg-[#00c853] text-white';
    }
    if (upper === 'OFF') {
      return 'bg-[#ff003c] text-white';
    }
    if (upper === 'UI') {
      return 'bg-[#ec4899] text-white';
    }
    if (upper === 'KPI') {
      return 'bg-[#8b5cf6] text-white';
    }
    if (upper.includes('API')) {
      return 'bg-[#0055ff] text-white';
    }
    if (upper.includes('JAM') || upper === 'CF') {
      return 'bg-[#f97316] text-white';
    }
    if (upper === 'QUOTA') {
      return 'bg-[#7c3aed] text-white';
    }
    return 'bg-white dark:bg-zinc-900 text-black dark:text-white';
  };

  const activeNavMeta =
    navMenuGroups
      .flatMap((group) => group.items.map((item) => ({ ...item, groupTitle: group.title })))
      .find((item) => item.id === activeSection) || {
      id: 'dashboard' as AdminSection,
      label: 'Ringkasan Sistem',
      groupTitle: 'MONITORING & API',
    };

  // Computed Filtered Bot Logs (Instant Client-Side Filtering & Search)
  const filteredBotLogs = botLogs.filter((log) => {
    if (logsFilter !== 'all') {
      if (logsFilter === 'generate') {
        if (log.action !== 'generate') return false;
      } else if (logsFilter === 'otp') {
        const hasOtp = Boolean(log.otp) || log.action === 'otp';
        if (!hasOtp) return false;
      } else if (logsFilter === 'links') {
        const hasLink = Boolean(log.link) || log.action === 'links';
        if (!hasLink) return false;
      } else if (logsFilter === 'inbox') {
        const isInbox = ['inbox', 'email_in', 'message_detail', 'delete_inbox'].includes(log.action);
        if (!isInbox) return false;
      } else if (logsFilter === 'error') {
        const isErr =
          log.status === 'error' ||
          log.status === 'blocked' ||
          log.action === 'auth_error' ||
          log.statusCode >= 400;
        if (!isErr) return false;
      }
    }

    if (logsSearch.trim()) {
      const q = logsSearch.toLowerCase().trim();
      const match =
        (log.email && log.email.toLowerCase().includes(q)) ||
        (log.keyName && log.keyName.toLowerCase().includes(q)) ||
        (log.ip && log.ip.toLowerCase().includes(q)) ||
        (log.otp && log.otp.toLowerCase().includes(q)) ||
        (log.link && log.link.toLowerCase().includes(q)) ||
        (log.message && log.message.toLowerCase().includes(q)) ||
        (log.action && log.action.toLowerCase().includes(q));
      if (!match) return false;
    }

    return true;
  });

  return (
    <div className="min-h-screen bg-transparent flex flex-col selection:bg-[var(--color-blue)] selection:text-white max-w-full overflow-x-clip">
      <Toast message={toastMsg} type={toastType} onClose={() => setToastMsg(null)} />

      {!isLoggedIn ? (
        /* LOGIN FORM */
        <div className="min-h-screen flex flex-col justify-center items-center p-3 xs:p-4 sm:p-6 w-full max-w-full">
          <div className="max-w-md w-full my-4 sm:my-8">
            <div className="brutal-card p-4 xs:p-6 sm:p-8 bg-[var(--card-bg)] relative shadow-[5px_5px_0px_var(--shadow-color)] sm:shadow-[7px_7px_0px_var(--shadow-color)]">
              {/* Top-Right Close Button */}
              <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10">
                <Link
                  href="/"
                  onClick={() => playSound('click')}
                  className="brutal-btn w-7 h-7 xs:w-8 xs:h-8 bg-[var(--color-red)] text-white hover:bg-rose-600 border-2 border-[var(--border-color)] flex items-center justify-center shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer p-0 transition-transform active:translate-x-[1px] active:translate-y-[1px]"
                  title="Tutup & Kembali ke Beranda"
                  aria-label="Tutup"
                >
                  <X className="w-3.5 h-3.5 xs:w-4 xs:h-4 text-white" />
                </Link>
              </div>

              <div className="text-center mb-5 sm:mb-6">
                <div className="w-12 h-12 xs:w-14 xs:h-14 bg-[var(--color-blue)] border-[2.5px] sm:border-[3px] border-[var(--border-color)] flex items-center justify-center mx-auto mb-2.5 sm:mb-3 shadow-[3px_3px_0px_var(--shadow-color)] sm:shadow-[4px_4px_0px_var(--shadow-color)] motion-float">
                  <Shield className="w-6 h-6 xs:w-7 xs:h-7 text-[var(--color-yellow)]" />
                </div>
                <h1 className="font-heading font-black text-xl xs:text-2xl uppercase tracking-tight text-[var(--text-main)]">
                  ADMIN LOGIN
                </h1>
                <p className="font-mono-custom text-[11px] xs:text-xs text-[var(--text-muted)] mt-1">
                  Masuk untuk mengelola Domain, API Key & Bot Integration.
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-3.5 sm:space-y-4">
                <div>
                  <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                    Username:
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan Username Admin"
                      autoComplete="off"
                      className="brutal-input w-full pl-9 pr-3 py-2.5 sm:py-3 text-xs sm:text-sm font-mono-custom font-bold"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                    Password:
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan Password Admin"
                      autoComplete="current-password"
                      className="brutal-input w-full pl-9 pr-3 py-2.5 sm:py-3 text-xs sm:text-sm font-mono-custom font-bold"
                      required
                    />
                  </div>
                </div>

                {turnstileRequired && (
                  <div className="p-2.5 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)] flex flex-col items-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)]">
                    <div className="w-full flex items-center justify-between text-[10px] font-mono-custom font-black uppercase text-[var(--text-muted)]">
                      <span className="flex items-center gap-1 text-[var(--color-blue)]">
                        <Shield className="w-3 h-3" />
                        <span>VERIFIKASI CLOUDFLARE</span>
                      </span>
                      <span className={turnstileToken ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                        {turnstileToken ? 'TERVERIFIKASI' : 'WAJIB CENTANG'}
                      </span>
                    </div>
                    <div ref={turnstileContainerRef} className="min-h-[65px] flex items-center justify-center max-w-full overflow-x-auto" />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || (turnstileRequired && !turnstileToken)}
                  className="brutal-btn bg-[var(--color-blue)] text-white hover:bg-sky-600 w-full py-3 sm:py-3.5 text-xs sm:text-sm font-black flex items-center justify-center gap-2 mt-2 cursor-pointer shadow-[3px_3px_0px_var(--shadow-color)] disabled:opacity-60"
                >
                  <Key className="w-4 h-4" />
                  <span>{loading ? 'MEMVERIFIKASI...' : 'MASUK KE ADMIN'}</span>
                </button>

                {!isLoadingTurnstileConfig && !turnstileRequired && (
                  <p className="text-[10px] font-mono-custom text-center text-[var(--text-muted)] pt-0.5">
                    Cloudflare Turnstile CAPTCHA: Nonaktif (dapat diaktifkan di menu Kredensial)
                  </p>
                )}
              </form>

              <div className="mt-5 text-center">
                <Link
                  href="/"
                  className="text-xs font-mono-custom font-bold text-[var(--color-blue)] hover:underline inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali ke Beranda</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* OPTION 2: SIDEBAR LAYOUT */
        <div className="flex flex-col lg:flex-row min-h-screen w-full max-w-full">
          {/* MOBILE TOP NAVBAR (< lg) */}
          <header className="lg:hidden border-b-[3px] border-[var(--border-color)] bg-[var(--card-bg)] sticky top-0 z-40 shadow-[0px_3px_0px_var(--shadow-color)] w-full max-w-full overflow-hidden">
            <div className="px-2.5 xs:px-4 py-2 flex justify-between items-center gap-2 w-full min-w-0">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <div className="w-7 h-7 bg-[var(--color-blue)] border-2 border-[var(--border-color)] flex items-center justify-center shadow-[1.5px_1.5px_0px_var(--shadow-color)] flex-shrink-0">
                  <Zap className="w-3.5 h-3.5 text-[var(--color-yellow)] fill-[var(--color-yellow)]" />
                </div>
                <span className="font-heading font-black text-sm uppercase truncate">
                  HeyFlatimo
                </span>
                <span className="bg-[var(--color-yellow)] text-black text-[7px] font-mono-custom font-black px-1 py-0.2 border border-[var(--border-color)] uppercase flex-shrink-0">
                  ADMIN
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="brutal-btn w-7 h-7 bg-[var(--color-yellow)] dark:bg-zinc-800 text-black dark:text-[var(--color-yellow)] border-2 border-[var(--border-color)] flex items-center justify-center shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer p-0"
                  title="Ganti Tema Gelap / Terang"
                  aria-label="Toggle Dark Mode"
                >
                  {isDark ? (
                    <Sun className="w-3.5 h-3.5 text-[var(--color-yellow)] fill-[var(--color-yellow)]" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-black" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playSound('click');
                    setIsMobileMenuOpen(true);
                  }}
                  className="brutal-btn bg-[var(--color-blue)] text-white px-2.5 py-1.5 text-xs font-black flex items-center gap-1.5 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                >
                  <Menu className="w-4 h-4" />
                  <span className="text-[10px] font-mono-custom uppercase">MENU</span>
                </button>
              </div>
            </div>
          </header>

          {/* MOBILE DRAWER MODAL */}
          {isMobileMenuOpen && (
            <div className="fixed inset-0 z-50 flex justify-start bg-black/60 backdrop-blur-sm lg:hidden w-screen max-w-full">
              <div className="w-4/5 max-w-xs bg-[var(--card-bg)] h-full border-r-[3.5px] border-[var(--border-color)] shadow-[6px_0px_0px_var(--shadow-color)] p-4 flex flex-col justify-between overflow-y-auto min-w-0">
                <div className="space-y-4">
                  {/* Drawer Header */}
                  <div className="flex items-center justify-between pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 bg-[var(--color-blue)] border-2 border-[var(--border-color)] flex items-center justify-center shadow-[1.5px_1.5px_0px_var(--shadow-color)] flex-shrink-0">
                        <Shield className="w-4 h-4 text-[var(--color-yellow)]" />
                      </div>
                      <span className="font-heading font-black text-sm uppercase">MENU NAVIGASI</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playSound('click');
                        setIsMobileMenuOpen(false);
                      }}
                      className="p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-[var(--border-color)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Grouped Menu items */}
                  <nav className="space-y-3">
                    {navMenuGroups.map((group) => (
                      <div key={group.title} className="space-y-1">
                        <div className="text-[10px] font-mono-custom font-black uppercase text-[var(--text-muted)] px-1 pt-1">
                          {group.title}
                        </div>
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const isActive = activeSection === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                playSound('click');
                                setActiveSection(item.id);
                                setIsMobileMenuOpen(false);
                              }}
                              className={`w-full text-left p-2.5 text-xs font-mono-custom font-bold flex items-center justify-between border-[2px] transition-all cursor-pointer ${
                                isActive
                                  ? 'bg-[var(--color-yellow)] text-black border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] font-black'
                                  : 'bg-transparent text-[var(--text-main)] border-transparent hover:border-[var(--border-color)] hover:bg-zinc-100 dark:hover:bg-zinc-800'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Icon className="w-4 h-4 flex-shrink-0" />
                                <span className="truncate">{item.label}</span>
                              </div>
                              {item.badge && (
                                <span
                                  className={`text-[9px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] flex-shrink-0 inline-flex items-center gap-1 ${getAdminBadgeClass(item.badge)}`}
                                >
                                  {(item.badge === 'ON' || item.badge === 'OFF') && (
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                                        item.badge === 'ON' ? 'bg-white' : 'bg-white/80'
                                      }`}
                                    />
                                  )}
                                  <span>{item.badge}</span>
                                </span>
                              )}
                              {typeof item.count === 'number' && (
                                <span className="text-[9px] font-mono-custom font-black px-1.5 py-0.2 bg-[var(--color-blue)] text-white border border-[var(--border-color)] flex-shrink-0">
                                  {item.count}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </nav>
                </div>

                {/* Drawer Footer Actions */}
                <div className="pt-4 border-t-2 border-dashed border-[var(--border-color)] space-y-2">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="brutal-btn bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-black dark:text-white w-full py-2 text-xs flex items-center justify-center gap-1.5 font-bold shadow-[2px_2px_0px_var(--shadow-color)] cursor-pointer"
                  >
                    {isDark ? (
                      <>
                        <Sun className="w-3.5 h-3.5 text-[var(--color-yellow)] fill-[var(--color-yellow)]" />
                        <span>TEMA: GELAP (DARK)</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-3.5 h-3.5 text-black" />
                        <span>TEMA: TERANG (LIGHT)</span>
                      </>
                    )}
                  </button>

                  <Link
                    href="/"
                    onClick={() => {
                      playSound('click');
                      sessionStorage.removeItem('heyflatimo_admin_logged');
                      setIsLoggedIn(false);
                    }}
                    className="brutal-btn bg-[var(--color-yellow)] text-black w-full py-2 text-xs flex items-center justify-center gap-1.5 font-bold shadow-[2px_2px_0px_var(--shadow-color)]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>KE BERANDA</span>
                  </Link>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="brutal-btn bg-[var(--color-red)] text-white w-full py-2 text-xs flex items-center justify-center gap-1.5 font-bold shadow-[2px_2px_0px_var(--shadow-color)]"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>LOGOUT</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* DESKTOP SIDEBAR (>= lg) */}
          <aside className="hidden lg:flex flex-col w-64 xl:w-72 bg-[var(--card-bg)] border-r-[3.5px] border-[var(--border-color)] h-screen lg:fixed lg:inset-y-0 lg:left-0 shadow-[4px_0px_0px_var(--shadow-color)] z-30 flex-shrink-0 justify-between select-none p-4 xl:p-5 overflow-y-auto">
            <div className="space-y-4 xl:space-y-5">
              {/* Brand Logo Header */}
              <Link
                href="/"
                onClick={() => {
                  playSound('click');
                  sessionStorage.removeItem('heyflatimo_admin_logged');
                  setIsLoggedIn(false);
                }}
                className="flex items-center gap-2.5 group cursor-pointer"
              >
                <div className="w-9 h-9 xl:w-10 xl:h-10 bg-[var(--color-blue)] border-[2.5px] border-[var(--border-color)] flex items-center justify-center shadow-[2.5px_2.5px_0px_var(--shadow-color)] group-hover:rotate-6 transition-transform flex-shrink-0">
                  <Zap className="w-5 h-5 text-[var(--color-yellow)] fill-[var(--color-yellow)]" />
                </div>
                <div>
                  <div className="flex items-center gap-1">
                    <span className="font-heading font-black text-lg xl:text-xl tracking-tight text-[var(--text-main)] uppercase">
                      HeyFlatimo
                    </span>
                    <span className="bg-[var(--color-yellow)] text-black text-[8px] font-mono-custom font-black px-1 py-0.2 border border-[var(--border-color)] uppercase">
                      ADMIN
                    </span>
                  </div>
                  <span className="text-[9px] font-mono-custom text-[var(--text-muted)] block -mt-0.5">
                    Control Center Pro
                  </span>
                </div>
              </Link>

              {/* Status Box */}
              <div className="p-2.5 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] space-y-1 text-xs font-mono-custom">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--text-muted)] font-bold">STATUS API:</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-black flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 motion-pulse-dot" />
                    ONLINE (V1)
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--text-muted)] font-bold">RETENSI:</span>
                  <span className="font-bold text-[var(--text-main)]">72 Jam (WIB)</span>
                </div>
              </div>

              {/* Grouped Navigation Menu Items */}
              <nav className="space-y-3">
                {navMenuGroups.map((group) => (
                  <div key={group.title} className="space-y-1">
                    <div className="text-[10px] font-mono-custom font-black uppercase text-[var(--text-muted)] px-1 pt-1">
                      {group.title}
                    </div>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            playSound('click');
                            setActiveSection(item.id);
                          }}
                          className={`w-full text-left p-2.5 xl:p-2.5 text-xs font-mono-custom font-bold flex items-center justify-between border-[2px] transition-all cursor-pointer ${
                            isActive
                              ? 'bg-[var(--color-yellow)] text-black border-[var(--border-color)] shadow-[2.5px_2.5px_0px_var(--shadow-color)] font-black translate-x-1'
                              : 'bg-transparent text-[var(--text-main)] border-transparent hover:border-[var(--border-color)] hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon className="w-4 h-4 flex-shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </div>
                          {item.badge && (
                            <span
                              className={`text-[9px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] flex-shrink-0 inline-flex items-center gap-1 ${getAdminBadgeClass(item.badge)}`}
                            >
                              {(item.badge === 'ON' || item.badge === 'OFF') && (
                                <span
                                  className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                                    item.badge === 'ON' ? 'bg-white' : 'bg-white/80'
                                  }`}
                                />
                              )}
                              <span>{item.badge}</span>
                            </span>
                          )}
                          {typeof item.count === 'number' && (
                            <span className="text-[9px] font-mono-custom font-black px-1.5 py-0.2 bg-[var(--color-blue)] text-white border border-[var(--border-color)] flex-shrink-0">
                              {item.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>
            </div>

            {/* Sidebar Footer Controls */}
            <div className="pt-4 border-t-2 border-dashed border-[var(--border-color)] space-y-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="brutal-btn bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-black dark:text-white w-full py-2 text-xs flex items-center justify-center gap-1.5 font-bold shadow-[2px_2px_0px_var(--shadow-color)] cursor-pointer"
              >
                {isDark ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-[var(--color-yellow)] fill-[var(--color-yellow)]" />
                    <span>TEMA: GELAP (DARK)</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-black" />
                    <span>TEMA: TERANG (LIGHT)</span>
                  </>
                )}
              </button>

              <Link
                href="/"
                onClick={() => {
                  playSound('click');
                  sessionStorage.removeItem('heyflatimo_admin_logged');
                  setIsLoggedIn(false);
                }}
                className="brutal-btn bg-[var(--color-yellow)] text-black w-full py-2 text-xs flex items-center justify-center gap-1.5 font-bold shadow-[2px_2px_0px_var(--shadow-color)]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>KEMBALI KE BERANDA</span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="brutal-btn bg-[var(--color-red)] text-white hover:bg-red-700 w-full py-2 text-xs flex items-center justify-center gap-1.5 font-bold shadow-[2px_2px_0px_var(--shadow-color)] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>LOGOUT ADMIN</span>
              </button>
            </div>
          </aside>

          {/* MAIN CONTENT AREA */}
          <div className="flex-1 min-w-0 lg:pl-64 xl:pl-72 w-full">
            <main className="p-3 xs:p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full overflow-x-clip">
            {/* TOP CONTEXT BAR (Breadcrumb + Lihat Web Tanpa Logout) */}
            <div className="brutal-card bg-[var(--card-bg)] px-3.5 py-2.5 sm:px-5 sm:py-3 mb-4 sm:mb-5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <span className="text-[10px] font-mono-custom font-black uppercase px-2 py-0.5 bg-zinc-100 dark:bg-zinc-800 border border-[var(--border-color)] text-[var(--text-muted)]">
                  {activeNavMeta.groupTitle}
                </span>
                <span className="text-xs sm:text-sm font-heading font-black uppercase text-[var(--color-blue)] truncate">
                  {activeNavMeta.label}
                </span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    playSound('click');
                    const next = !autoSaveAdminToggles;
                    setAutoSaveAdminToggles(next);
                    try {
                      localStorage.setItem('tmail_admin_autosave', next ? 'true' : 'false');
                    } catch {}
                    showToast(
                      next
                        ? 'Mode Auto-Save AKTIF: perubahan ON/OFF langsung tersimpan.'
                        : 'Mode Auto-Save NONAKTIF: klik Simpan manual setelah mengubah.',
                      'info'
                    );
                  }}
                  title="Jika aktif, tombol ON/OFF (Welcome, Karakter, Akses, Pengumuman) langsung tersimpan otomatis"
                  className={`brutal-btn px-2 sm:px-2.5 py-1 text-[10px] font-mono-custom font-black flex items-center gap-1 cursor-pointer shadow-[1.5px_1.5px_0px_var(--shadow-color)] ${
                    autoSaveAdminToggles
                      ? 'bg-[var(--color-green)] text-white'
                      : 'bg-white dark:bg-zinc-800 text-[var(--text-main)] hover:bg-zinc-100 dark:hover:bg-zinc-700'
                  }`}
                >
                  <Zap className={`w-3 h-3 ${autoSaveAdminToggles ? 'fill-white' : ''}`} />
                  <span>AUTO-SAVE {autoSaveAdminToggles ? 'ON' : 'OFF'}</span>
                </button>
                <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-mono-custom font-black px-2 py-1 bg-[#ecfdf5] dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-[var(--border-color)]">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 motion-pulse-dot" />
                  API ONLINE
                </span>
                <Link
                  href="/"
                  target="_blank"
                  onClick={() => playSound('click')}
                  className="brutal-btn bg-[var(--color-yellow)] text-black hover:bg-yellow-300 px-2.5 sm:px-3 py-1 text-[10px] xs:text-xs font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)]"
                  title="Buka halaman utama di tab baru tanpa logout dari Admin"
                >
                  <ArrowUpRight className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>LIHAT WEB</span>
                </Link>
              </div>
            </div>

            {/* UNSAVED CHANGES WARNING BANNER */}
            {(() => {
              if (!savedSettingsSnapshot) return null;
              const dirtyMap: Record<'access' | 'hero' | 'welcome' | 'characters' | 'announcement', boolean> = {
                access:
                  accessEnabled !== savedSettingsSnapshot.access.enabled ||
                  accessKeyInput.trim() !== savedSettingsSnapshot.access.key ||
                  accessMessageInput.trim() !== savedSettingsSnapshot.access.message,
                hero:
                  heroBadgeInput.trim() !== savedSettingsSnapshot.hero.badgeText ||
                  heroTitlePrefixInput.trim() !== savedSettingsSnapshot.hero.titlePrefix ||
                  heroTitleHighlightInput.trim() !== savedSettingsSnapshot.hero.titleHighlight ||
                  heroSubtitleInput.trim() !== savedSettingsSnapshot.hero.subtitle,
                welcome:
                  welcomeEnabled !== savedSettingsSnapshot.welcome.enabled ||
                  welcomeDisplayModeInput !== savedSettingsSnapshot.welcome.displayMode,
                characters: charactersEnabled !== savedSettingsSnapshot.characters.enabled,
                announcement:
                  announcementEnabled !== savedSettingsSnapshot.announcement.enabled ||
                  announcementTagInput.trim() !== savedSettingsSnapshot.announcement.tag ||
                  announcementTitleInput.trim() !== savedSettingsSnapshot.announcement.title ||
                  announcementContentInput.trim() !== savedSettingsSnapshot.announcement.content ||
                  announcementDisplayModeInput !== savedSettingsSnapshot.announcement.displayMode ||
                  announcementButtonEnabled !== savedSettingsSnapshot.announcement.buttonEnabled ||
                  announcementButtonTextInput.trim() !== savedSettingsSnapshot.announcement.buttonText ||
                  announcementButtonLinkInput.trim() !== savedSettingsSnapshot.announcement.buttonLink,
              };
              const dirtyLabels: Record<keyof typeof dirtyMap, string> = {
                access: 'Kode Akses',
                hero: 'Banner & Header',
                welcome: 'Welcome Screen',
                characters: 'Karakter',
                announcement: 'Pengumuman',
              };
              const dirtyKeys = (Object.keys(dirtyMap) as Array<keyof typeof dirtyMap>).filter((k) => dirtyMap[k]);
              if (dirtyKeys.length === 0) return null;
              const isCurrentDirty =
                (activeSection === 'access' ||
                  activeSection === 'hero' ||
                  activeSection === 'welcome' ||
                  activeSection === 'characters' ||
                  activeSection === 'announcement') &&
                dirtyMap[activeSection];
              const isAnySaving =
                isSavingAccess ||
                isSavingHeroHeader ||
                isSavingWelcomeScreen ||
                isSavingCharacters ||
                isSavingAnnouncement;

              const handleQuickSaveDirty = async () => {
                playSound('click');
                const keysToSave = isCurrentDirty ? [activeSection as keyof typeof dirtyMap] : dirtyKeys;
                for (const key of keysToSave) {
                  if (key === 'access') await handleSaveAccess();
                  else if (key === 'hero') await handleSaveHeroHeader();
                  else if (key === 'welcome') await handleSaveWelcomeScreen();
                  else if (key === 'characters') await handleSaveCharacters();
                  else if (key === 'announcement') await handleSaveAnnouncement();
                }
              };

              return (
                <div className="mb-4 sm:mb-5 p-3 sm:p-3.5 bg-amber-100 dark:bg-amber-950/70 border-[2.5px] border-amber-500 shadow-[3px_3px_0px_var(--shadow-color)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 motion-scale-in">
                  <div className="flex items-start sm:items-center gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-amber-700 dark:text-amber-300 flex-shrink-0 mt-0.5 sm:mt-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-mono-custom font-black text-amber-950 dark:text-amber-100 uppercase">
                        {isCurrentDirty
                          ? 'Ada perubahan pengaturan yang belum disimpan!'
                          : `${dirtyKeys.length} Pengaturan belum disimpan (${dirtyKeys.map((k) => dirtyLabels[k]).join(', ')})`}
                      </p>
                      <p className="text-[10px] font-mono-custom text-amber-800 dark:text-amber-300">
                        Klik Simpan Sekarang agar perubahan langsung aktif ke website pengunjung.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isAnySaving}
                    onClick={handleQuickSaveDirty}
                    className="brutal-btn bg-[var(--color-green)] text-white hover:bg-emerald-600 px-3 py-1.5 text-[11px] font-mono-custom font-black flex items-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0 self-end sm:self-auto cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isAnySaving ? 'MENYIMPAN...' : isCurrentDirty ? 'SIMPAN SEKARANG' : 'SIMPAN SEMUA'}</span>
                  </button>
                </div>
              );
            })()}
            {/* 1. RINGKASAN STATUS SISTEM (DASHBOARD) */}
            {activeSection === 'dashboard' && (
              <div className="space-y-5 sm:space-y-6">
                <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-blue)] border-2 border-[var(--border-color)] flex items-center justify-center text-white shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                        <Server className="w-4 h-4 sm:w-5 sm:h-5 text-[var(--color-yellow)]" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)] truncate">
                          RINGKASAN STATUS SISTEM
                        </h2>
                        <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)] truncate">
                          Informasi real-time server, database, domain aktif, dan API key terdaftar.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playSound('click');
                        fetchStats();
                        fetchCleanupStats();
                        fetchDomains();
                        fetchApiKeys();
                        fetchSystemHealth();
                        showToast('Data statistik berhasil disegarkan!', 'info');
                      }}
                      className="brutal-btn bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-black dark:text-white px-2.5 xs:px-3 py-1.5 text-[10px] xs:text-xs font-bold font-mono-custom flex items-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)] self-start sm:self-auto cursor-pointer flex-shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>REFRESH STATS</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3 w-full mb-5">
                    <div className="p-2.5 sm:p-3 bg-[#eff6ff] dark:bg-sky-950/50 border-2 border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] min-w-0">
                      <div className="text-[10px] font-mono-custom font-bold text-sky-800 dark:text-sky-300 uppercase truncate">REST API</div>
                      <div className="text-base sm:text-lg font-heading font-black text-[var(--color-blue)] mt-0.5 truncate">ONLINE</div>
                      <div className="text-[9px] font-mono-custom text-[var(--text-muted)] mt-0.5 truncate">V1 (Private)</div>
                    </div>
                    <div className="p-2.5 sm:p-3 bg-[#fdf4ff] dark:bg-purple-950/50 border-2 border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] min-w-0">
                      <div className="text-[10px] font-mono-custom font-bold text-purple-800 dark:text-purple-300 uppercase truncate">TOTAL EMAIL</div>
                      <div className="text-base sm:text-lg font-heading font-black text-purple-700 dark:text-purple-300 mt-0.5 truncate">{stats?.totalEmails ?? 0}</div>
                      <div className="text-[9px] font-mono-custom text-[var(--text-muted)] mt-0.5 truncate">Semua Waktu</div>
                    </div>
                    <div className="p-2.5 sm:p-3 bg-[#ecfdf5] dark:bg-emerald-950/50 border-2 border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] min-w-0">
                      <div className="text-[10px] font-mono-custom font-bold text-emerald-800 dark:text-emerald-300 uppercase truncate">PESAN AKTIF</div>
                      <div className="text-base sm:text-lg font-heading font-black text-emerald-700 dark:text-emerald-300 mt-0.5 truncate">{cleanupStats?.activeMessages ?? 0}</div>
                      <div className="text-[9px] font-mono-custom text-[var(--text-muted)] mt-0.5 truncate">Di Database</div>
                    </div>
                    <div className="p-2.5 sm:p-3 bg-[#fffbeb] dark:bg-amber-950/50 border-2 border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] min-w-0">
                      <div className="text-[10px] font-mono-custom font-bold text-amber-800 dark:text-amber-300 uppercase truncate">RETENSI DATA</div>
                      <div className="text-base sm:text-lg font-heading font-black text-amber-700 dark:text-amber-300 mt-0.5 truncate">72 JAM</div>
                      <div className="text-[9px] font-mono-custom text-[var(--text-muted)] mt-0.5 truncate">WIB Timezone</div>
                    </div>
                    <div className="p-2.5 sm:p-3 bg-[#f0fdf4] dark:bg-green-950/50 border-2 border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] min-w-0">
                      <div className="text-[10px] font-mono-custom font-bold text-green-800 dark:text-green-300 uppercase truncate">DOMAIN AKTIF</div>
                      <div className="text-base sm:text-lg font-heading font-black text-green-700 dark:text-green-300 mt-0.5 truncate">{domains.length}</div>
                      <div className="text-[9px] font-mono-custom text-[var(--text-muted)] mt-0.5 truncate">Tersedia</div>
                    </div>
                    <div className="p-2.5 sm:p-3 bg-[#fef2f2] dark:bg-rose-950/50 border-2 border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] min-w-0">
                      <div className="text-[10px] font-mono-custom font-bold text-rose-800 dark:text-rose-300 uppercase truncate">API KEY AKTIF</div>
                      <div className="text-base sm:text-lg font-heading font-black text-rose-700 dark:text-rose-300 mt-0.5 truncate">{apiKeys.length}</div>
                      <div className="text-[9px] font-mono-custom text-[var(--text-muted)] mt-0.5 truncate">Koneksi Bot</div>
                    </div>
                  </div>

                  {/* Quick Shortcut Navigation Grid */}
                  <div className="border-t-2 border-dashed border-[var(--border-color)] pt-4 space-y-2">
                    <div className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                      AKSES CEPAT MODUL ADMIN:
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() => { playSound('click'); setActiveSection('domains'); }}
                        className="brutal-btn bg-[#f8fbff] dark:bg-zinc-900 p-2.5 text-left border-[2px] border-[var(--border-color)] shadow-[1.5px_1.5px_0px_var(--shadow-color)] hover:bg-sky-50 cursor-pointer"
                      >
                        <Globe className="w-4 h-4 text-[var(--color-blue)] mb-1" />
                        <div className="text-[11px] font-mono-custom font-black">KELOLA DOMAIN</div>
                        <div className="text-[9px] text-[var(--text-muted)]">{domains.length} Domain</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { playSound('click'); setActiveSection('apikeys'); }}
                        className="brutal-btn bg-[#f8fbff] dark:bg-zinc-900 p-2.5 text-left border-[2px] border-[var(--border-color)] shadow-[1.5px_1.5px_0px_var(--shadow-color)] hover:bg-amber-50 cursor-pointer"
                      >
                        <Key className="w-4 h-4 text-[var(--color-orange)] mb-1" />
                        <div className="text-[11px] font-mono-custom font-black">API KEY & BOT</div>
                        <div className="text-[9px] text-[var(--text-muted)]">{apiKeys.length} Kunci</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { playSound('click'); setActiveSection('endpoints'); }}
                        className="brutal-btn bg-[#f8fbff] dark:bg-zinc-900 p-2.5 text-left border-[2px] border-[var(--border-color)] shadow-[1.5px_1.5px_0px_var(--shadow-color)] hover:bg-emerald-50 cursor-pointer"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <Code2 className="w-4 h-4 text-[var(--color-green)]" />
                          <span className="text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] bg-[#0055ff] text-white">API</span>
                        </div>
                        <div className="text-[11px] font-mono-custom font-black">REST API DOCS</div>
                        <div className="text-[9px] text-[var(--text-muted)]">9 Endpoints</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { playSound('click'); setActiveSection('hero'); }}
                        className="brutal-btn bg-[#f8fbff] dark:bg-zinc-900 p-2.5 text-left border-[2px] border-[var(--border-color)] shadow-[1.5px_1.5px_0px_var(--shadow-color)] hover:bg-yellow-50 cursor-pointer"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <Sparkles className="w-4 h-4 text-[var(--color-yellow)]" />
                          <span className="text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] bg-[#ec4899] text-white">UI</span>
                        </div>
                        <div className="text-[11px] font-mono-custom font-black">BANNER HEADER</div>
                        <div className="text-[9px] text-[var(--text-muted)]">Kustom Teks</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { playSound('click'); setActiveSection('welcome'); }}
                        className="brutal-btn bg-[#f8fbff] dark:bg-zinc-900 p-2.5 text-left border-[2px] border-[var(--border-color)] shadow-[1.5px_1.5px_0px_var(--shadow-color)] hover:bg-cyan-50 cursor-pointer"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <Power className={`w-4 h-4 ${welcomeEnabled ? 'text-[var(--color-green)]' : 'text-zinc-400'}`} />
                          <span className={`text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] ${welcomeEnabled ? 'bg-[#00c853] text-white' : 'bg-[#ff003c] text-white'}`}>
                            {welcomeEnabled ? 'ON' : 'OFF'}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-custom font-black">WELCOME SCREEN</div>
                        <div className="text-[9px] text-[var(--text-muted)]">{welcomeEnabled ? 'Aktif' : 'Nonaktif'}</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { playSound('click'); setActiveSection('characters'); }}
                        className="brutal-btn bg-[#f8fbff] dark:bg-zinc-900 p-2.5 text-left border-[2px] border-[var(--border-color)] shadow-[1.5px_1.5px_0px_var(--shadow-color)] hover:bg-pink-50 cursor-pointer"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <Crown className={`w-4 h-4 ${charactersEnabled ? 'text-pink-500' : 'text-zinc-400'}`} />
                          <span className={`text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] ${charactersEnabled ? 'bg-[#00c853] text-white' : 'bg-[#ff003c] text-white'}`}>
                            {charactersEnabled ? 'ON' : 'OFF'}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-custom font-black">KARAKTER WEB</div>
                        <div className="text-[9px] text-[var(--text-muted)]">{charactersEnabled ? 'Aktif' : 'Nonaktif'}</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { playSound('click'); setActiveSection('announcement'); }}
                        className="brutal-btn bg-[#f8fbff] dark:bg-zinc-900 p-2.5 text-left border-[2px] border-[var(--border-color)] shadow-[1.5px_1.5px_0px_var(--shadow-color)] hover:bg-purple-50 cursor-pointer"
                      >
                        <div className="flex items-center justify-between mb-1">
                          <Megaphone className="w-4 h-4 text-[var(--color-purple)]" />
                          <span className={`text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] ${announcementEnabled ? 'bg-[#00c853] text-white' : 'bg-[#ff003c] text-white'}`}>
                            {announcementEnabled ? 'ON' : 'OFF'}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-custom font-black">POP-UP BROADCAST</div>
                        <div className="text-[9px] text-[var(--text-muted)]">{announcementEnabled ? 'Aktif' : 'Nonaktif'}</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => { playSound('click'); setActiveSection('cleaner'); }}
                        className="brutal-btn bg-[#f8fbff] dark:bg-zinc-900 p-2.5 text-left border-[2px] border-[var(--border-color)] shadow-[1.5px_1.5px_0px_var(--shadow-color)] hover:bg-rose-50 cursor-pointer"
                      >
                        <Database className="w-4 h-4 text-[var(--color-red)] mb-1" />
                        <div className="text-[11px] font-mono-custom font-black">DB CLEANER</div>
                        <div className="text-[9px] text-[var(--text-muted)]">72 Jam Auto</div>
                      </button>
                    </div>
                  </div>

                  {/* Quick 1-Click Mode Maintenance Control */}
                  <div className="border-t-2 border-dashed border-[var(--border-color)] mt-4 pt-4">
                    <div
                      className={`p-3 border-[2px] border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] transition-colors ${
                        maintenanceEnabled
                          ? 'bg-red-50 dark:bg-red-950/35'
                          : 'bg-[#f8fbff] dark:bg-zinc-900'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-[9px] font-mono-custom font-black px-1.5 py-0.5 border border-[var(--border-color)] uppercase ${
                                maintenanceEnabled
                                  ? 'bg-[var(--color-red)] text-white animate-pulse'
                                  : 'bg-[var(--color-green)] text-white'
                              }`}
                            >
                              {maintenanceEnabled ? 'MAINTENANCE ON' : 'WEB PUBLIK NORMAL'}
                            </span>
                            <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                              MODE MAINTENANCE HALAMAN PUBLIK (1-KLIK)
                            </span>
                          </div>
                          <p className="text-[10px] sm:text-[11px] font-mono-custom text-[var(--text-muted)] mt-1">
                            Menampilkan layar pemeliharaan untuk pengunjung beranda web. Panel Admin, REST API &amp; Webhook Email tetap berjalan normal.
                          </p>
                        </div>

                        <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              playSound('click');
                              setShowMaintenanceEditor((v) => !v);
                            }}
                            className="brutal-btn bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-black dark:text-white px-2.5 py-1.5 text-[10px] font-black uppercase shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                          >
                            {showMaintenanceEditor ? 'TUTUP PESAN' : 'UBAH PESAN'}
                          </button>

                          <button
                            type="button"
                            disabled={isSavingMaintenance}
                            onClick={() => handleSaveMaintenance(!maintenanceEnabled)}
                            className={`brutal-btn px-3 py-1.5 text-[10px] font-black uppercase flex items-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)] cursor-pointer ${
                              maintenanceEnabled
                                ? 'bg-[var(--color-green)] text-white hover:bg-emerald-600'
                                : 'bg-[var(--color-red)] text-white hover:bg-red-600'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>
                              {isSavingMaintenance
                                ? 'MEMPROSES...'
                                : maintenanceEnabled
                                ? 'MATIKAN MAINTENANCE'
                                : 'AKTIFKAN MAINTENANCE'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {showMaintenanceEditor && (
                        <form
                          onSubmit={(e) => handleSaveMaintenance(undefined, e)}
                          className="mt-3 pt-3 border-t-2 border-dashed border-[var(--border-color)] space-y-2.5"
                        >
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[10px] font-mono-custom font-black uppercase mb-1">
                                Judul Layar Maintenance:
                              </label>
                              <input
                                type="text"
                                value={maintenanceTitleInput}
                                onChange={(e) => setMaintenanceTitleInput(e.target.value)}
                                className="brutal-input w-full px-2.5 py-1.5 text-xs font-mono-custom font-bold"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-mono-custom font-black uppercase mb-1">
                                Pesan Untuk Pengunjung:
                              </label>
                              <input
                                type="text"
                                value={maintenanceMessageInput}
                                onChange={(e) => setMaintenanceMessageInput(e.target.value)}
                                className="brutal-input w-full px-2.5 py-1.5 text-xs font-mono-custom font-bold"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={isSavingMaintenance}
                              className="brutal-btn bg-[var(--color-blue)] text-white px-3 py-1.5 text-[10px] font-black uppercase flex items-center gap-1.5 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>SIMPAN TEKS MAINTENANCE</span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  </div>
                </div>

                {/* MONITOR SERVER, RAM, CPU, KONEKSI & KAPASITAS MONGODB (10-SEGMENT HEALTH BAR) */}
                <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-green)] border-2 border-[var(--border-color)] flex items-center justify-center text-white shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                        <Cpu className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-heading font-black text-sm xs:text-base sm:text-lg uppercase tracking-tight text-[var(--text-main)]">
                            HEALTH BAR SERVER &amp; KAPASITAS MONGODB
                          </h3>
                          {systemHealth?.runtime && (
                            <span className="px-1.5 py-0.5 text-[9px] font-mono-custom font-black bg-[var(--color-yellow)] text-black border border-[var(--border-color)] uppercase">
                              {systemHealth.runtime.runtimeLabel} ({systemHealth.runtime.region})
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] xs:text-[11px] font-mono-custom text-[var(--text-muted)]">
                          Pantau kapasitas database, memori container/host, beban CPU &amp; latensi internet (cek manual hemat kuota).
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isLoadingSystemHealth}
                      onClick={() => {
                        playSound('click');
                        fetchSystemHealth(undefined, undefined, true);
                      }}
                      className="brutal-btn bg-[var(--color-yellow)] text-black hover:bg-yellow-400 px-3 py-1.5 text-[10px] xs:text-xs font-mono-custom font-black flex items-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)] self-start sm:self-auto cursor-pointer flex-shrink-0 disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSystemHealth ? 'animate-spin' : ''}`} />
                      <span>{isLoadingSystemHealth ? 'MENGECEK...' : 'CEK ULANG'}</span>
                    </button>
                  </div>

                  {!systemHealth ? (
                    <div className="p-4 border-2 border-dashed border-[var(--border-color)] text-center text-xs font-mono-custom text-[var(--text-muted)] bg-[#f8fbff] dark:bg-zinc-900">
                      {isLoadingSystemHealth ? 'Memeriksa kapasitas MongoDB, RAM, CPU & koneksi...' : 'Klik CEK ULANG untuk memuat status sistem.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(() => {
                        const db = systemHealth.database;
                        const rt = systemHealth.runtime;
                        const net = systemHealth.network;

                        const dbPct = Math.min(100, Math.max(0, db.usagePercent));
                        const dbTone: 'good' | 'warn' | 'bad' =
                          dbPct >= 90 ? 'bad' : dbPct >= 70 ? 'warn' : 'good';

                        const ramPct = Math.min(100, Math.max(0, rt.ramPercent));
                        const ramTone: 'good' | 'warn' | 'bad' =
                          ramPct >= 90 ? 'bad' : ramPct >= 75 ? 'warn' : 'good';

                        const cpuPct = Math.min(100, Math.max(0, rt.cpuPercent));
                        const cpuTone: 'good' | 'warn' | 'bad' =
                          cpuPct >= 85 ? 'bad' : cpuPct >= 60 ? 'warn' : 'good';

                        const avgLat = net.externalPingMs !== null
                          ? Math.round((net.dbPingMs + net.externalPingMs) / 2)
                          : net.dbPingMs;
                        const netPct =
                          net.externalStatus === 'offline'
                            ? 25
                            : avgLat <= 150
                            ? 100
                            : avgLat <= 350
                            ? 80
                            : 55;
                        const netTone: 'good' | 'warn' | 'bad' =
                          net.externalStatus === 'offline'
                            ? 'bad'
                            : avgLat > 350
                            ? 'warn'
                            : 'good';

                        const cards = [
                          {
                            id: 'mongo',
                            title: 'KAPASITAS MONGODB',
                            icon: <Database className="w-3.5 h-3.5 text-[var(--color-green)]" />,
                            badge: dbPct >= 90 ? 'PENUH' : dbPct >= 70 ? 'WASPADA' : 'AMAN',
                            tone: dbTone,
                            percent: dbPct,
                            minLit: db.usedBytes > 0 ? 1 : 0,
                            rightText: `${formatHealthBytes(db.usedBytes)} / ${db.quotaMb} MB`,
                            desc: `Messages: ${formatHealthBytes(db.messagesBytes)} (${db.messagesCount}) • Logs: ${formatHealthBytes(db.logsBytes)} (${db.logsCount}) • Index: ${formatHealthBytes(db.indexBytes)}`,
                          },
                          {
                            id: 'ram',
                            title: 'MEMORI RAM',
                            icon: <Server className="w-3.5 h-3.5 text-[var(--color-blue)]" />,
                            badge: ramPct >= 90 ? 'KRITIS' : ramPct >= 75 ? 'TINGGI' : 'SEHAT',
                            tone: ramTone,
                            percent: ramPct,
                            minLit: 1,
                            rightText: `${formatHealthBytes(rt.ramUsedBytes)} / ${formatHealthBytes(rt.ramLimitBytes)}`,
                            desc: `Heap Node: ${formatHealthBytes(rt.heapUsedBytes)} / ${formatHealthBytes(rt.heapTotalBytes)} • Mode: ${rt.isServerless ? 'Container Serverless' : 'Host OS'}`,
                          },
                          {
                            id: 'cpu',
                            title: 'CPU & PROSESOR',
                            icon: <Cpu className="w-3.5 h-3.5 text-[var(--color-purple)]" />,
                            badge: cpuPct >= 85 ? 'BERAT' : cpuPct >= 60 ? 'SEDANG' : 'RINGAN',
                            tone: cpuTone,
                            percent: cpuPct,
                            minLit: 1,
                            rightText: `${cpuPct}% (${rt.cpuCores} vCPU)`,
                            desc: `Load Avg: ${rt.loadAvg1m} • Node ${rt.nodeVersion} (${rt.platform}) • Uptime: ${formatUptimeShort(rt.uptimeSeconds)}`,
                          },
                          {
                            id: 'net',
                            title: 'INTERNET & LATENSI PING',
                            icon: <Globe className="w-3.5 h-3.5 text-[var(--color-orange)]" />,
                            badge:
                              net.externalStatus === 'offline'
                                ? 'GANGGUAN'
                                : avgLat > 350
                                ? 'LAMBAT'
                                : avgLat <= 150
                                ? 'PRIMA'
                                : 'STABIL',
                            tone: netTone,
                            percent: netPct,
                            minLit: 1,
                            rightText: `${netPct}% (${avgLat}ms)`,
                            desc: `DB Ping: ${net.dbPingMs}ms • Net Ext: ${net.externalPingMs !== null ? `${net.externalPingMs}ms` : 'Offline'} • Web: ${clientApiPingMs ?? '-'}ms • Mail 24j: ${formatHealthBytes(db.trafficBytes24h)}`,
                          },
                        ];

                        const pillColor = {
                          good: 'bg-[var(--color-green)] text-white',
                          warn: 'bg-[var(--color-yellow)] text-black',
                          bad: 'bg-[var(--color-red)] text-white',
                        };
                        const barColor = {
                          good: 'bg-[var(--color-green)]',
                          warn: 'bg-[var(--color-orange)]',
                          bad: 'bg-[var(--color-red)]',
                        };

                        return cards.map((card) => {
                          const lit = Math.min(10, Math.max(card.minLit, Math.round(card.percent / 10)));
                          return (
                            <div
                              key={card.id}
                              className="p-3 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2 text-[10px] font-mono-custom">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {card.icon}
                                  <span className="font-black uppercase text-[var(--text-main)] truncate">
                                    {card.title}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.2 text-[8.5px] font-black border border-black uppercase flex-shrink-0 ${pillColor[card.tone]}`}
                                  >
                                    {card.badge}
                                  </span>
                                </div>
                                <span className="font-black text-[10px] text-[var(--text-main)] flex-shrink-0">
                                  {card.percent}%
                                </span>
                              </div>

                              <div className="grid grid-cols-10 gap-0.5 p-0.5 bg-white dark:bg-zinc-950 border-[2px] border-[var(--border-color)] h-3.5">
                                {Array.from({ length: 10 }).map((_, idx) => (
                                  <span
                                    key={idx}
                                    className={`h-full transition-colors ${
                                      idx < lit ? barColor[card.tone] : 'bg-zinc-200 dark:bg-zinc-800 opacity-50'
                                    }`}
                                  />
                                ))}
                              </div>

                              <div className="flex items-center justify-between gap-2 text-[9.5px] font-mono-custom">
                                <span className="font-black text-[var(--color-blue)]">
                                  {card.rightText}
                                </span>
                              </div>
                              <p className="text-[9.5px] font-mono-custom text-[var(--text-muted)] leading-snug break-words">
                                {card.desc}
                              </p>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>

                {/* GRAFIK BATANG MINI TRAFIK 24 JAM (WIB) */}
                <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 mb-3 border-b-2 border-dashed border-[var(--border-color)]">
                    <div>
                      <h3 className="font-heading font-black text-sm xs:text-base sm:text-lg uppercase tracking-tight text-[var(--text-main)]">
                        GRAFIK TRAFIK 24 JAM TERAKHIR (WIB)
                      </h3>
                      <p className="text-[10px] xs:text-[11px] font-mono-custom text-[var(--text-muted)]">
                        Distribusi per jam untuk Hit Bot API, Email Masuk, dan Request Terblokir / Error.
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-[10px] font-mono-custom font-bold flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 bg-[var(--color-blue)] border border-black inline-block" />
                        API Hits ({botLogStats.totalHits24h})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 bg-[var(--color-green)] border border-black inline-block" />
                        Email Masuk
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 bg-[var(--color-red)] border border-black inline-block" />
                        Error ({botLogStats.blockedOrError24h})
                      </span>
                    </div>
                  </div>

                  {(() => {
                    const buckets = botLogStats.hourlyTraffic && botLogStats.hourlyTraffic.length > 0
                      ? botLogStats.hourlyTraffic
                      : [];
                    if (buckets.length === 0) {
                      return (
                        <div className="p-4 text-center text-[11px] font-mono-custom text-[var(--text-muted)] border-2 border-dashed border-[var(--border-color)]">
                          Memuat grafik trafik 24 jam...
                        </div>
                      );
                    }
                    const peak = Math.max(
                      1,
                      ...buckets.map((b) => Math.max(b.apiHits, b.emailsIn, b.blocked))
                    );
                    const totalEmails24hChart = buckets.reduce((acc, b) => acc + b.emailsIn, 0);
                    return (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[10px] font-mono-custom text-[var(--text-muted)]">
                          <span>Puncak per jam: <strong className="text-[var(--text-main)]">{peak} req/msg</strong></span>
                          <span>Total email masuk 24j: <strong className="text-[var(--color-green)]">{totalEmails24hChart} email</strong></span>
                        </div>
                        <div className="w-full overflow-x-auto pb-1">
                          <div className="min-w-[560px] grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1 items-end h-28 p-2 bg-[#f8fbff] dark:bg-zinc-950 border-[2px] border-[var(--border-color)]">
                            {buckets.map((b, i) => {
                              const hitH = b.apiHits > 0 ? Math.max(8, Math.round((b.apiHits / peak) * 100)) : 3;
                              const mailH = b.emailsIn > 0 ? Math.max(8, Math.round((b.emailsIn / peak) * 100)) : 0;
                              const errH = b.blocked > 0 ? Math.max(8, Math.round((b.blocked / peak) * 100)) : 0;
                              return (
                                <div
                                  key={`${b.hourLabel}-${i}`}
                                  title={`${b.hourLabel} WIB • API: ${b.apiHits} | Email Masuk: ${b.emailsIn} | Error/Blokir: ${b.blocked}`}
                                  className="h-full flex flex-col justify-end items-center gap-0.5 group cursor-default"
                                >
                                  <div className="w-full flex-1 flex items-end justify-center gap-[1px]">
                                    <div
                                      style={{ height: `${hitH}%` }}
                                      className={`w-1.5 sm:w-2 transition-all ${
                                        b.apiHits > 0
                                          ? 'bg-[var(--color-blue)] border border-black dark:border-sky-300'
                                          : 'bg-zinc-300 dark:bg-zinc-800 opacity-40'
                                      }`}
                                    />
                                    {mailH > 0 && (
                                      <div
                                        style={{ height: `${mailH}%` }}
                                        className="w-1.5 sm:w-2 bg-[var(--color-green)] border border-black dark:border-emerald-300 transition-all"
                                      />
                                    )}
                                    {errH > 0 && (
                                      <div
                                        style={{ height: `${errH}%` }}
                                        className="w-1 bg-[var(--color-red)] border border-black transition-all"
                                      />
                                    )}
                                  </div>
                                  <span className="text-[8px] font-mono-custom font-bold text-[var(--text-muted)] group-hover:text-[var(--text-main)]">
                                    {i % 3 === 0 || i === 23 ? b.hourLabel.slice(0, 2) : ''}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* HEYFLATIMO - TERMINAL (Mac Style 3 Color Dots + Glow & Animated Icons) */}
                <div className="brutal-card bg-[#0b0f19] border-[3px] border-[var(--border-color)] dark:border-emerald-500/40 overflow-x-clip shadow-[6px_6px_0px_var(--shadow-color)] dark:shadow-[0_0_35px_rgba(16,185,129,0.18)] transition-all duration-500">
                  {/* TERMINAL HEADER (Sticky on scroll + Mac Style 3 Color Dots + Title) */}
                  <div className="sticky top-[52px] lg:top-0 z-20 bg-[#151c2e] border-b-[2.5px] border-[var(--border-color)] px-3 sm:px-4 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2 select-none">
                    {/* Left: 3 Color Icons + Title */}
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            playSound('click');
                            handleClearLogs();
                          }}
                          className="w-3.5 h-3.5 rounded-full bg-[#ef4444] border border-[#dc2626] hover:scale-125 active:scale-90 shadow-[0_0_8px_rgba(239,68,68,0.7)] hover:shadow-[0_0_15px_rgba(239,68,68,1)] transition-all duration-200 cursor-pointer flex-shrink-0"
                          title="Hapus / Bersihkan Log"
                          aria-label="Bersihkan Log"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            playSound('click');
                            setAutoScrollLogs(!autoScrollLogs);
                          }}
                          className="w-3.5 h-3.5 rounded-full bg-[#f59e0b] border border-[#d97706] hover:scale-125 active:scale-90 shadow-[0_0_8px_rgba(245,158,11,0.7)] hover:shadow-[0_0_15px_rgba(245,158,11,1)] transition-all duration-200 cursor-pointer flex-shrink-0"
                          title={`Auto Scroll: ${autoScrollLogs ? 'AKTIF' : 'NONAKTIF'}`}
                          aria-label="Toggle Auto Scroll"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            playSound('click');
                            setIsLiveStreaming(!isLiveStreaming);
                          }}
                          className="w-3.5 h-3.5 rounded-full bg-[#10b981] border border-[#059669] hover:scale-125 active:scale-90 shadow-[0_0_8px_rgba(16,185,129,0.7)] hover:shadow-[0_0_15px_rgba(16,185,129,1)] transition-all duration-200 cursor-pointer flex-shrink-0"
                          title={`Live Stream: ${isLiveStreaming ? 'AKTIF' : 'PAUSED'}`}
                          aria-label="Toggle Live Stream"
                        />
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <Terminal className="w-4 h-4 text-emerald-400 animate-pulse drop-shadow-[0_0_8px_rgba(52,211,153,0.8)] flex-shrink-0" />
                        <span className="font-heading font-black text-xs sm:text-sm text-white tracking-wider uppercase truncate drop-shadow-[0_0_10px_rgba(255,255,255,0.4)]">
                          HeyFlatimo - Terminal
                        </span>
                        <span className="hidden sm:inline-block text-[10px] font-mono-custom text-zinc-400 bg-[#0b0f19] px-2 py-0.5 border border-zinc-700 shadow-inner">
                          ~/logs/bot-api.log
                        </span>
                      </div>
                    </div>

                    {/* Right: Status & Actions */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 px-2 py-0.5 bg-[#0b0f19] border border-zinc-700 text-[10px] font-mono-custom shadow-inner">
                        {isLiveStreaming ? (
                          <>
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shadow-[0_0_8px_rgba(52,211,153,1)] flex-shrink-0" />
                            <span className="text-emerald-400 font-bold drop-shadow-[0_0_6px_rgba(52,211,153,0.7)]">LIVE (2.5s)</span>
                          </>
                        ) : (
                          <>
                            <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0" />
                            <span className="text-amber-400 font-bold">PAUSED</span>
                          </>
                        )}
                      </div>

                      <span className="hidden md:inline-block text-[10px] font-mono-custom text-zinc-400 bg-[#0b0f19] px-2 py-0.5 border border-zinc-700">
                        Retensi: 24 Jam
                      </span>

                      {/* 2-Mode Log View Switcher (1 Baris Klasik vs Lengkap Wrap) */}
                      <div className="flex items-center bg-[#0b0f19] border border-zinc-700 p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            playSound('click');
                            setLogViewMode('compact');
                            try { localStorage.setItem('tmail_admin_log_mode', 'compact'); } catch {}
                          }}
                          className={`px-2 py-0.5 text-[10px] font-mono-custom font-bold transition-colors cursor-pointer ${
                            logViewMode === 'compact'
                              ? 'bg-[var(--color-yellow)] text-black'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                          title="Tampilan Klasik 1 Baris Ringkas"
                        >
                          1 BARIS
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playSound('click');
                            setLogViewMode('wrap');
                            try { localStorage.setItem('tmail_admin_log_mode', 'wrap'); } catch {}
                          }}
                          className={`px-2 py-0.5 text-[10px] font-mono-custom font-bold transition-colors cursor-pointer ${
                            logViewMode === 'wrap'
                              ? 'bg-[var(--color-yellow)] text-black'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                          title="Tampilan Penuh (Wrap) agar tidak terpotong di HP"
                        >
                          LENGKAP
                        </button>
                      </div>

                      {/* Stream Pause/Resume Toggle */}
                      <button
                        type="button"
                        onClick={() => {
                          playSound('click');
                          setIsLiveStreaming(!isLiveStreaming);
                        }}
                        className={`group px-2.5 py-1 text-[10px] font-mono-custom font-bold border transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer flex items-center gap-1.5 ${
                          isLiveStreaming
                            ? 'bg-zinc-800 text-zinc-300 border-zinc-600 hover:bg-zinc-700 hover:text-white dark:hover:shadow-[0_0_12px_rgba(255,255,255,0.3)]'
                            : 'bg-[var(--color-yellow)] text-black border-black shadow-[1px_1px_0px_#000] dark:shadow-[0_0_12px_rgba(234,179,8,0.6)]'
                        }`}
                        title={isLiveStreaming ? 'Jeda Stream Realtime' : 'Lanjutkan Stream Realtime'}
                      >
                        {isLiveStreaming ? (
                          <>
                            <Pause className="w-3.5 h-3.5 group-hover:scale-125 transition-transform duration-200" />
                            <span>JEDA</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current group-hover:scale-125 transition-transform duration-200" />
                            <span>LANJUTKAN</span>
                          </>
                        )}
                      </button>

                      {/* Manual Refresh */}
                      <button
                        type="button"
                        onClick={() => {
                          playSound('click');
                          fetchBotLogs();
                        }}
                        disabled={isLoadingLogs}
                        className="group px-2.5 py-1 text-[10px] font-mono-custom font-bold bg-[#0b0f19] hover:bg-zinc-800 text-zinc-300 border border-zinc-700 hover:border-sky-500 hover:text-white transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer flex items-center gap-1.5 dark:hover:shadow-[0_0_14px_rgba(56,189,248,0.5)]"
                        title="Muat Ulang Log Sekarang"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 group-hover:rotate-180 transition-transform duration-500 ${isLoadingLogs ? 'animate-spin text-[var(--color-yellow)]' : ''}`} />
                        <span className="hidden sm:inline">REFRESH</span>
                      </button>

                      {/* Clear Logs */}
                      <button
                        type="button"
                        onClick={() => {
                          playSound('click');
                          setShowConfirmClearLogsModal(true);
                        }}
                        disabled={isClearingLogs}
                        className="group px-2.5 py-1 text-[10px] font-mono-custom font-black bg-[var(--color-red)] hover:bg-red-600 text-white border border-red-900 transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer flex items-center gap-1.5 shadow-[1.5px_1.5px_0px_#000] dark:hover:shadow-[0_0_15px_rgba(239,68,68,0.8)]"
                        title="Hapus Semua Riwayat Log di Database"
                      >
                        <Trash2 className="w-3.5 h-3.5 group-hover:-rotate-12 group-hover:scale-125 transition-transform duration-200" />
                        <span className="hidden sm:inline">CLEAR</span>
                      </button>
                    </div>
                  </div>

                  {/* 24-HOUR KPI SUMMARY CARDS (WITH MOTION & NEON GLOW) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-[#0e1424] border-b-[2px] border-zinc-800 text-xs font-mono-custom">
                    {/* 1. Total Hits */}
                    <div className="bg-[#151c2e] p-2.5 border border-zinc-700/70 hover:border-sky-500/60 hover:-translate-y-0.5 transition-all duration-200 dark:hover:shadow-[0_0_18px_rgba(56,189,248,0.35)] group cursor-default">
                      <div className="flex items-center justify-between">
                        <div className="text-[10px] text-zinc-400 font-bold uppercase">TOTAL API HIT (24H)</div>
                        <Zap className="w-3.5 h-3.5 text-sky-400 group-hover:scale-125 group-hover:rotate-12 transition-transform duration-300 animate-pulse" />
                      </div>
                      <div className="text-base sm:text-lg font-black text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.3)] mt-0.5">
                        {botLogStats.totalHits24h}
                      </div>
                    </div>

                    {/* 2. OTP Found */}
                    <div className="bg-[#151c2e] p-2.5 border border-emerald-500/30 hover:border-emerald-400/70 hover:-translate-y-0.5 transition-all duration-200 dark:hover:shadow-[0_0_18px_rgba(52,211,153,0.4)] group cursor-default">
                      <div className="flex items-center justify-between">
                        <div className="text-[10px] text-emerald-400 font-bold uppercase">OTP DITEMUKAN</div>
                        <Key className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-125 group-hover:rotate-12 transition-transform duration-300 animate-pulse" />
                      </div>
                      <div className="text-base sm:text-lg font-black text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.5)] mt-0.5">
                        {botLogStats.otpSuccess24h}
                      </div>
                    </div>

                    {/* 3. Link Found */}
                    <div className="bg-[#151c2e] p-2.5 border border-blue-500/30 hover:border-blue-400/70 hover:-translate-y-0.5 transition-all duration-200 dark:hover:shadow-[0_0_18px_rgba(96,165,250,0.4)] group cursor-default">
                      <div className="flex items-center justify-between">
                        <div className="text-[10px] text-blue-400 font-bold uppercase">LINK DITEMUKAN</div>
                        <ExternalLink className="w-3.5 h-3.5 text-blue-400 group-hover:scale-125 group-hover:rotate-12 transition-transform duration-300 animate-pulse" />
                      </div>
                      <div className="text-base sm:text-lg font-black text-blue-300 drop-shadow-[0_0_8px_rgba(96,165,250,0.5)] mt-0.5">
                        {botLogStats.linkSuccess24h}
                      </div>
                    </div>

                    {/* 4. Error / Blocked */}
                    <div className="bg-[#151c2e] p-2.5 border border-rose-500/30 hover:border-rose-400/70 hover:-translate-y-0.5 transition-all duration-200 dark:hover:shadow-[0_0_18px_rgba(244,63,94,0.4)] group cursor-default">
                      <div className="flex items-center justify-between">
                        <div className="text-[10px] text-rose-400 font-bold uppercase">DITOLAK / ERROR</div>
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-400 group-hover:scale-125 group-hover:-rotate-12 transition-transform duration-300" />
                      </div>
                      <div className="text-base sm:text-lg font-black text-rose-300 drop-shadow-[0_0_8px_rgba(244,63,94,0.5)] mt-0.5">
                        {botLogStats.blockedOrError24h}
                      </div>
                    </div>
                  </div>

                  {/* VERTICAL SCROLLABLE TERMINAL AREA (Sticky Filter Bar + Log Lines) */}
                  <div
                    ref={terminalLogContainerRef}
                    style={{ WebkitOverflowScrolling: 'touch' }}
                    className="bg-[#070a12] h-[500px] max-h-[68vh] overflow-y-auto overflow-x-clip scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent relative"
                  >
                    {/* STICKY FILTER & SEARCH TOOLBAR (Selalu menempel saat scroll log ke bawah!) */}
                    <div className="sticky top-0 z-20 p-2.5 sm:p-3 bg-[#111728]/95 backdrop-blur-sm border-b-[2px] border-zinc-700 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 shadow-[0_4px_12px_rgba(0,0,0,0.45)]">
                      {/* Category Filter Tabs */}
                      <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 scrollbar-none flex-shrink-0">
                        {[
                          { id: 'all' as const, label: 'SEMUA' },
                          { id: 'generate' as const, label: 'GENERATE' },
                          { id: 'otp' as const, label: 'OTP' },
                          { id: 'links' as const, label: 'LINK' },
                          { id: 'inbox' as const, label: 'INBOX' },
                          { id: 'error' as const, label: 'BLOCKED / ERROR' },
                        ].map((tab) => {
                          const isActive = logsFilter === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => {
                                playSound('click');
                                setLogsFilter(tab.id);
                                fetchBotLogs(undefined, undefined, tab.id, logsSearch);
                              }}
                              className={`flex-shrink-0 px-2.5 py-1 text-[10px] font-mono-custom font-black uppercase whitespace-nowrap border transition-colors duration-150 cursor-pointer ${
                                isActive
                                  ? 'bg-[var(--color-yellow)] text-black border-yellow-400 dark:shadow-[0_0_12px_rgba(234,179,8,0.5)]'
                                  : 'bg-[#151c2e] text-zinc-300 border-zinc-700 hover:border-zinc-500 hover:text-white dark:hover:shadow-[0_0_10px_rgba(255,255,255,0.2)]'
                              }`}
                            >
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Instant Search Bar */}
                      <div className="relative flex-1 max-w-full sm:max-w-xs group">
                        <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none group-focus-within:text-[var(--color-yellow)] group-focus-within:scale-110 transition-all duration-200" />
                        <input
                          type="text"
                          value={logsSearch}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLogsSearch(val);
                            fetchBotLogs(undefined, undefined, logsFilter, val);
                          }}
                          placeholder="Cari email, OTP, link, key, IP..."
                          className="w-full bg-[#0b0f19] border border-zinc-700 text-white placeholder-zinc-500 text-xs font-mono-custom pl-8 pr-7 py-1.5 focus:outline-none focus:border-[var(--color-yellow)] focus:shadow-[0_0_15px_rgba(234,179,8,0.35)] transition-all duration-200"
                        />
                        {logsSearch && (
                          <button
                            type="button"
                            onClick={() => {
                              setLogsSearch('');
                              fetchBotLogs(undefined, undefined, logsFilter, '');
                            }}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white hover:scale-125 transition-transform"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* TERMINAL LOG VIEWPORT (Horizontal-safe wrapper untuk 2 Mode: 1 Baris vs Lengkap) */}
                    <div
                      style={
                        logViewMode === 'compact'
                          ? { touchAction: 'pan-x pan-y', WebkitOverflowScrolling: 'touch' }
                          : { WebkitOverflowScrolling: 'touch' }
                      }
                      className={`p-2.5 sm:p-3 text-zinc-200 font-mono text-[11px] sm:text-xs select-text ${
                        logViewMode === 'wrap'
                          ? 'overflow-x-hidden space-y-2'
                          : 'overflow-x-auto space-y-1'
                      }`}
                    >
                    {/* Terminal Shell Header Banner */}
                    <div className="pb-2 mb-2 border-b border-zinc-800/80 text-[10px] text-zinc-500 space-y-0.5">
                      <div>
                        <span className="text-emerald-400 font-bold drop-shadow-[0_0_6px_rgba(52,211,153,0.5)]">heyflatimo@gateway</span>:
                        <span className="text-sky-400 font-bold drop-shadow-[0_0_6px_rgba(56,189,248,0.5)]">~/logs</span>$ tail -n 300 -f bot-api.log
                      </div>
                      <div className="text-zinc-600">
                        [SYS] Live console monitor active. Motion & Glow effects enabled. Retensi 24 Jam.
                      </div>
                    </div>

                    {filteredBotLogs.length === 0 ? (
                      <div className="py-16 text-center text-zinc-500 font-mono-custom space-y-2">
                        <Terminal className="w-8 h-8 mx-auto opacity-30 text-zinc-400 animate-pulse" />
                        <p className="text-xs">
                          {logsSearch
                            ? `Tidak ada log yang cocok dengan kata kunci "${logsSearch}".`
                            : logsFilter !== 'all'
                            ? `Tidak ada log untuk kategori filter "${logsFilter.toUpperCase()}".`
                            : 'Belum ada aktivitas request bot / script dalam 24 jam terakhir.'}
                        </p>
                        <p className="text-[10px] text-zinc-600">
                          Log akan otomatis muncul di sini setiap kali bot/SC meminta email, OTP, atau link melalui API v1 atau Webhook.
                        </p>
                      </div>
                    ) : (
                      filteredBotLogs.map((log) => {
                        const isSuccess = log.status === 'success';
                        const isWaiting = log.status === 'waiting';
                        const isError = log.status === 'error' || log.status === 'blocked';
                        const isCopied = copiedLogId === log.id;

                        // Action badge color with glow
                        let badgeBg = 'bg-zinc-800 text-zinc-300 border-zinc-700';
                        let actionLabel = log.action.toUpperCase();

                        if (log.action === 'generate') {
                          badgeBg = 'bg-emerald-950/80 text-emerald-400 border-emerald-700/60 dark:shadow-[0_0_10px_rgba(52,211,153,0.3)]';
                          actionLabel = 'GENERATE';
                        } else if (log.action === 'otp') {
                          badgeBg = 'bg-emerald-950/80 text-emerald-400 border-emerald-700/60 dark:shadow-[0_0_10px_rgba(52,211,153,0.3)]';
                          actionLabel = 'GET_OTP';
                        } else if (log.action === 'links') {
                          badgeBg = 'bg-blue-950/80 text-blue-400 border-blue-700/60 dark:shadow-[0_0_10px_rgba(96,165,250,0.3)]';
                          actionLabel = 'GET_LINK';
                        } else if (log.action === 'inbox') {
                          badgeBg = 'bg-purple-950/80 text-purple-400 border-purple-700/60 dark:shadow-[0_0_10px_rgba(192,132,252,0.3)]';
                          actionLabel = 'INBOX';
                        } else if (log.action === 'email_in') {
                          badgeBg = 'bg-blue-950/80 text-blue-400 border-blue-700/60 dark:shadow-[0_0_10px_rgba(96,165,250,0.3)]';
                          actionLabel = 'EMAIL_IN';
                        } else if (log.action === 'domains') {
                          badgeBg = 'bg-teal-950/80 text-teal-400 border-teal-700/60 dark:shadow-[0_0_10px_rgba(45,212,191,0.3)]';
                          actionLabel = 'DOMAINS';
                        } else if (log.action === 'delete_inbox') {
                          badgeBg = 'bg-rose-950/80 text-rose-400 border-rose-700/60';
                          actionLabel = 'DEL_INBOX';
                        } else if (log.action === 'message_detail') {
                          badgeBg = 'bg-indigo-950/80 text-indigo-400 border-indigo-700/60';
                          actionLabel = 'MSG_DETAIL';
                        } else if (log.action === 'auth_error' || log.status === 'blocked') {
                          badgeBg = 'bg-red-950/80 text-red-400 border-red-700/60 dark:shadow-[0_0_10px_rgba(248,113,113,0.4)]';
                          actionLabel = 'BLOCKED';
                        }

                        const isWrapMode = logViewMode === 'wrap';

                        return (
                          <div
                            key={log.id}
                            className={`group rounded hover:bg-white/[0.08] border hover:border-emerald-500/40 dark:hover:shadow-[0_0_14px_rgba(16,185,129,0.18)] transition-all duration-150 font-mono ${
                              isWrapMode
                                ? 'flex flex-col gap-1.5 py-2 px-2.5 bg-white/[0.02] border-zinc-800/80 leading-relaxed whitespace-normal'
                                : 'w-max min-w-full whitespace-nowrap flex items-center gap-2 py-1 px-2 border-transparent leading-tight'
                            }`}
                          >
                            {/* Meta Wrapper (Top row in Wrap mode, inline in Compact mode) */}
                            <div className={isWrapMode ? 'flex items-center justify-between gap-2' : 'contents'}>
                              <div className={isWrapMode ? 'flex items-center gap-1.5 flex-wrap min-w-0' : 'contents'}>
                                {/* 1. Timestamp */}
                                <span className="text-zinc-500 font-bold flex-shrink-0 text-[10px]">
                                  [{formatLogTime(log.createdAt)}]
                                </span>

                                {/* 2. Action Tag Badge */}
                                <span className={`text-[9px] font-black px-1.5 py-0.2 rounded border flex-shrink-0 transition-transform group-hover:scale-105 ${badgeBg}`}>
                                  [{actionLabel}]
                                </span>

                                {/* 3. API Key & Client Identifier (Hanya tampil untuk Bot API yang menggunakan key / bukan webhook incoming server) */}
                                {log.action !== 'email_in' && log.keyName !== 'Incoming Mail Server' && (
                                  <span className={`text-zinc-400 font-medium text-[10px] ${isWrapMode ? 'break-all' : 'flex-shrink-0'}`}>
                                    [{log.keyName || 'Master'} | {log.ip}]
                                  </span>
                                )}
                              </div>

                              {/* Status & Copy in Wrap Mode (Top-right) */}
                              {isWrapMode && (
                                <div className="flex items-center gap-1.5 flex-shrink-0 text-[10px]">
                                  <span
                                    className={`font-bold ${
                                      log.statusCode >= 400
                                        ? 'text-rose-400 drop-shadow-[0_0_6px_rgba(244,63,94,0.7)]'
                                        : 'text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.7)]'
                                    }`}
                                  >
                                    ({log.statusCode})
                                  </span>
                                  <span className="text-zinc-500 font-mono">{log.responseTimeMs}ms</span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyLogLine(log)}
                                    className="p-1 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded cursor-pointer flex-shrink-0"
                                    title="Salin baris log ini"
                                  >
                                    {isCopied ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* 4. Arrow Separator with motion (Compact Mode) */}
                            {!isWrapMode && (
                              <span className="text-zinc-600 group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all duration-200 flex-shrink-0 font-bold">➔</span>
                            )}

                            {/* 5. Dynamic Payload Highlight */}
                            <div
                              className={
                                isWrapMode
                                  ? 'flex flex-wrap items-center gap-1.5 whitespace-normal break-words'
                                  : 'flex items-center gap-1.5 flex-1 whitespace-nowrap'
                              }
                            >
                              {log.action === 'generate' && (
                                <div className={`flex items-center gap-1.5 ${isWrapMode ? 'flex-wrap min-w-0' : ''}`}>
                                  <span className="text-zinc-400">Email Dibuat:</span>
                                  <span className={`text-white font-bold font-mono bg-zinc-800/90 px-1.5 py-0.2 rounded border border-zinc-700/70 shadow-sm ${isWrapMode ? 'break-all' : ''}`}>
                                    {log.email}
                                  </span>
                                </div>
                              )}

                              {log.action === 'email_in' && (
                                <div className={`flex items-center gap-1.5 ${isWrapMode ? 'flex-wrap min-w-0' : ''}`}>
                                  <span className="text-zinc-400">Email Masuk:</span>
                                  <span className={`text-white font-bold font-mono bg-zinc-800/90 px-1.5 py-0.2 rounded border border-zinc-700/70 shadow-sm ${isWrapMode ? 'break-all' : ''}`}>
                                    {log.email}
                                  </span>
                                  <span className={`text-zinc-600 ${isWrapMode ? 'hidden sm:inline' : ''}`}>|</span>
                                  <span className={`text-zinc-300 ${isWrapMode ? 'break-words' : ''}`}>{log.message}</span>
                                  {log.otp && (
                                    <>
                                      <span className="bg-emerald-400 text-black px-1.5 py-0.2 rounded font-black tracking-widest text-[11px] font-mono shadow-[0_0_12px_rgba(52,211,153,0.85)] animate-pulse flex-shrink-0">
                                        OTP: {log.otp}
                                      </span>
                                      <span className="text-emerald-400 font-bold text-[10px] flex-shrink-0 drop-shadow-[0_0_6px_rgba(52,211,153,0.6)]">[FOUND ✅]</span>
                                    </>
                                  )}
                                  {log.link && (
                                    <span className={`text-blue-400 font-bold underline font-mono drop-shadow-[0_0_8px_rgba(96,165,250,0.8)] hover:text-blue-300 transition-colors ${isWrapMode ? 'break-all' : ''}`} title={log.link}>
                                      {log.link}
                                    </span>
                                  )}
                                </div>
                              )}

                              {log.action === 'otp' && (
                                <div className={`flex items-center gap-1.5 ${isWrapMode ? 'flex-wrap min-w-0' : ''}`}>
                                  <span className="text-zinc-400">Target:</span>
                                  <span className={`text-white font-bold font-mono bg-zinc-800/90 px-1.5 py-0.2 rounded border border-zinc-700/70 shadow-sm ${isWrapMode ? 'break-all' : ''}`}>
                                    {log.email}
                                  </span>
                                  <span className={`text-zinc-600 ${isWrapMode ? 'hidden sm:inline' : ''}`}>|</span>
                                  {log.otp ? (
                                    <>
                                      <span className="bg-emerald-400 text-black px-1.5 py-0.2 rounded font-black tracking-widest text-[11px] font-mono shadow-[0_0_12px_rgba(52,211,153,0.85)] animate-pulse flex-shrink-0">
                                        OTP: {log.otp}
                                      </span>
                                      <span className="text-emerald-400 font-bold text-[10px] flex-shrink-0 drop-shadow-[0_0_6px_rgba(52,211,153,0.6)]">[FOUND ✅]</span>
                                    </>
                                  ) : (
                                    <span className="text-zinc-500 italic text-[10px]">[MENUNGGU EMAIL masuk... ⏳]</span>
                                  )}
                                </div>
                              )}

                              {log.action === 'links' && (
                                <div className={`flex items-center gap-1.5 ${isWrapMode ? 'flex-wrap min-w-0' : ''}`}>
                                  <span className="text-zinc-400">Target:</span>
                                  <span className={`text-white font-bold font-mono bg-zinc-800/90 px-1.5 py-0.2 rounded border border-zinc-700/70 shadow-sm ${isWrapMode ? 'break-all' : ''}`}>
                                    {log.email}
                                  </span>
                                  <span className={`text-zinc-600 ${isWrapMode ? 'hidden sm:inline' : ''}`}>|</span>
                                  {log.link ? (
                                    <>
                                      <span className={`text-blue-400 font-bold underline font-mono drop-shadow-[0_0_8px_rgba(96,165,250,0.8)] hover:text-blue-300 transition-colors ${isWrapMode ? 'break-all' : ''}`} title={log.link}>
                                        {log.link}
                                      </span>
                                      <span className="text-emerald-400 font-bold text-[10px] flex-shrink-0 drop-shadow-[0_0_6px_rgba(52,211,153,0.6)]">[FOUND ✅]</span>
                                    </>
                                  ) : (
                                    <span className="text-zinc-500 italic text-[10px]">[MENUNGGU TAUTAN... ⏳]</span>
                                  )}
                                </div>
                              )}

                              {log.action === 'inbox' && (
                                <div className={`flex items-center gap-1.5 ${isWrapMode ? 'flex-wrap min-w-0' : ''}`}>
                                  <span className="text-zinc-400">Target:</span>
                                  <span className={`text-white font-bold font-mono bg-zinc-800/90 px-1.5 py-0.2 rounded border border-zinc-700/70 shadow-sm ${isWrapMode ? 'break-all' : ''}`}>
                                    {log.email}
                                  </span>
                                  <span className={`text-zinc-600 ${isWrapMode ? 'hidden sm:inline' : ''}`}>|</span>
                                  <span className={`text-zinc-300 ${isWrapMode ? 'break-words' : ''}`}>{log.message}</span>
                                  {log.otp && (
                                    <>
                                      <span className="bg-emerald-400 text-black px-1.5 py-0.2 rounded font-black tracking-widest text-[11px] font-mono shadow-[0_0_12px_rgba(52,211,153,0.85)] animate-pulse flex-shrink-0">
                                        OTP: {log.otp}
                                      </span>
                                      <span className="text-emerald-400 font-bold text-[10px] flex-shrink-0 drop-shadow-[0_0_6px_rgba(52,211,153,0.6)]">[FOUND ✅]</span>
                                    </>
                                  )}
                                  {log.link && (
                                    <span className={`text-blue-400 font-bold underline font-mono drop-shadow-[0_0_8px_rgba(96,165,250,0.8)] hover:text-blue-300 transition-colors ${isWrapMode ? 'break-all' : ''}`} title={log.link}>
                                      {log.link}
                                    </span>
                                  )}
                                </div>
                              )}

                              {log.action === 'domains' && (
                                <div className={`flex items-center gap-1.5 ${isWrapMode ? 'flex-wrap min-w-0' : ''}`}>
                                  <span className={`text-teal-300 font-bold drop-shadow-[0_0_6px_rgba(45,212,191,0.5)] ${isWrapMode ? 'break-words' : ''}`}>{log.message}</span>
                                </div>
                              )}

                              {log.action === 'delete_inbox' && (
                                <div className={`flex items-center gap-1.5 ${isWrapMode ? 'flex-wrap min-w-0' : ''}`}>
                                  <span className="text-zinc-400">Target:</span>
                                  <span className={`text-white font-bold font-mono bg-zinc-800/90 px-1.5 py-0.2 rounded border border-zinc-700/70 shadow-sm ${isWrapMode ? 'break-all' : ''}`}>
                                    {log.email}
                                  </span>
                                  <span className={`text-zinc-600 ${isWrapMode ? 'hidden sm:inline' : ''}`}>|</span>
                                  <span className={`text-rose-300 ${isWrapMode ? 'break-words' : ''}`}>{log.message}</span>
                                </div>
                              )}

                              {log.action === 'message_detail' && (
                                <div className={`flex items-center gap-1.5 ${isWrapMode ? 'flex-wrap min-w-0' : ''}`}>
                                  <span className={`text-indigo-300 ${isWrapMode ? 'break-words' : ''}`}>{log.message}</span>
                                  {log.otp && (
                                    <>
                                      <span className="bg-emerald-400 text-black px-1.5 py-0.2 rounded font-black tracking-widest text-[11px] font-mono shadow-[0_0_12px_rgba(52,211,153,0.85)] animate-pulse flex-shrink-0">
                                        OTP: {log.otp}
                                      </span>
                                      <span className="text-emerald-400 font-bold text-[10px] flex-shrink-0 drop-shadow-[0_0_6px_rgba(52,211,153,0.6)]">[FOUND ✅]</span>
                                    </>
                                  )}
                                  {log.link && (
                                    <span className={`text-blue-400 font-bold underline font-mono drop-shadow-[0_0_8px_rgba(96,165,250,0.8)] hover:text-blue-300 transition-colors ${isWrapMode ? 'break-all' : ''}`} title={log.link}>
                                      {log.link}
                                    </span>
                                  )}
                                </div>
                              )}

                              {isError && (
                                <div className={`flex items-center gap-1 ${isWrapMode ? 'flex-wrap min-w-0' : ''}`}>
                                  <span className={`text-red-400 font-bold drop-shadow-[0_0_6px_rgba(248,113,113,0.6)] ${isWrapMode ? 'break-words' : ''}`}>{log.message}</span>
                                  <span className="text-red-500 font-bold text-[10px] flex-shrink-0 drop-shadow-[0_0_8px_rgba(239,68,68,0.8)]">[DITOLAK ❌]</span>
                                </div>
                              )}
                            </div>

                            {/* 6. Compact Mode Response Code & Duration */}
                            {!isWrapMode && (
                              <div className="flex items-center gap-1.5 flex-shrink-0 text-[10px]">
                                <span
                                  className={`font-bold ${
                                    log.statusCode >= 400
                                      ? 'text-rose-400 drop-shadow-[0_0_6px_rgba(244,63,94,0.7)]'
                                      : 'text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.7)]'
                                  }`}
                                >
                                  ({log.statusCode})
                                </span>
                                <span className="text-zinc-500 font-mono">{log.responseTimeMs}ms</span>
                              </div>
                            )}

                            {/* 7. Compact Mode Hover/Tap Copy Button */}
                            {!isWrapMode && (
                              <button
                                type="button"
                                onClick={() => handleCopyLogLine(log)}
                                className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-1 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded hover:scale-125 active:scale-95 transition-all duration-200 dark:hover:shadow-[0_0_8px_rgba(255,255,255,0.6)] cursor-pointer flex-shrink-0"
                                title="Salin baris log ini"
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,1)]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                    </div>
                  </div>

                    {/* Terminal Footer Bar */}
                    <div className="bg-[#151c2e] border-t-[2px] border-zinc-800 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-custom text-zinc-400">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping shadow-[0_0_6px_rgba(16,185,129,0.8)]" />
                        <span>
                          {filteredBotLogs.length} Baris Log
                          {logsFilter !== 'all' || logsSearch ? ` (dari total ${botLogs.length})` : ' (Max 300)'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="hidden sm:inline">Tekan baris untuk salin payload</span>
                        <button
                          type="button"
                          onClick={() => {
                            playSound('click');
                            terminalLogContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="px-2 py-0.5 bg-[var(--color-yellow)] text-black font-black border border-black hover:bg-yellow-300 cursor-pointer flex items-center gap-1"
                          title="Gulir ke baris log paling atas"
                        >
                          <ArrowUp className="w-3 h-3" />
                          <span>ATAS LOG</span>
                        </button>
                      </div>
                    </div>
                </div>
              </div>
            )}

            {/* 2. KELOLA DOMAIN */}
            {activeSection === 'domains' && (
              <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                  <div className="flex items-center gap-2 sm:gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-blue)] border-2 border-[var(--border-color)] flex items-center justify-center text-white shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                      <Globe className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div>
                      <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                        KELOLA DOMAIN EMAIL AKTIF
                      </h3>
                      <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                        Tambah atau hapus domain email yang tersedia di web dan API.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
                    {domains.length > 0 && (
                      <button
                        type="button"
                        onClick={handleCheckAllDomainsDns}
                        disabled={isCheckingAllDns}
                        className="brutal-btn bg-white dark:bg-zinc-800 text-black dark:text-white hover:bg-sky-50 dark:hover:bg-zinc-700 px-2.5 py-1 text-[10px] xs:text-xs font-mono-custom font-black flex items-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)] cursor-pointer disabled:opacity-60"
                        title="Cek MX & DNS seluruh domain aktif sekaligus"
                      >
                        <RefreshCw className={`w-3 h-3 ${isCheckingAllDns ? 'animate-spin' : ''}`} />
                        <span>{isCheckingAllDns ? 'MENGECEK DNS...' : 'CEK SEMUA DNS'}</span>
                      </button>
                    )}
                    <div className="text-[10px] xs:text-xs font-mono-custom font-black bg-[var(--color-yellow)] text-black px-2 xs:px-2.5 py-1 border-2 border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)]">
                      {domains.length} DOMAIN TERPASANG
                    </div>
                  </div>
                </div>

                {domainNotice && (
                  <div
                    className={`p-3 sm:p-3.5 mb-4 sm:mb-5 border-[2px] sm:border-[2.5px] border-[var(--border-color)] shadow-[2.5px_2.5px_0px_var(--shadow-color)] sm:shadow-[3px_3px_0px_var(--shadow-color)] flex items-start justify-between gap-2.5 sm:gap-3 ${
                      domainNotice.type === 'success'
                        ? 'bg-[#ecfdf5] dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200'
                        : domainNotice.type === 'error'
                        ? 'bg-[#fef2f2] dark:bg-red-950 text-red-800 dark:text-red-200'
                        : 'bg-[#eff6ff] dark:bg-sky-950 text-sky-800 dark:text-sky-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-mono-custom font-black">
                      {domainNotice.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--color-green)] flex-shrink-0" />
                      ) : domainNotice.type === 'error' ? (
                        <AlertCircle className="w-4 h-4 text-[var(--color-red)] flex-shrink-0" />
                      ) : (
                        <Info className="w-4 h-4 text-[var(--color-blue)] flex-shrink-0" />
                      )}
                      <span className="break-words">{domainNotice.message}</span>
                    </div>
                    <button
                      onClick={() => setDomainNotice(null)}
                      className="text-xs hover:opacity-70 font-bold px-1 flex-shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Add Domain Form */}
                <form onSubmit={handleAddDomainSubmit} className="space-y-2 mb-5 sm:mb-6">
                  <div className="flex flex-col sm:flex-row gap-2 sm:gap-2.5">
                    <div className="relative flex-1 min-w-0">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none font-mono text-xs sm:text-sm font-bold text-[var(--text-muted)]">
                        @
                      </div>
                      <input
                        type="text"
                        value={newDomainInput}
                        onChange={(e) => setNewDomainInput(e.target.value)}
                        placeholder="mail.domainbaru.com"
                        className="brutal-input w-full pl-8 pr-3 py-2 sm:py-2.5 text-xs sm:text-sm font-mono-custom font-bold"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isAddingDomain || !newDomainInput.trim()}
                      className="brutal-btn bg-[var(--color-green)] text-white hover:bg-emerald-600 px-4 xs:px-5 py-2 sm:py-2.5 text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 font-black cursor-pointer shadow-[2.5px_2.5px_0px_var(--shadow-color)]"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{isAddingDomain ? 'MENAMBAHKAN...' : 'TAMBAH DOMAIN'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-mono-custom font-bold text-[var(--text-main)] select-none">
                      <input
                        type="checkbox"
                        checked={isNewDomainVip}
                        onChange={(e) => setIsNewDomainVip(e.target.checked)}
                        className="w-4 h-4 accent-amber-500 rounded-none border-2 border-[var(--border-color)]"
                      />
                      <span className="flex items-center gap-1.5">
                        Jadikan Domain <strong className="text-amber-600 dark:text-amber-400 flex items-center gap-1"><Crown className="w-3.5 h-3.5 fill-amber-400 inline" /> VIP / Premium</strong>
                      </span>
                    </label>
                  </div>
                </form>

                {/* Ringkasan Statistik Pemakaian Domain */}
                {domains.length > 0 && (() => {
                  const sumReqAll = domains.reduce((acc, d) => acc + (d.totalRequests || 0), 0);
                  const sumEmailsAll = domains.reduce((acc, d) => acc + (d.totalEmailsReceived || 0), 0);
                  const topDomain = [...domains].sort(
                    (a, b) =>
                      (b.totalRequests || 0) + (b.totalEmailsReceived || 0) - ((a.totalRequests || 0) + (a.totalEmailsReceived || 0))
                  )[0];

                  return (
                    <div className="mb-4 sm:mb-5 p-3 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)] shadow-[2.5px_2.5px_0px_var(--shadow-color)] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] xs:text-[11px] font-mono-custom font-black uppercase text-[var(--text-main)] flex items-center gap-1.5">
                          <Zap className="w-3.5 h-3.5 text-[var(--color-blue)]" />
                          <span>STATISTIK PEMAKAIAN DOMAIN</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            playSound('click');
                            fetchDomains();
                            showToast('Statistik pemakaian domain disegarkan!', 'info');
                          }}
                          className="brutal-btn bg-white dark:bg-zinc-800 text-[var(--text-main)] px-2 py-0.5 text-[10px] font-mono-custom font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                        >
                          <RefreshCw className="w-2.5 h-2.5" />
                          <span>REFRESH STATS</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 xs:grid-cols-3 gap-2">
                        <div className="p-2.5 bg-sky-50/80 dark:bg-sky-950/30 border border-[var(--border-color)] border-l-[4px] border-l-[var(--color-blue)]">
                          <div className="flex items-center justify-between gap-1 mb-0.5">
                            <span className="text-[9px] font-mono-custom font-bold text-sky-900 dark:text-sky-200 uppercase">
                              TOTAL REQUEST API
                            </span>
                            <span className="px-1 py-0.2 bg-[var(--color-blue)] text-white text-[8px] font-mono-custom font-black border border-black">
                              API
                            </span>
                          </div>
                          <div className="text-sm sm:text-base font-heading font-black text-[var(--color-blue)]">
                            {sumReqAll.toLocaleString('id-ID')}
                          </div>
                        </div>

                        <div className="p-2.5 bg-emerald-50/80 dark:bg-emerald-950/30 border border-[var(--border-color)] border-l-[4px] border-l-[var(--color-green)]">
                          <div className="flex items-center justify-between gap-1 mb-0.5">
                            <span className="text-[9px] font-mono-custom font-bold text-emerald-900 dark:text-emerald-200 uppercase">
                              TOTAL EMAIL MASUK
                            </span>
                            <span className="px-1 py-0.2 bg-[var(--color-green)] text-white text-[8px] font-mono-custom font-black border border-black">
                              INBOX
                            </span>
                          </div>
                          <div className="text-sm sm:text-base font-heading font-black text-emerald-600 dark:text-emerald-400">
                            {sumEmailsAll.toLocaleString('id-ID')}
                          </div>
                        </div>

                        <div className="p-2.5 bg-amber-50/80 dark:bg-amber-950/30 border border-[var(--border-color)] border-l-[4px] border-l-[var(--color-orange)]">
                          <div className="flex items-center justify-between gap-1 mb-0.5">
                            <span className="text-[9px] font-mono-custom font-bold text-amber-900 dark:text-amber-200 uppercase">
                              DOMAIN TERAKTIF
                            </span>
                            <span className="px-1 py-0.2 bg-[var(--color-orange)] text-white text-[8px] font-mono-custom font-black border border-black">
                              TOP
                            </span>
                          </div>
                          <div className="text-xs sm:text-sm font-mono-custom font-black text-[var(--color-orange)] truncate">
                            {topDomain && ((topDomain.totalRequests || 0) > 0 || (topDomain.totalEmailsReceived || 0) > 0)
                              ? `@${topDomain.domain}`
                              : '-'}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Active Domains List */}
                {domains.length === 0 ? (
                  <div className="p-4 border-2 border-dashed border-[var(--border-color)] text-center text-xs font-mono-custom text-[var(--text-muted)] bg-[var(--bg-color)]">
                    Belum ada domain kustom yang ditambahkan. Menggunakan domain bawaan sistem.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {domains.map((domItem) => {
                      const dom = typeof domItem === 'string' ? domItem : domItem.domain;
                      const isVip = typeof domItem === 'object' ? Boolean(domItem.isVip) : false;
                      const req24h = typeof domItem === 'object' ? Number(domItem.requests24h || 0) : 0;
                      const reqTotal = typeof domItem === 'object' ? Number(domItem.totalRequests || 0) : 0;
                      const emails24h = typeof domItem === 'object' ? Number(domItem.emailsIn24h || 0) : 0;
                      const emailsTotal = typeof domItem === 'object' ? Number(domItem.totalEmailsReceived || 0) : 0;
                      const activeMsgs = typeof domItem === 'object' ? Number(domItem.activeMessages || 0) : 0;
                      const lastUsedAt = typeof domItem === 'object' ? domItem.lastUsedAt : null;
                      const trafficLevel: 'high' | 'active' | 'idle' =
                        req24h >= 50 || emails24h >= 20
                          ? 'high'
                          : reqTotal > 0 || emailsTotal > 0 || activeMsgs > 0
                          ? 'active'
                          : 'idle';
                      const dnsKey = dom.trim().toLowerCase();
                      const dnsResult = dnsCheckResults[dnsKey];
                      const isCheckingDns = Boolean(checkingDnsDomains[dnsKey]);
                      return (
                        <div
                          key={dom}
                          className={`p-3 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] sm:border-[2.5px] border-[var(--border-color)] shadow-[2.5px_2.5px_0px_var(--shadow-color)] flex flex-col gap-2.5 ${
                            isVip ? 'border-amber-400 bg-amber-50/40 dark:bg-amber-950/20' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex items-center gap-2 flex-1">
                              <span
                                className={`w-2.5 h-2.5 rounded-full flex-shrink-0 border border-black ${
                                  trafficLevel === 'high'
                                    ? 'bg-[var(--color-orange)] motion-pulse-dot'
                                    : trafficLevel === 'active'
                                    ? 'bg-[var(--color-green)] motion-pulse-dot'
                                    : 'bg-zinc-400'
                                }`}
                                title={trafficLevel === 'high' ? 'Trafik Ramai' : trafficLevel === 'active' ? 'Digunakan' : 'Belum ada aktivitas'}
                              />
                              <span className="font-mono-custom font-bold text-xs sm:text-sm truncate">
                                @{dom}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <button
                                type="button"
                                onClick={() => handleCheckDomainDns(dom)}
                                disabled={isCheckingDns}
                                className="brutal-btn bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200 hover:bg-sky-200 px-2 py-1 text-[10px] font-mono-custom font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer disabled:opacity-60"
                                title={`Cek MX & DNS @${dom}`}
                              >
                                <RefreshCw className={`w-2.5 h-2.5 ${isCheckingDns ? 'animate-spin' : ''}`} />
                                <span>{isCheckingDns ? '...' : 'DNS'}</span>
                              </button>

                              {isVip ? (
                                <button
                                  onClick={() => setDomainToToggleVip({ domain: dom, isVip: false })}
                                  className="brutal-btn bg-[var(--color-yellow)] text-black px-2 xs:px-2.5 py-1 text-[10px] xs:text-[11px] font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] hover:bg-yellow-400 cursor-pointer flex-shrink-0"
                                  title="Klik untuk ubah status ke Free"
                                >
                                  <Crown className="w-3 h-3 fill-black flex-shrink-0" />
                                  <span>VIP</span>
                                </button>
                              ) : (
                                <button
                                  onClick={() => setDomainToToggleVip({ domain: dom, isVip: true })}
                                  className="brutal-btn bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 px-2 xs:px-2.5 py-1 text-[10px] xs:text-[11px] font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] hover:bg-amber-100 dark:hover:bg-zinc-700 cursor-pointer flex-shrink-0"
                                  title="Klik untuk jadikan VIP"
                                >
                                  <span>FREE</span>
                                </button>
                              )}

                              <button
                                onClick={() => handleDeleteClick(dom)}
                                className="brutal-btn bg-[var(--color-red)] text-white hover:bg-red-600 p-1.5 text-xs flex-shrink-0 cursor-pointer shadow-[1.5px_1.5px_0px_var(--shadow-color)]"
                                title={`Hapus domain @${dom}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Usage & Request Metrics (1 Angka Jelas Per Kolom) */}
                          <div className="pt-2 border-t border-dashed border-[var(--border-color)] space-y-1.5 text-[10px] font-mono-custom">
                            <div className="grid grid-cols-2 gap-1.5">
                              <div className="px-2 py-1.5 bg-sky-50/90 dark:bg-sky-950/40 border border-sky-400/80 dark:border-sky-700">
                                <div className="text-[8px] font-black text-sky-900 dark:text-sky-200 uppercase">
                                  REQUEST API
                                </div>
                                <div className="font-black text-sm text-[var(--color-blue)]">
                                  {reqTotal.toLocaleString('id-ID')}
                                </div>
                              </div>

                              <div className="px-2 py-1.5 bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-400/80 dark:border-emerald-700">
                                <div className="text-[8px] font-black text-emerald-900 dark:text-emerald-200 uppercase">
                                  EMAIL MASUK
                                </div>
                                <div className="font-black text-sm text-emerald-700 dark:text-emerald-400">
                                  {emailsTotal.toLocaleString('id-ID')}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-[9px] px-0.5">
                              <span
                                className={`px-1.5 py-0.2 font-black border border-[var(--border-color)] uppercase ${
                                  trafficLevel === 'high'
                                    ? 'bg-[var(--color-orange)] text-white'
                                    : trafficLevel === 'active'
                                    ? 'bg-[var(--color-green)] text-white'
                                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                                }`}
                              >
                                {trafficLevel === 'high' ? 'RAMAI' : trafficLevel === 'active' ? 'DIGUNAKAN' : 'STANDBY'}
                              </span>
                              <span
                                className={`truncate font-bold ${
                                  lastUsedAt
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {lastUsedAt
                                  ? new Date(lastUsedAt).toLocaleString('id-ID', {
                                      day: '2-digit',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : 'Belum ada aktivitas'}
                              </span>
                            </div>
                          </div>

                          {dnsResult && (
                            <div
                              className={`p-2 border border-dashed text-[10px] font-mono-custom space-y-1 ${
                                dnsResult.status === 'ready'
                                  ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-500 text-emerald-950 dark:text-emerald-200'
                                  : dnsResult.status === 'no_mx'
                                  ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-500 text-amber-950 dark:text-amber-200'
                                  : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-500 text-rose-950 dark:text-rose-200'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span
                                  className={`px-1.5 py-0.2 font-black text-[9px] border border-[var(--border-color)] uppercase ${
                                    dnsResult.status === 'ready'
                                      ? 'bg-[var(--color-green)] text-white'
                                      : dnsResult.status === 'no_mx'
                                      ? 'bg-[var(--color-yellow)] text-black'
                                      : 'bg-[var(--color-red)] text-white'
                                  }`}
                                >
                                  {dnsResult.status === 'ready'
                                    ? 'MX AKTIF'
                                    : dnsResult.status === 'no_mx'
                                    ? 'MX KOSONG'
                                    : 'DNS ERROR'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDnsCheckResults((prev) => {
                                      const copy = { ...prev };
                                      delete copy[dnsKey];
                                      return copy;
                                    })
                                  }
                                  className="text-[10px] opacity-60 hover:opacity-100 cursor-pointer"
                                  title="Tutup hasil DNS"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                              <p className="font-bold break-words">{dnsResult.summary}</p>
                              {dnsResult.mxRecords.length > 0 && (
                                <div className="space-y-0.5 pt-0.5 text-[9px] opacity-90">
                                  {dnsResult.mxRecords.slice(0, 3).map((mx, idx) => (
                                    <div key={`${mx.exchange}-${idx}`} className="truncate">
                                      MX [{mx.priority}] → {mx.exchange}
                                    </div>
                                  ))}
                                </div>
                              )}
                              {dnsResult.spfRecord && (
                                <div className="text-[9px] truncate opacity-80" title={dnsResult.spfRecord}>
                                  SPF: {dnsResult.spfRecord}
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
            )}

            {/* 3. MULTI-API KEY & 1-BOT LOCK */}
            {activeSection === 'apikeys' && (
              <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                  <div className="flex items-center gap-2 sm:gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-blue)] border-2 border-[var(--border-color)] flex items-center justify-center text-white shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                      <Key className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div>
                      <h2 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                        KELOLA MULTI-API KEY & KONEKSI BOT
                      </h2>
                      <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                        Buat dan kelola API Key tanpa batas dengan judul kustom serta fitur penguncian 1 Bot / 1 SC.
                      </p>
                    </div>
                  </div>

                  <div className="text-[10px] xs:text-xs font-mono-custom font-black bg-[var(--color-yellow)] text-black px-2 xs:px-2.5 py-1 border-2 border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] self-start sm:self-auto">
                    {apiKeys.length} API KEY TERDAFTAR
                  </div>
                </div>

                {keyNotice && (
                  <div
                    className={`p-3 sm:p-3.5 mb-4 sm:mb-5 border-[2px] sm:border-[2.5px] border-[var(--border-color)] shadow-[2.5px_2.5px_0px_var(--shadow-color)] sm:shadow-[3px_3px_0px_var(--shadow-color)] flex items-start justify-between gap-2.5 sm:gap-3 ${
                      keyNotice.type === 'success'
                        ? 'bg-[#ecfdf5] dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200'
                        : keyNotice.type === 'error'
                        ? 'bg-[#fef2f2] dark:bg-red-950 text-red-800 dark:text-red-200'
                        : 'bg-[#eff6ff] dark:bg-sky-950 text-sky-800 dark:text-sky-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-mono-custom font-black">
                      {keyNotice.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--color-green)] flex-shrink-0" />
                      ) : keyNotice.type === 'error' ? (
                        <AlertCircle className="w-4 h-4 text-[var(--color-red)] flex-shrink-0" />
                      ) : (
                        <Info className="w-4 h-4 text-[var(--color-blue)] flex-shrink-0" />
                      )}
                      <span className="break-words">{keyNotice.message}</span>
                    </div>
                    <button
                      onClick={() => setKeyNotice(null)}
                      className="text-xs hover:opacity-70 font-bold px-1 flex-shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* CREATE NEW API KEY FORM */}
                <form onSubmit={handleCreateApiKey} className="p-3.5 sm:p-4 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)] space-y-3.5 mb-6">
                  <div className="flex items-center gap-1.5 text-xs font-mono-custom font-black uppercase text-[var(--color-blue)] dark:text-[var(--color-cyan)]">
                    <Plus className="w-4 h-4" />
                    <span>BUAT / GENERATE API KEY BARU</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                        Judul / Nama Bot / Klien:
                      </label>
                      <input
                        type="text"
                        value={newKeyTitle}
                        onChange={(e) => setNewKeyTitle(e.target.value)}
                        placeholder="Contoh: Bot WhatsApp V1 / SC Register VIP"
                        className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                        API Key Kustom (Opsional):
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={newKeyValue}
                          onChange={(e) => setNewKeyValue(e.target.value)}
                          placeholder="Kosongkan untuk otomatis di-generate"
                          className="brutal-input flex-1 min-w-0 px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                        />
                        <button
                          type="button"
                          onClick={handleGenerateRandomKeyInput}
                          className="brutal-btn bg-[var(--color-yellow)] text-black px-2.5 sm:px-3 py-2 text-[11px] font-black flex items-center gap-1 flex-shrink-0 cursor-pointer shadow-[2px_2px_0px_var(--shadow-color)]"
                          title="Buat nilai API key acak"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>RANDOM</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Single Bot Lock Toggle Checkbox */}
                  <label className="flex items-start gap-2.5 p-3 bg-white dark:bg-zinc-950 border-[2px] border-amber-300 dark:border-amber-700 cursor-pointer shadow-[2px_2px_0px_var(--shadow-color)]">
                    <input
                      type="checkbox"
                      checked={newKeySingleBot}
                      onChange={(e) => setNewKeySingleBot(e.target.checked)}
                      className="mt-0.5 w-4 h-4 accent-amber-500 cursor-pointer flex-shrink-0"
                    />
                    <div>
                      <span className="font-mono-custom font-black text-xs text-amber-900 dark:text-amber-200 block">
                        KUNCI 1 BOT / 1 SC (SINGLE INSTANCE LOCK)
                      </span>
                      <span className="font-mono-custom text-[10px] sm:text-[11px] text-[var(--text-muted)] block mt-0.5 leading-relaxed">
                        Jika dicentang, API Key ini akan otomatis mengikat IP / Bot pertama yang melakukan request. Script atau IP lain yang mencoba memakai key yang sama akan ditolak (403 Forbidden).
                      </span>
                    </div>
                  </label>

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={isCreatingKey || !newKeyTitle.trim()}
                      className="brutal-btn bg-[var(--color-green)] text-white hover:bg-emerald-600 px-4 xs:px-5 py-2 text-xs font-black flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-[2.5px_2.5px_0px_var(--shadow-color)]"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{isCreatingKey ? 'MEMBUAT API KEY...' : 'BUAT API KEY BARU'}</span>
                    </button>
                  </div>
                </form>

                {/* API KEYS LIST */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-1">
                    <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                      DAFTAR API KEY AKTIF & STATUS PENGUNCIAN
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playSound('click');
                        fetchApiKeys();
                      }}
                      disabled={isLoadingKeys}
                      className="text-[11px] font-mono-custom font-bold text-[var(--color-blue)] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${isLoadingKeys ? 'animate-spin-fast' : ''}`} />
                      <span>REFRESH</span>
                    </button>
                  </div>

                  {isLoadingKeys && apiKeys.length === 0 ? (
                    <div className="p-6 text-center text-xs font-mono-custom text-[var(--text-muted)] border-2 border-dashed border-[var(--border-color)]">
                      Memuat daftar API Key...
                    </div>
                  ) : apiKeys.length === 0 ? (
                    <div className="p-6 text-center text-xs font-mono-custom text-[var(--text-muted)] border-2 border-dashed border-[var(--border-color)]">
                      Belum ada API Key. Silakan gunakan formulir di atas untuk membuat API Key baru.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {apiKeys.map((keyItem) => {
                        const isKeyVisible = visibleKeyIds.has(keyItem.id);
                        const isKeyCopied = copiedKeyId === keyItem.id;

                        return (
                          <div
                            key={keyItem.id}
                            className={`p-3.5 sm:p-4 border-[2px] sm:border-[2.5px] border-[var(--border-color)] bg-white dark:bg-zinc-950 shadow-[3px_3px_0px_var(--shadow-color)] space-y-3 ${
                              !keyItem.isActive ? 'opacity-70 bg-zinc-100 dark:bg-zinc-900' : ''
                            }`}
                          >
                            {/* Title & Badges Bar */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-heading font-black text-sm sm:text-base uppercase tracking-tight text-[var(--text-main)]">
                                  {keyItem.name}
                                </h4>
                                {keyItem.isActive ? (
                                  <span className="bg-[#ecfdf5] dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 text-[9px] sm:text-[10px] font-mono-custom font-black px-2 py-0.5 border border-emerald-500">
                                    AKTIF
                                  </span>
                                ) : (
                                  <span className="bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[9px] sm:text-[10px] font-mono-custom font-black px-2 py-0.5 border border-zinc-400">
                                    NONAKTIF
                                  </span>
                                )}

                                {keyItem.isSingleBot ? (
                                  keyItem.boundIdentifier ? (
                                    <span className="bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-200 text-[9px] sm:text-[10px] font-mono-custom font-black px-2 py-0.5 border border-red-400 flex items-center gap-1">
                                      <Lock className="w-3 h-3" />
                                      <span>TERKUNCI: {keyItem.boundIdentifier}</span>
                                    </span>
                                  ) : (
                                    <span className="bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 text-[9px] sm:text-[10px] font-mono-custom font-black px-2 py-0.5 border border-amber-400 flex items-center gap-1">
                                      <Lock className="w-3 h-3" />
                                      <span>KUNCI 1-BOT: SIAP BINDING</span>
                                    </span>
                                  )
                                ) : (
                                  <span className="bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-200 text-[9px] sm:text-[10px] font-mono-custom font-black px-2 py-0.5 border border-blue-400">
                                    MULTI-BOT (BEBAS)
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2 text-[10px] font-mono-custom text-[var(--text-muted)] self-start sm:self-auto">
                                <span>Total Request: <strong className="text-[var(--text-main)]">{keyItem.totalRequests}</strong></span>
                              </div>
                            </div>

                            {/* Key Input & Copy Row */}
                            <div className="flex flex-col sm:flex-row gap-2">
                              <div className="relative flex-1 min-w-0">
                                <input
                                  type={isKeyVisible ? 'text' : 'password'}
                                  readOnly
                                  value={keyItem.key}
                                  className="brutal-input w-full font-mono-custom text-xs py-2 pl-3 pr-10 font-bold select-all bg-zinc-50 dark:bg-zinc-900"
                                />
                                <button
                                  type="button"
                                  onClick={() => toggleKeyVisibility(keyItem.id)}
                                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--text-muted)] hover:text-black dark:hover:text-white cursor-pointer"
                                  title={isKeyVisible ? 'Sembunyikan' : 'Tampilkan'}
                                >
                                  {isKeyVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleCopySingleKey(keyItem.key, keyItem.id)}
                                className={`brutal-btn px-3 py-2 text-xs flex items-center justify-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)] cursor-pointer flex-shrink-0 ${
                                  isKeyCopied
                                    ? 'bg-[var(--color-green)] text-white'
                                    : 'bg-[var(--color-blue)] text-white hover:bg-sky-600'
                                }`}
                              >
                                {isKeyCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                                <span>{isKeyCopied ? 'TERSALIN' : 'SALIN KEY'}</span>
                              </button>
                            </div>

                            {/* API Key Health Bar & Keterangan */}
                            {(() => {
                              const req24 = keyItem.requests24h || 0;
                              const ok24 = keyItem.successCount24h || 0;
                              const err24 = keyItem.errorCount24h || 0;
                              const blk24 = keyItem.blockedCount24h || 0;
                              const latency = keyItem.avgLatencyMs || 0;

                              let percent = 100;
                              let healthLabel = 'SIAP PAKAI';
                              let tone: 'good' | 'ready' | 'warn' | 'bad' | 'off' = 'ready';
                              let healthDesc = '';

                              if (!keyItem.isActive) {
                                percent = 0;
                                healthLabel = 'DIJEDA';
                                tone = 'off';
                                healthDesc = 'Key dinonaktifkan sementara — semua request bot ditolak (403).';
                              } else if (req24 === 0) {
                                percent = 100;
                                healthLabel = keyItem.totalRequests > 0 ? 'STANDBY' : 'SIAP PAKAI';
                                tone = 'ready';
                                healthDesc =
                                  keyItem.isSingleBot && !keyItem.boundIdentifier
                                    ? 'Sehat & siap mengunci IP/Bot pertama saat request masuk.'
                                    : 'Tidak ada error di log 24 jam terakhir — siap menerima trafik.';
                              } else {
                                percent = Math.round((ok24 / req24) * 100);
                                if (percent >= 90) {
                                  healthLabel = 'PRIMA';
                                  tone = 'good';
                                } else if (percent >= 60) {
                                  healthLabel = 'WASPADA';
                                  tone = 'warn';
                                } else {
                                  healthLabel = 'BERMASALAH';
                                  tone = 'bad';
                                }
                                const errPart =
                                  err24 > 0
                                    ? ` • ${err24} gagal${blk24 > 0 && keyItem.isSingleBot ? ' (termasuk blokir IP lock)' : ''}`
                                    : '';
                                healthDesc = `24 jam: ${ok24} sukses dari ${req24} request${errPart}.`;
                              }

                              const filledSegments = Math.round(percent / 10);
                              const badgeStyles: Record<typeof tone, string> = {
                                good: 'bg-[var(--color-green)] text-white',
                                ready: 'bg-[var(--color-blue)] text-white',
                                warn: 'bg-[var(--color-yellow)] text-black',
                                bad: 'bg-[var(--color-red)] text-white',
                                off: 'bg-zinc-300 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200',
                              };
                              const segmentColor: Record<typeof tone, string> = {
                                good: 'bg-[var(--color-green)]',
                                ready: 'bg-[var(--color-blue)]',
                                warn: 'bg-[var(--color-orange)]',
                                bad: 'bg-[var(--color-red)]',
                                off: 'bg-zinc-400 dark:bg-zinc-600',
                              };

                              return (
                                <div className="p-2.5 bg-[#f8fbff] dark:bg-zinc-900 border-[1.5px] border-[var(--border-color)] space-y-1.5">
                                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono-custom">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="font-black uppercase text-[var(--text-main)]">
                                        HEALTH BAR
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.2 text-[8.5px] font-black border border-black uppercase ${badgeStyles[tone]}`}
                                      >
                                        {healthLabel}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 flex-shrink-0">
                                      {latency > 0 && (
                                        <span className="px-1.5 py-0.2 bg-white dark:bg-zinc-950 border border-[var(--border-color)] text-[9px] font-bold text-[var(--text-muted)]">
                                          ~{latency}ms
                                        </span>
                                      )}
                                      <span className="font-black text-xs text-[var(--text-main)]">
                                        {percent}%
                                      </span>
                                    </div>
                                  </div>

                                  <div
                                    className="grid grid-cols-10 gap-0.5 p-0.5 bg-white dark:bg-zinc-950 border-[2px] border-[var(--border-color)] h-3.5"
                                    aria-label={`API Key health ${percent}% (${healthLabel})`}
                                  >
                                    {Array.from({ length: 10 }).map((_, idx) => (
                                      <span
                                        key={idx}
                                        className={`h-full transition-colors ${
                                          idx < filledSegments
                                            ? segmentColor[tone]
                                            : 'bg-zinc-200 dark:bg-zinc-800 opacity-50'
                                        }`}
                                      />
                                    ))}
                                  </div>

                                  <p className="text-[9.5px] xs:text-[10px] font-mono-custom text-[var(--text-muted)] leading-snug">
                                    {healthDesc}
                                  </p>
                                </div>
                              );
                            })()}

                            {/* Binding Info & Action Buttons */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-[10px] xs:text-[11px] font-mono-custom text-[var(--text-muted)] border-t border-dashed border-zinc-200 dark:border-zinc-800">
                              <div>
                                {keyItem.boundAt && (
                                  <span>Terkunci pada: {new Date(keyItem.boundAt).toLocaleString('id-ID')} | </span>
                                )}
                                <span>
                                  Terakhir dipakai:{' '}
                                  {keyItem.lastUsedAt
                                    ? `${new Date(keyItem.lastUsedAt).toLocaleString('id-ID')} (${keyItem.lastUsedIp || '-'})`
                                    : 'Belum pernah digunakan'}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5 flex-wrap">
                                {keyItem.isSingleBot && keyItem.boundIdentifier && (
                                  <button
                                    type="button"
                                    onClick={() => handleResetKeyBinding(keyItem.id, keyItem.name)}
                                    className="brutal-btn bg-[var(--color-orange)] text-white hover:bg-orange-600 px-2.5 py-1 text-[10px] font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                                    title="Lepas ikatan IP agar bisa digunakan bot lain/baru"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>RESET KUNCI</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleOpenEditKeyModal(keyItem)}
                                  className="brutal-btn bg-[var(--color-yellow)] text-black hover:bg-amber-400 px-2.5 py-1 text-[10px] font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                                  title="Edit judul, nilai API Key kustom, atau pengaturan kunci"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>EDIT</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleToggleKeyActive(keyItem.id, keyItem.isActive)}
                                  className={`brutal-btn px-2.5 py-1 text-[10px] font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer ${
                                    keyItem.isActive
                                      ? 'bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white'
                                      : 'bg-[var(--color-green)] text-white'
                                  }`}
                                >
                                  <Power className="w-3 h-3" />
                                  <span>{keyItem.isActive ? 'NONAKTIFKAN' : 'AKTIFKAN'}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    playSound('pop');
                                    setKeyToDelete(keyItem);
                                  }}
                                  className="brutal-btn bg-[var(--color-red)] text-white hover:bg-red-600 p-1.5 text-[10px] flex items-center justify-center shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                                  title="Hapus API Key ini"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 3B. LIMIT KUOTA & MASA AKTIF API KEY (MENU TERPISAH) */}
            {activeSection === 'keylimits' && (
              <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] space-y-5 w-full max-w-full overflow-hidden min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[#7c3aed] border-2 border-[var(--border-color)] flex items-center justify-center text-white shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                      <Timer className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div>
                      <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                        LIMIT KUOTA HARIAN &amp; MASA AKTIF API KEY
                      </h3>
                      <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                        Atur tanggal kedaluwarsa (expired) dan batas maksimum request per 24 jam secara terpisah per API Key.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => fetchApiKeys()}
                    className="brutal-btn bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 px-3 py-1.5 text-[10px] font-black flex items-center gap-1.5 shadow-[1.5px_1.5px_0px_var(--shadow-color)] self-start sm:self-auto cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingKeys ? 'animate-spin' : ''}`} />
                    <span>REFRESH DATA KEY</span>
                  </button>
                </div>

                {apiKeys.length === 0 ? (
                  <div className="p-6 text-center border-2 border-dashed border-[var(--border-color)] text-xs font-mono-custom text-[var(--text-muted)]">
                    Belum ada API Key terdaftar. Buat key baru di menu <strong>Multi-API Key &amp; 1-Bot</strong>.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {apiKeys.map((k) => {
                      const draft = getKeyLimitDraft(k);
                      const isExpired = Boolean(k.expiresAt && new Date(k.expiresAt).getTime() <= Date.now());
                      const used24h = Number(k.usedLast24h ?? 0);
                      const hasDailyLimit = typeof k.dailyLimit === 'number' && k.dailyLimit > 0;
                      const isQuotaFull = Boolean(hasDailyLimit && used24h >= (k.dailyLimit || 0));
                      const usagePct = hasDailyLimit
                        ? Math.min(100, Math.round((used24h / Math.max(1, k.dailyLimit || 1)) * 100))
                        : 0;
                      const isSavingThis = savingLimitKeyId === k.id;

                      return (
                        <div
                          key={k.id}
                          className={`p-3.5 sm:p-4 border-[2px] border-[var(--border-color)] shadow-[2.5px_2.5px_0px_var(--shadow-color)] space-y-3 ${
                            isExpired || isQuotaFull
                              ? 'bg-rose-50/70 dark:bg-rose-950/25'
                              : 'bg-[#f8fbff] dark:bg-zinc-900'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-dashed border-[var(--border-color)]">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-heading font-black text-sm uppercase text-[var(--text-main)]">
                                  {k.name}
                                </span>
                                <span
                                  className={`px-1.5 py-0.2 text-[9px] font-mono-custom font-black border border-black uppercase ${
                                    !k.isActive
                                      ? 'bg-zinc-500 text-white'
                                      : isExpired
                                      ? 'bg-[var(--color-red)] text-white'
                                      : isQuotaFull
                                      ? 'bg-[var(--color-orange)] text-white'
                                      : 'bg-[var(--color-green)] text-white'
                                  }`}
                                >
                                  {!k.isActive
                                    ? 'DIJEDA'
                                    : isExpired
                                    ? 'EXPIRED'
                                    : isQuotaFull
                                    ? 'KUOTA HABIS'
                                    : 'AKTIF'}
                                </span>
                                <code className="text-[10px] font-mono-custom text-[var(--color-blue)]">
                                  {k.key.slice(0, 14)}...{k.key.slice(-4)}
                                </code>
                              </div>
                            </div>

                            <div className="text-[10px] font-mono-custom text-[var(--text-muted)] flex-shrink-0">
                              Pakai 24j:{' '}
                              <strong className="text-[var(--text-main)]">
                                {used24h} / {hasDailyLimit ? `${k.dailyLimit} req` : '∞ Unlimited'}
                              </strong>
                            </div>
                          </div>

                          {hasDailyLimit && (
                            <div className="space-y-1">
                              <div className="w-full h-2.5 bg-white dark:bg-zinc-950 border border-[var(--border-color)] overflow-hidden">
                                <div
                                  style={{ width: `${usagePct}%` }}
                                  className={`h-full transition-all ${
                                    usagePct >= 100
                                      ? 'bg-[var(--color-red)]'
                                      : usagePct >= 75
                                      ? 'bg-[var(--color-orange)]'
                                      : 'bg-[var(--color-green)]'
                                  }`}
                                />
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono-custom w-full min-w-0">
                            {/* Expiry Date */}
                            <div className="space-y-1.5 min-w-0 w-full max-w-full">
                              <label className="block text-[10px] font-black uppercase text-[var(--text-main)]">
                                Tanggal Kedaluwarsa (Expired At):
                              </label>
                              <div className="w-full min-w-0 max-w-full pr-1 pb-1">
                                <input
                                  type="datetime-local"
                                  value={draft.expiresAt}
                                  onChange={(e) => setKeyLimitDraftField(k, 'expiresAt', e.target.value)}
                                  style={{ minWidth: 0, maxWidth: '100%' }}
                                  className="brutal-input block w-full min-w-0 max-w-full box-border appearance-none px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-bold"
                                />
                              </div>
                              <div className="flex items-center gap-1 flex-wrap">
                                {[
                                  { label: '+1 Hari', days: 1 },
                                  { label: '+7 Hari', days: 7 },
                                  { label: '+30 Hari', days: 30 },
                                ].map((preset) => (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() => {
                                      const target = new Date(Date.now() + preset.days * 24 * 60 * 60 * 1000);
                                      setKeyLimitDraftField(k, 'expiresAt', toDatetimeLocalValue(target.toISOString()));
                                    }}
                                    className="px-2 py-0.5 text-[9.5px] font-bold border border-[var(--border-color)] bg-white dark:bg-zinc-800 hover:bg-amber-100 dark:hover:bg-zinc-700 cursor-pointer"
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => setKeyLimitDraftField(k, 'expiresAt', '')}
                                  className="px-2 py-0.5 text-[9.5px] font-bold border border-[var(--border-color)] bg-zinc-200 dark:bg-zinc-700 cursor-pointer"
                                >
                                  Tanpa Batas
                                </button>
                              </div>
                            </div>

                            {/* Daily Limit */}
                            <div className="space-y-1.5 min-w-0 w-full max-w-full">
                              <label className="block text-[10px] font-black uppercase text-[var(--text-main)]">
                                Batas Request per 24 Jam (Kosong/0 = Unlimited):
                              </label>
                              <div className="w-full min-w-0 max-w-full pr-1 pb-1">
                                <input
                                  type="number"
                                  min={0}
                                  value={draft.dailyLimit}
                                  onChange={(e) => setKeyLimitDraftField(k, 'dailyLimit', e.target.value)}
                                  placeholder="Unlimited (mis. 500)"
                                  className="brutal-input block w-full min-w-0 max-w-full box-border px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-bold"
                                />
                              </div>
                              <div className="flex items-center gap-1 flex-wrap">
                                {['100', '500', '2000'].map((q) => (
                                  <button
                                    key={q}
                                    type="button"
                                    onClick={() => setKeyLimitDraftField(k, 'dailyLimit', q)}
                                    className="px-2 py-0.5 text-[9.5px] font-bold border border-[var(--border-color)] bg-white dark:bg-zinc-800 hover:bg-sky-100 dark:hover:bg-zinc-700 cursor-pointer"
                                  >
                                    {q}/hari
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => setKeyLimitDraftField(k, 'dailyLimit', '')}
                                  className="px-2 py-0.5 text-[9.5px] font-bold border border-[var(--border-color)] bg-zinc-200 dark:bg-zinc-700 cursor-pointer"
                                >
                                  Unlimited
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                            <span className="text-[10px] font-mono-custom text-[var(--text-muted)]">
                              Saat ini:{' '}
                              <strong>
                                {k.expiresAt
                                  ? `Exp ${new Date(k.expiresAt).toLocaleString('id-ID', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}`
                                  : 'Masa aktif selamanya'}
                              </strong>
                            </span>
                            <button
                              type="button"
                              disabled={isSavingThis}
                              onClick={() => handleSaveKeyLimits(k)}
                              className="brutal-btn bg-[#7c3aed] hover:bg-violet-700 text-white px-3.5 py-1.5 text-[10px] font-black flex items-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)] cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>{isSavingThis ? 'MENYIMPAN...' : 'SIMPAN LIMIT KEY'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 3C. CLOUDFLARE EMAIL WORKER GENERATOR (MENU TERPISAH) */}
            {activeSection === 'cfworker' && (
              <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] space-y-4 w-full max-w-full overflow-hidden min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-orange)] border-2 border-[var(--border-color)] flex items-center justify-center text-white shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                      <Globe className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div>
                      <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                        CLOUDFLARE EMAIL WORKER (SCRIPT GENERATOR)
                      </h3>
                      <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                        Template kode siap salin untuk Cloudflare Email Worker agar semua email masuk langsung diteruskan ke server Anda.
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono-custom font-black px-2.5 py-1 bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 border-2 border-[var(--border-color)] self-start sm:self-auto">
                    WEBHOOK TARGET: {origin}/api/webhook/email
                  </span>
                </div>

                {(() => {
                  const secretPreview = cfWorkerSecretInput.trim() || 'GANTI_DENGAN_WEBHOOK_SECRET_ENV_ANDA';
                  const workerScript = `// Cloudflare Email Worker -> HeyFlatimo Temp Mail
// Dependency opsional di Worker (npm install postal-mime) atau fallback raw parser built-in

export default {
  async email(message, env, ctx) {
    const endpoint = "${origin}/api/webhook/email";
    const webhookSecret = env.WEBHOOK_SECRET || "${secretPreview}";

    const rawText = await new Response(message.raw).text();
    const subject = message.headers.get("subject") || "(Tanpa Subjek)";
    const fromHeader = message.headers.get("from") || message.from;

    // Ekstraksi sederhana isi email jika belum memakai postal-mime
    const bodySplitIdx = rawText.search(/\\r?\\n\\r?\\n/);
    const rawBody = bodySplitIdx !== -1 ? rawText.slice(bodySplitIdx).trim() : rawText;

    const payload = {
      to: message.to,
      from: fromHeader,
      senderAddress: message.from,
      subject,
      text: rawBody.replace(/<[^>]+>/g, " ").replace(/\\s+/g, " ").trim(),
      html: rawBody.includes("<html") || rawBody.includes("<body") ? rawBody : undefined,
      rawSize: message.rawSize || rawText.length,
    };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-webhook-secret": webhookSecret,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error("Webhook HeyFlatimo gagal:", res.status, errText);
    }
  },
};`;

                  return (
                    <div className="space-y-4">
                      <div className="p-3 bg-[#f8fbff] dark:bg-zinc-950 border-[2px] border-[var(--border-color)] space-y-2.5 text-xs font-mono-custom">
                        <label className="block text-[10px] font-black uppercase text-[var(--text-main)]">
                          Isi Pratinjau WEBHOOK_SECRET (Opsional — untuk dimasukkan ke script di bawah):
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={cfWorkerSecretInput}
                            onChange={(e) => setCfWorkerSecretInput(e.target.value)}
                            placeholder="Kosongkan jika menggunakan env.WEBHOOK_SECRET di Cloudflare"
                            className="brutal-input flex-1 px-3 py-2 text-xs font-bold"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyToClipboard(workerScript);
                              if (ok) {
                                playSound('success');
                                setCopiedCfWorkerScript(true);
                                showToast('Script Cloudflare Email Worker berhasil disalin!', 'success');
                                setTimeout(() => setCopiedCfWorkerScript(false), 2000);
                              }
                            }}
                            className="brutal-btn bg-[var(--color-orange)] hover:bg-orange-600 text-white px-4 py-2 text-xs font-black flex items-center justify-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)] cursor-pointer flex-shrink-0"
                          >
                            {copiedCfWorkerScript ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            <span>{copiedCfWorkerScript ? 'TERSALIN!' : 'SALIN SCRIPT WORKER'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] font-mono-custom">
                        <div className="p-3 bg-white dark:bg-zinc-900 border-[2px] border-[var(--border-color)] space-y-1">
                          <div className="font-black text-[var(--text-main)] uppercase">Langkah 1 &amp; 2 di Cloudflare</div>
                          <p className="text-[var(--text-muted)] leading-relaxed">
                            1. Buka domain Anda di Cloudflare → <strong>Email → Email Routing → Email Workers</strong>.<br />
                            2. Buat Worker baru, tempel script di bawah, lalu atur secret env <code>WEBHOOK_SECRET</code> (harus sama dengan Vercel env Anda).
                          </p>
                        </div>
                        <div className="p-3 bg-white dark:bg-zinc-900 border-[2px] border-[var(--border-color)] space-y-1">
                          <div className="font-black text-[var(--text-main)] uppercase">Langkah 3 &amp; 4 Catch-All</div>
                          <p className="text-[var(--text-muted)] leading-relaxed">
                            3. Masuk ke <strong>Routing Rules → Catch-All Address</strong> → Edit → pilih Action <strong>Send to a Worker</strong>.<br />
                            4. Pastikan status Catch-All <strong>Active</strong> dan MX domain valid di menu <strong>Kelola Domain</strong>.
                          </p>
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] font-mono-custom font-black uppercase text-[var(--text-muted)] block mb-1.5">
                          Kode Script Worker (Siap Deploy di Cloudflare):
                        </span>
                        <pre className="w-full max-w-full p-3 sm:p-4 bg-zinc-950 text-emerald-300 text-[10px] sm:text-[11px] overflow-x-auto border-[2px] border-[var(--border-color)] font-mono whitespace-pre">
                          {workerScript}
                        </pre>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 4. DOKUMENTASI REST API INTERAKTIF (PLAYABLE) */}
            {activeSection === 'endpoints' && (
              <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] space-y-4 w-full max-w-full overflow-x-clip min-w-0">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 sm:pb-4 border-b-2 border-dashed border-[var(--border-color)]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-blue)] text-white border-2 border-[var(--border-color)] flex items-center justify-center shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                      <Shield className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div>
                      <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                        DOKUMENTASI ENDPOINT &amp; WEBHOOK (PLAYABLE TESTER)
                      </h3>
                      <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                        Spesifikasi teknis &amp; tombol PLAY langsung di tiap endpoint untuk menguji API Key dan melihat respon JSON nyata.
                      </p>
                    </div>
                  </div>

                  <div className="text-[10px] xs:text-xs font-mono-custom font-black px-3 py-1.5 bg-[#eff6ff] dark:bg-sky-950/60 text-[var(--color-blue)] dark:text-sky-300 border-2 border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] self-start md:self-auto flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>9 ENDPOINTS • PRIVATE &amp; INTERAKTIF</span>
                  </div>
                </div>

                {/* API Key Runner Selector Bar */}
                <div className="p-3 sm:p-4 bg-[#f8fafc] dark:bg-zinc-950 border-[2px] border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] space-y-2.5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2 text-xs font-mono-custom font-black text-[var(--text-main)] uppercase">
                      <Key className="w-4 h-4 text-[var(--color-orange)] flex-shrink-0" />
                      <span>PILIH API KEY UNTUK TOMBOL PLAY:</span>
                    </div>
                    <div className="flex items-center gap-2 flex-1 md:max-w-md min-w-0">
                      <div className="relative flex-1 min-w-0" ref={playApiKeyDropdownRef}>
                        {(() => {
                          const currentKeyVal = (playApiKeyChoice || safeKey || '').trim();
                          const keyOptions =
                            apiKeys.length > 0
                              ? apiKeys
                              : [
                                  {
                                    id: 'master-default',
                                    name: 'Master API Key',
                                    key: safeKey,
                                    isActive: true,
                                    isSingleBot: false,
                                    boundIdentifier: null,
                                  },
                                ];
                          const selectedObj =
                            keyOptions.find((k) => k.key === currentKeyVal) || keyOptions[0];

                          return (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  playSound('click');
                                  setIsPlayApiKeyDropdownOpen((prev) => !prev);
                                }}
                                aria-expanded={isPlayApiKeyDropdownOpen}
                                className="brutal-btn w-full bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-[var(--text-main)] px-3 py-2 text-xs font-mono-custom font-bold flex items-center justify-between gap-2 shadow-[2px_2px_0px_var(--shadow-color)] cursor-pointer text-left"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className={`px-1.5 py-0.2 text-[9px] font-black border border-black uppercase flex-shrink-0 ${
                                      selectedObj.isActive
                                        ? 'bg-[var(--color-green)] text-white'
                                        : 'bg-[var(--color-red)] text-white'
                                    }`}
                                  >
                                    {selectedObj.isActive ? 'AKTIF' : 'JEDA'}
                                  </span>
                                  <span className="truncate font-black">{selectedObj.name}</span>
                                  <span className="hidden xs:inline text-[10px] text-[var(--text-muted)] font-normal truncate">
                                    • {selectedObj.key.slice(0, 12)}...
                                  </span>
                                </div>
                                <ChevronDown
                                  className={`w-4 h-4 flex-shrink-0 transition-transform duration-150 ${
                                    isPlayApiKeyDropdownOpen ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>

                              {isPlayApiKeyDropdownOpen && (
                                <div className="absolute left-0 right-0 mt-2 bg-[var(--card-bg)] border-[2.5px] border-[var(--border-color)] shadow-[4px_4px_0px_var(--shadow-color)] z-40 p-1.5 space-y-1 max-h-64 overflow-y-auto">
                                  <div className="px-2 py-1 border-b border-dashed border-[var(--border-color)] flex items-center justify-between text-[10px] font-mono-custom font-black uppercase text-[var(--text-muted)]">
                                    <span>DAFTAR API KEY ({keyOptions.length})</span>
                                    <span>PILIH 1 KUNCI</span>
                                  </div>
                                  {keyOptions.map((k) => {
                                    const isSelected = k.key === selectedObj.key;
                                    return (
                                      <button
                                        key={k.id}
                                        type="button"
                                        onClick={() => {
                                          playSound('click');
                                          setPlayApiKeyChoice(k.key);
                                          setIsPlayApiKeyDropdownOpen(false);
                                        }}
                                        className={`w-full text-left px-2.5 py-2 border-[1.5px] transition-colors flex items-center justify-between gap-2 text-xs font-mono-custom cursor-pointer ${
                                          isSelected
                                            ? 'bg-[var(--color-yellow)] text-black border-[var(--border-color)] font-black'
                                            : 'bg-transparent text-[var(--text-main)] border-transparent hover:border-[var(--border-color)] hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                        }`}
                                      >
                                        <div className="min-w-0 space-y-0.5">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span
                                              className={`px-1.5 py-0.2 text-[8.5px] font-black border border-black uppercase flex-shrink-0 ${
                                                k.isActive
                                                  ? 'bg-[var(--color-green)] text-white'
                                                  : 'bg-[var(--color-red)] text-white'
                                              }`}
                                            >
                                              {k.isActive ? 'AKTIF' : 'JEDA'}
                                            </span>
                                            <span className="font-black truncate">{k.name}</span>
                                            {k.isSingleBot && (
                                              <span className="px-1 py-0.2 text-[8px] font-black border border-black bg-sky-100 text-sky-900 uppercase">
                                                {k.boundIdentifier ? '1-BOT LOCKED' : '1-BOT'}
                                              </span>
                                            )}
                                          </div>
                                          <div
                                            className={`text-[10px] truncate ${
                                              isSelected ? 'text-black/75' : 'text-[var(--text-muted)]'
                                            }`}
                                          >
                                            {k.key.slice(0, 18)}••••{k.key.slice(-4)}
                                          </div>
                                        </div>
                                        {isSelected && <Check className="w-4 h-4 flex-shrink-0" />}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                      <button
                        type="button"
                        onClick={() => fetchApiKeys()}
                        className="brutal-btn bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 px-2.5 py-2 text-[10px] font-black cursor-pointer shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0"
                        title="Refresh daftar API Key"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-[10px] sm:text-[11px] font-mono-custom text-[var(--text-muted)] leading-relaxed">
                    Tips: Klik <strong>▶ PLAY</strong> di <code>/api/v1/generate</code> terlebih dahulu — email hasil generate akan otomatis terisi ke input <code>email</code> pada endpoint <code>inbox</code>, <code>otp</code>, dan <code>links</code>.
                  </p>
                </div>

                {/* All 9 Playable Endpoint Cards */}
                <div className="space-y-3 pt-1">
                  {(() => {
                    const activePlayKey = (playApiKeyChoice || safeKey || '').trim();
                    const sampleEmail = endpointPlayParams.inbox?.email?.trim() || 'user@domain.com';
                    const sampleId = endpointPlayParams.message_detail?.id?.trim() || '<message_id>';
                    const endpointDefs: Array<{
                      id: string;
                      method: 'GET' | 'POST';
                      path: string;
                      badge: string;
                      badgeClass: string;
                      desc: string;
                      copyUrl: string;
                      curlCmd: string;
                      fields: Array<{ key: string; label: string; placeholder: string; optional?: boolean }>;
                      sampleJson: string;
                    }> = [
                      {
                        id: 'generate',
                        method: 'GET',
                        path: '/api/v1/generate',
                        badge: 'PRIVATE (x-api-key)',
                        badgeClass: 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800',
                        desc: 'Generate mailbox email sementara baru (random otomatis atau custom prefix & domain).',
                        copyUrl: `${origin}/api/v1/generate`,
                        curlCmd: `curl -X GET "${origin}/api/v1/generate" -H "x-api-key: ${activePlayKey}"`,
                        fields: [
                          { key: 'prefix', label: 'prefix', placeholder: 'opsional (cth: user1)', optional: true },
                          { key: 'domain', label: 'domain', placeholder: domains[0]?.domain ? `opsional (cth: ${domains[0].domain})` : 'opsional (cth: domain.com)', optional: true },
                        ],
                        sampleJson: `{
  "success": true,
  "email": "user1@kingoutlook.my.id",
  "prefix": "user1",
  "domain": "kingoutlook.my.id",
  "createdAt": ${Date.now()},
  "retentionHours": 72
}`,
                      },
                      {
                        id: 'inbox',
                        method: 'GET',
                        path: '/api/v1/inbox',
                        badge: 'PRIVATE (x-api-key)',
                        badgeClass: 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800',
                        desc: 'Mengambil daftar seluruh pesan email yang masuk untuk mailbox target.',
                        copyUrl: `${origin}/api/v1/inbox?email=${encodeURIComponent(sampleEmail)}`,
                        curlCmd: `curl -X GET "${origin}/api/v1/inbox?email=${sampleEmail}" -H "x-api-key: ${activePlayKey}"`,
                        fields: [
                          { key: 'email', label: 'email (wajib)', placeholder: 'user@domain.com' },
                        ],
                        sampleJson: `{
  "success": true,
  "count": 1,
  "messages": [
    {
      "id": "msg_66df1234abcd",
      "sender": "noreply@instagram.com",
      "subject": "123456 adalah kode konfirmasi akun Anda",
      "receivedAt": ${Date.now()}
    }
  ]
}`,
                      },
                      {
                        id: 'otp',
                        method: 'GET',
                        path: '/api/v1/otp',
                        badge: 'AUTO-EXTRACT OTP',
                        badgeClass: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
                        desc: 'Ekstraksi instan kode angka OTP dari subjek atau badan email terbaru.',
                        copyUrl: `${origin}/api/v1/otp?email=${encodeURIComponent(sampleEmail)}`,
                        curlCmd: `curl -X GET "${origin}/api/v1/otp?email=${sampleEmail}" -H "x-api-key: ${activePlayKey}"`,
                        fields: [
                          { key: 'email', label: 'email (wajib)', placeholder: 'user@domain.com' },
                        ],
                        sampleJson: `{
  "success": true,
  "found": true,
  "otp": "748921",
  "sender": "support@telegram.org",
  "subject": "Telegram code: 748921",
  "receivedAt": ${Date.now()}
}`,
                      },
                      {
                        id: 'links',
                        method: 'GET',
                        path: '/api/v1/links',
                        badge: 'AUTO-EXTRACT LINK',
                        badgeClass: 'bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 border-purple-300 dark:border-purple-800',
                        desc: 'Ekstraksi instan link verifikasi atau tautan aktivasi dari email terbaru.',
                        copyUrl: `${origin}/api/v1/links?email=${encodeURIComponent(sampleEmail)}`,
                        curlCmd: `curl -X GET "${origin}/api/v1/links?email=${sampleEmail}" -H "x-api-key: ${activePlayKey}"`,
                        fields: [
                          { key: 'email', label: 'email (wajib)', placeholder: 'user@domain.com' },
                        ],
                        sampleJson: `{
  "success": true,
  "found": true,
  "verificationUrl": "https://example.com/verify?token=xyz987abc123",
  "allLinks": [
    "https://example.com/verify?token=xyz987abc123"
  ],
  "sender": "auth@service.com",
  "subject": "Verifikasi Akun Anda"
}`,
                      },
                      {
                        id: 'message_detail',
                        method: 'GET',
                        path: '/api/v1/messages/[id]',
                        badge: 'DETAIL PESAN',
                        badgeClass: 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
                        desc: 'Membaca isi lengkap email (HTML/Text, lampiran, serta OTP & Link) berdasarkan ID pesan.',
                        copyUrl: `${origin}/api/v1/messages/${sampleId}`,
                        curlCmd: `curl -X GET "${origin}/api/v1/messages/${sampleId}" -H "x-api-key: ${activePlayKey}"`,
                        fields: [
                          { key: 'id', label: 'id pesan (wajib)', placeholder: '66df1234abcd...' },
                        ],
                        sampleJson: `{
  "success": true,
  "message": {
    "id": "66df1234abcd",
    "sender": "noreply@service.com",
    "subject": "Detail Pesan Lengkap",
    "otp": "748921",
    "bodyText": "Isi teks lengkap email..."
  }
}`,
                      },
                      {
                        id: 'domains',
                        method: 'GET',
                        path: '/api/v1/domains',
                        badge: 'PRIVATE (x-api-key)',
                        badgeClass: 'bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800',
                        desc: 'Daftar domain aktif (Free & VIP) yang tersedia untuk membuat alamat email.',
                        copyUrl: `${origin}/api/v1/domains`,
                        curlCmd: `curl -X GET "${origin}/api/v1/domains" -H "x-api-key: ${activePlayKey}"`,
                        fields: [],
                        sampleJson: `{
  "success": true,
  "domains": ["domain1.com", "domain2.com"]
}`,
                      },
                      {
                        id: 'stats',
                        method: 'GET',
                        path: '/api/v1/stats',
                        badge: 'PRIVATE (x-api-key)',
                        badgeClass: 'bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800',
                        desc: 'Mengambil statistik server & jumlah total pesan aktif/diterima melalui REST API.',
                        copyUrl: `${origin}/api/v1/stats`,
                        curlCmd: `curl -X GET "${origin}/api/v1/stats" -H "x-api-key: ${activePlayKey}"`,
                        fields: [],
                        sampleJson: `{
  "success": true,
  "service": "HeyFlatimo Developer API",
  "status": "online",
  "activeMessages": 12,
  "totalReceivedAllTime": 145
}`,
                      },
                      {
                        id: 'webhook_email',
                        method: 'POST',
                        path: '/api/webhook/email',
                        badge: 'WEBHOOK INBOUND',
                        badgeClass: 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800',
                        desc: 'Simulasi pengiriman email masuk dari Cloudflare Email Worker ke database MongoDB.',
                        copyUrl: `${origin}/api/webhook/email`,
                        curlCmd: `curl -X POST "${origin}/api/webhook/email" -H "Content-Type: application/json" -H "x-webhook-secret: YOUR_SECRET" -d '{"to":"${sampleEmail}","from":"bot@test.local","subject":"OTP 849201","text":"Kode OTP: 849201"}'`,
                        fields: [
                          { key: 'to', label: 'to (penerima)', placeholder: sampleEmail },
                          { key: 'from', label: 'from (pengirim)', placeholder: 'tester@heyflatimo.local' },
                          { key: 'subject', label: 'subject', placeholder: 'Kode Verifikasi: 849201' },
                          { key: 'text', label: 'text body', placeholder: 'Kode OTP Anda 849201' },
                          { key: 'secret', label: 'x-webhook-secret', placeholder: 'opsional jika diset di .env', optional: true },
                        ],
                        sampleJson: `{
  "success": true,
  "message": "Email saved successfully"
}`,
                      },
                      {
                        id: 'webhook_telegram',
                        method: 'POST',
                        path: '/api/webhook/telegram',
                        badge: 'WEBHOOK BOT',
                        badgeClass: 'bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border-cyan-300 dark:border-cyan-800',
                        desc: 'Simulasi payload webhook update dari server Telegram ke Bot Inbox & OTP Reader.',
                        copyUrl: `${origin}/api/webhook/telegram`,
                        curlCmd: `curl -X POST "${origin}/api/webhook/telegram" -H "Content-Type: application/json" -d '{"update_id":1,"message":{"chat":{"id":12345},"text":"/start"}}'`,
                        fields: [
                          { key: 'chatId', label: 'chat.id', placeholder: telegramAdminIdInput || '123456789' },
                          { key: 'text', label: 'command / text', placeholder: '/start' },
                        ],
                        sampleJson: `{
  "ok": true
}`,
                      },
                    ];

                    return endpointDefs.map((ep) => {
                      const isExpanded = expandedEndpoints.has(ep.id);
                      const isRunning = endpointRunningId === ep.id;
                      const playRes = endpointPlayResults[ep.id];
                      const values = endpointPlayParams[ep.id] || {};
                      const copiedUrlKey = `ep_${ep.id}_url`;
                      const copiedCurlKey = `ep_${ep.id}_curl`;

                      return (
                        <div
                          key={ep.id}
                          className="border-[2px] border-[var(--border-color)] bg-white dark:bg-zinc-900 shadow-[2.5px_2.5px_0px_var(--shadow-color)]"
                        >
                          <div className="p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-start sm:items-center gap-2 sm:gap-2.5 min-w-0">
                              <span
                                className={`px-2 py-0.5 text-white text-[10px] sm:text-xs font-mono-custom font-black border border-[var(--border-color)] flex-shrink-0 ${
                                  ep.method === 'POST' ? 'bg-[var(--color-orange)]' : 'bg-[var(--color-green)]'
                                }`}
                              >
                                {ep.method}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <code className="text-xs sm:text-sm font-mono-custom font-bold text-[var(--color-blue)] break-all">
                                    {ep.path}
                                  </code>
                                  <span
                                    className={`text-[9px] font-mono-custom font-bold px-1.5 py-0.2 border uppercase ${ep.badgeClass}`}
                                  >
                                    {ep.badge}
                                  </span>
                                  {playRes && (
                                    <span
                                      className={`text-[9px] font-mono-custom font-black px-1.5 py-0.2 border border-black ${
                                        playRes.ok
                                          ? 'bg-[var(--color-green)] text-white'
                                          : 'bg-[var(--color-red)] text-white'
                                      }`}
                                    >
                                      HTTP {playRes.statusCode || 'ERR'} • {playRes.latencyMs}ms
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] sm:text-[11px] font-mono-custom text-[var(--text-muted)] mt-0.5">
                                  {ep.desc}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap flex-shrink-0 self-end sm:self-auto">
                              <button
                                type="button"
                                disabled={isRunning}
                                onClick={() => handlePlayEndpoint(ep.id)}
                                className="brutal-btn bg-[var(--color-green)] hover:bg-emerald-600 text-white px-2.5 py-1 text-[10px] font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                                title="Jalankan & Uji Endpoint Sekarang"
                              >
                                {isRunning ? (
                                  <RefreshCw className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Play className="w-3 h-3 fill-current" />
                                )}
                                <span>{isRunning ? 'RUNNING...' : 'PLAY'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleCopyEndpointUrl(ep.copyUrl, copiedUrlKey)}
                                className="brutal-btn bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-black dark:text-white px-2 py-1 text-[10px] font-bold flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                                title="Salin Full URL Endpoint"
                              >
                                {copiedEndpointId === copiedUrlKey ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>SALIN URL</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleCopyEndpointCurl(ep.curlCmd, copiedCurlKey)}
                                className="brutal-btn bg-[var(--color-yellow)] hover:bg-yellow-400 text-black px-2 py-1 text-[10px] font-bold flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                                title="Salin cURL Siap Pakai"
                              >
                                {copiedCurlId === copiedCurlKey ? (
                                  <Check className="w-3 h-3" />
                                ) : (
                                  <Terminal className="w-3 h-3" />
                                )}
                                <span>cURL</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => toggleEndpointExpand(ep.id)}
                                className="brutal-btn bg-[var(--color-blue)] text-white hover:bg-sky-600 px-2 py-1 text-[10px] font-bold flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                              >
                                <span>{isExpanded ? 'TUTUP' : 'DETAIL'}</span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3 h-3" />
                                ) : (
                                  <ChevronDown className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="p-3 sm:p-4 bg-[#f8fafc] dark:bg-zinc-950 border-t-2 border-dashed border-[var(--border-color)] space-y-3 text-xs font-mono-custom">
                              {/* Parameter Runner Form */}
                              <div className="p-2.5 sm:p-3 bg-white dark:bg-zinc-900 border-[2px] border-[var(--border-color)] space-y-2.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="text-[10px] font-black uppercase text-[var(--text-main)] flex items-center gap-1.5">
                                    <Play className="w-3 h-3 text-[var(--color-green)] fill-current" />
                                    LIVE ENDPOINT RUNNER (PARAMETER):
                                  </span>
                                  <span className="text-[9px] text-[var(--text-muted)]">
                                    {ep.id.startsWith('webhook_')
                                      ? 'Mengirim POST payload simulasi'
                                      : `Header: x-api-key = ${activePlayKey.slice(0, 12)}...`}
                                  </span>
                                </div>

                                {ep.fields.length > 0 ? (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {ep.fields.map((f) => (
                                      <div key={f.key}>
                                        <label className="block text-[9.5px] font-black uppercase text-[var(--text-muted)] mb-1">
                                          {f.label}
                                        </label>
                                        <input
                                          type="text"
                                          value={values[f.key] ?? ''}
                                          onChange={(e) => updateEndpointParam(ep.id, f.key, e.target.value)}
                                          placeholder={f.placeholder}
                                          className="brutal-input w-full px-2.5 py-1.5 text-[11px] font-mono-custom font-bold"
                                        />
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="text-[10px] text-[var(--text-muted)]">
                                    Endpoint ini tidak membutuhkan query parameter tambahan. Klik <strong>▶ PLAY</strong> untuk mengeksekusi sekarang.
                                  </div>
                                )}

                                <div className="flex justify-end">
                                  <button
                                    type="button"
                                    disabled={isRunning}
                                    onClick={() => handlePlayEndpoint(ep.id)}
                                    className="brutal-btn bg-[var(--color-green)] hover:bg-emerald-600 text-white px-3 py-1.5 text-[10px] font-black flex items-center gap-1.5 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                                  >
                                    {isRunning ? (
                                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Play className="w-3.5 h-3.5 fill-current" />
                                    )}
                                    <span>{isRunning ? 'MENGIRIM REQUEST...' : `JALANKAN ${ep.path}`}</span>
                                  </button>
                                </div>
                              </div>

                              {/* Live Output Panel if Executed */}
                              {playRes && (
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span
                                        className={`px-2 py-0.5 text-[10px] font-black border border-black ${
                                          playRes.ok
                                            ? 'bg-[var(--color-green)] text-white'
                                            : 'bg-[var(--color-red)] text-white'
                                        }`}
                                      >
                                        LIVE STATUS: {playRes.statusCode || 'ERR'}
                                      </span>
                                      <span className="text-[10px] font-bold text-[var(--color-blue)]">
                                        {playRes.latencyMs}ms • {playRes.executedAt}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const ok = await copyToClipboard(JSON.stringify(playRes.body, null, 2));
                                        if (ok) {
                                          playSound('success');
                                          setCopiedPlayJsonId(ep.id);
                                          showToast('Live JSON response disalin!', 'success');
                                          setTimeout(() => setCopiedPlayJsonId(null), 2000);
                                        }
                                      }}
                                      className="brutal-btn bg-zinc-200 dark:bg-zinc-800 px-2 py-0.5 text-[9.5px] font-black flex items-center gap-1 cursor-pointer"
                                    >
                                      {copiedPlayJsonId === ep.id ? (
                                        <Check className="w-3 h-3 text-emerald-600" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                      <span>SALIN HASIL JSON</span>
                                    </button>
                                  </div>
                                  <pre
                                    className={`w-full max-w-full p-2.5 text-[10px] sm:text-[11px] overflow-x-auto border-2 border-[var(--border-color)] font-mono whitespace-pre-wrap break-all bg-zinc-950 ${
                                      playRes.ok ? 'text-emerald-300' : 'text-rose-300'
                                    }`}
                                  >
                                    {JSON.stringify(playRes.body, null, 2)}
                                  </pre>
                                </div>
                              )}

                              {/* Static Reference Example */}
                              <div>
                                <span className="text-[10px] font-black uppercase text-[var(--text-muted)] block mb-1">
                                  Contoh Referensi Respon (JSON):
                                </span>
                                <pre className="w-full max-w-full p-2.5 bg-zinc-950 text-emerald-400 text-[10px] sm:text-[11px] overflow-x-auto border border-[var(--border-color)] font-mono whitespace-pre">
                                  {ep.sampleJson}
                                </pre>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}

            {/* 5. INTEGRASI BOT TELEGRAM & INTERACTIVE TESTER */}
            {activeSection === 'telegram' && (
              <div className="space-y-6">
                {/* Bot Settings Card */}
                <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                      <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[#229ED9] border-2 border-[var(--border-color)] flex items-center justify-center text-white shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                        <Send className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div>
                        <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                          INTEGRASI BOT TELEGRAM (INBOX & OTP READER)
                        </h3>
                        <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                          Hubungkan bot Telegram resmi untuk membaca email masuk dan ekstraksi OTP real-time.
                        </p>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer select-none self-start sm:self-auto">
                      <input
                        type="checkbox"
                        checked={telegramEnabled}
                        onChange={(e) => setTelegramEnabled(e.target.checked)}
                        className="w-4 h-4 accent-[#229ED9]"
                      />
                      <span className="text-xs font-mono-custom font-black uppercase">
                        {telegramEnabled ? 'BOT TELEGRAM AKTIF' : 'BOT NONAKTIF'}
                      </span>
                    </label>
                  </div>

                  <form onSubmit={handleSaveTelegram} className="space-y-4">
                    <div>
                      <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                        Telegram Bot Token (dari @BotFather):
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1 min-w-0">
                          <input
                            type="text"
                            value={telegramBotTokenInput}
                            onChange={(e) => setTelegramBotTokenInput(e.target.value)}
                            placeholder="1234567890:ABCdefGHIjklMNOpqrSTUvwxYZ..."
                            className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={handleTestTelegramConnection}
                          disabled={isTestingTelegram || !telegramBotTokenInput.trim()}
                          className="brutal-btn bg-[#229ED9] text-white hover:bg-sky-600 px-3.5 py-2 text-xs font-black flex items-center justify-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>{isTestingTelegram ? 'MENGUJI...' : 'TES KONEKSI BOT'}</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                        ID Admin / Chat ID Telegram (Opsional):
                      </label>
                      <input
                        type="text"
                        value={telegramAdminIdInput}
                        onChange={(e) => setTelegramAdminIdInput(e.target.value)}
                        placeholder="Contoh: 123456789 (Boleh dikosongkan dulu jika belum diisi)"
                        className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                      />
                      <p className="text-[10px] font-mono-custom text-[var(--text-muted)] mt-1">
                        Jika diisi, bot admin + alert keamanan otomatis dikirim ke ID Telegram ini. Jika masih kosong, alert otomatis standby sampai ID Admin diisi.
                      </p>
                    </div>

                    {/* Alert Otomatis ke Telegram Admin */}
                    <div className="p-3 bg-[#f8fbff] dark:bg-zinc-950 border-[2px] border-[var(--border-color)] space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-dashed border-[var(--border-color)]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                            ALERT OTOMATIS KE TELEGRAM ADMIN
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[9px] font-mono-custom font-black border border-black uppercase ${
                              telegramAdminIdInput.trim()
                                ? 'bg-[var(--color-green)] text-white'
                                : 'bg-[var(--color-yellow)] text-black'
                            }`}
                          >
                            {telegramAdminIdInput.trim()
                              ? `SIAP KIRIM (${telegramAdminIdInput.trim()})`
                              : 'MENUNGGU ID ADMIN DIISI'}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isTestingTelegramAlert}
                          onClick={handleTestTelegramAlert}
                          className="brutal-btn bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 px-2.5 py-1 text-[10px] font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer self-start sm:self-auto"
                        >
                          <Zap className="w-3 h-3 text-[var(--color-orange)]" />
                          <span>{isTestingTelegramAlert ? 'MENGIRIM...' : 'TES KIRIM ALERT'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-mono-custom">
                        <label className="flex items-center gap-2 p-2 bg-white dark:bg-zinc-900 border border-[var(--border-color)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={telegramAlertLoginLock}
                            onChange={(e) => setTelegramAlertLoginLock(e.target.checked)}
                            className="w-4 h-4 accent-[#229ED9]"
                          />
                          <span className="text-[11px] font-bold">
                            Alert saat ada IP terkunci brute-force login Admin
                          </span>
                        </label>

                        <div className="flex items-center justify-between gap-2 p-2 bg-white dark:bg-zinc-900 border border-[var(--border-color)]">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={telegramAlertDbHigh}
                              onChange={(e) => setTelegramAlertDbHigh(e.target.checked)}
                              className="w-4 h-4 accent-[#229ED9]"
                            />
                            <span className="text-[11px] font-bold">Alert Kapasitas MongoDB &ge;</span>
                          </label>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={50}
                              max={98}
                              value={telegramAlertDbThreshold}
                              onChange={(e) =>
                                setTelegramAlertDbThreshold(Math.min(98, Math.max(50, Number(e.target.value) || 80)))
                              }
                              className="brutal-input w-14 px-1.5 py-0.5 text-xs font-black text-center"
                            />
                            <span className="text-[11px] font-black">%</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {telegramTestResult && (
                      <div
                        className={`p-3 border-[2px] text-xs font-mono-custom shadow-[2px_2px_0px_var(--shadow-color)] flex items-start gap-2 ${
                          telegramTestResult.success
                            ? 'bg-[#ecfdf5] dark:bg-emerald-950 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                            : 'bg-[#fef2f2] dark:bg-red-950 border-red-500 text-red-800 dark:text-red-200'
                        }`}
                      >
                        {telegramTestResult.success ? (
                          <CheckCircle2 className="w-4 h-4 text-[var(--color-green)] flex-shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-[var(--color-red)] flex-shrink-0 mt-0.5" />
                        )}
                        <div>
                          {telegramTestResult.success ? (
                            <p>
                              <strong>Koneksi Sukses!</strong> Bot ditemukan:{' '}
                              <strong>{telegramTestResult.botName}</strong> (
                              <code>@{telegramTestResult.username}</code>)
                            </p>
                          ) : (
                            <p>
                              <strong>Koneksi Gagal:</strong> {telegramTestResult.error}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Webhook Settings Row */}
                    <div className="p-3 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)] space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)] block">
                            Webhook URL Otomatis:
                          </span>
                          <code className="text-[11px] text-[var(--color-blue)] font-bold break-all">
                            {origin}/api/webhook/telegram
                          </code>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={handleSetWebhook}
                            disabled={isSettingWebhook || !telegramBotTokenInput.trim()}
                            className="brutal-btn bg-[var(--color-green)] text-white hover:bg-emerald-600 px-2.5 py-1.5 text-xs font-bold flex items-center gap-1 shadow-[2px_2px_0px_var(--shadow-color)] disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isSettingWebhook ? 'MENGHUBUNGKAN...' : 'SET WEBHOOK'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleDeleteWebhook}
                            disabled={isDeletingWebhook}
                            className="brutal-btn bg-[var(--color-red)] text-white hover:bg-red-600 px-2.5 py-1.5 text-xs font-bold flex items-center gap-1 shadow-[2px_2px_0px_var(--shadow-color)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>HAPUS</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={isSavingTelegram}
                        className="brutal-btn bg-[#229ED9] text-white hover:bg-sky-600 px-4 xs:px-6 py-2 sm:py-2.5 text-xs font-black flex items-center gap-2 cursor-pointer shadow-[2.5px_2.5px_0px_var(--shadow-color)]"
                      >
                        <Save className="w-4 h-4" />
                        <span>{isSavingTelegram ? 'MENYIMPAN...' : 'SIMPAN PENGATURAN BOT'}</span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* Two Column Layout: Code Generator & Live Interactive Tester */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-7 w-full min-w-0">
                  {/* Left Column: Code Generator for Bots */}
                  <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] flex flex-col w-full max-w-full overflow-hidden min-w-0">
                    <div className="flex flex-col xs:flex-row xs:items-center justify-between gap-2.5 mb-3 sm:mb-4 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                      <div className="flex items-center gap-2">
                        <Code2 className="w-4 h-4 sm:w-5 sm:h-5 text-[var(--color-blue)] flex-shrink-0" />
                        <h3 className="font-heading font-black text-sm xs:text-base uppercase">
                          CONTOH KODE BOT
                        </h3>
                      </div>

                      {/* Language Selector */}
                      <div className="flex gap-1 flex-wrap">
                        {(['python', 'node', 'curl', 'php'] as const).map((lang) => (
                          <button
                            key={lang}
                            onClick={() => {
                              playSound('click');
                              setActiveCodeTab(lang);
                            }}
                            className={`px-2 xs:px-2.5 py-1 text-[9px] xs:text-[10px] font-mono-custom font-black border-2 border-[var(--border-color)] uppercase transition-all ${
                              activeCodeTab === lang
                                ? 'bg-[var(--color-yellow)] text-black shadow-[1.5px_1.5px_0px_var(--shadow-color)]'
                                : 'bg-white dark:bg-zinc-800 text-[var(--text-muted)] hover:bg-slate-100'
                            }`}
                          >
                            {lang}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="relative flex-1 min-w-0">
                      <pre className="w-full max-w-full h-[280px] xs:h-[320px] sm:h-[360px] p-3 sm:p-4 bg-zinc-950 text-emerald-400 font-mono text-[10px] xs:text-[11px] sm:text-xs overflow-x-auto overflow-y-auto border-[2px] sm:border-[3px] border-[var(--border-color)] shadow-[2.5px_2.5px_0px_var(--shadow-color)] sm:shadow-[3.5px_3.5px_0px_var(--shadow-color)] whitespace-pre">
                        {codeSnippets[activeCodeTab]}
                      </pre>
                      <button
                        onClick={() => {
                          playSound('success');
                          navigator.clipboard.writeText(codeSnippets[activeCodeTab]);
                          showToast(`Kode ${activeCodeTab.toUpperCase()} berhasil disalin!`);
                        }}
                        className="absolute top-2.5 right-2.5 brutal-btn bg-[var(--color-yellow)] text-black px-2 xs:px-2.5 py-1 text-[9px] xs:text-[10px] flex items-center gap-1 font-bold shadow-[1.5px_1.5px_0px_var(--shadow-color)]"
                      >
                        <Copy className="w-3 h-3" />
                        <span>SALIN KODE</span>
                      </button>
                    </div>
                  </div>

                  {/* Right Column: Interactive Live API Tester */}
                  <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] flex flex-col w-full max-w-full overflow-hidden min-w-0">
                    <div className="flex items-center gap-2 mb-3 sm:mb-4 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                      <Terminal className="w-4 h-4 sm:w-5 sm:h-5 text-[var(--color-green)] flex-shrink-0" />
                      <h3 className="font-heading font-black text-sm xs:text-base uppercase">
                        INTERACTIVE API TESTER
                      </h3>
                    </div>

                    <div className="space-y-2.5 sm:space-y-3 mb-3 sm:mb-4">
                      <div>
                        <label className="block text-[10px] xs:text-[11px] font-bold uppercase font-mono-custom mb-1 text-[var(--text-muted)]">
                          Target Email untuk Diuji:
                        </label>
                        <input
                          type="text"
                          value={testEmail}
                          onChange={(e) => setTestEmail(e.target.value)}
                          placeholder="masukkan email atau klik Generate..."
                          className="brutal-input w-full px-3 py-2 text-xs font-mono-custom font-bold"
                        />
                      </div>

                      {/* Action Buttons */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                        <button
                          onClick={() => runTest('domains')}
                          disabled={isTesting}
                          className="brutal-btn bg-[var(--color-blue)] text-white py-1.5 sm:py-2 text-[10px] font-bold flex items-center justify-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)]"
                        >
                          <Play className="w-3 h-3" />
                          <span>DOMAINS</span>
                        </button>

                        <button
                          onClick={() => runTest('generate')}
                          disabled={isTesting}
                          className="brutal-btn bg-[var(--color-yellow)] text-black py-1.5 sm:py-2 text-[10px] font-bold flex items-center justify-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)]"
                        >
                          <Play className="w-3 h-3" />
                          <span>GENERATE</span>
                        </button>

                        <button
                          onClick={() => runTest('inbox', `email=${encodeURIComponent(testEmail)}`)}
                          disabled={isTesting || !testEmail}
                          className="brutal-btn bg-[var(--color-green)] text-white py-1.5 sm:py-2 text-[10px] font-bold flex items-center justify-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] disabled:opacity-50"
                        >
                          <Play className="w-3 h-3" />
                          <span>INBOX</span>
                        </button>

                        <button
                          onClick={() => runTest('otp', `email=${encodeURIComponent(testEmail)}`)}
                          disabled={isTesting || !testEmail}
                          className="brutal-btn bg-[var(--color-orange)] text-white py-1.5 sm:py-2 text-[10px] font-bold flex items-center justify-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] disabled:opacity-50"
                        >
                          <Play className="w-3 h-3" />
                          <span>CEK OTP</span>
                        </button>
                      </div>
                    </div>

                    {/* Output Viewer */}
                    <div className="flex-1 min-w-0 flex flex-col min-h-[180px] sm:min-h-[220px]">
                      <span className="text-[10px] font-black uppercase font-mono-custom text-[var(--text-muted)] block mb-1">
                        Respon Hasil Test (JSON Output):
                      </span>
                      <pre className="w-full max-w-full flex-1 p-2.5 sm:p-3 bg-zinc-950 text-emerald-400 font-mono text-[10px] xs:text-[11px] overflow-x-auto border-[2px] sm:border-[2.5px] border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] whitespace-pre-wrap break-all select-text">
                        {testResult ? (
                          typeof testResult === 'string' ? (
                            testResult
                          ) : (
                            JSON.stringify(testResult, null, 2)
                          )
                        ) : (
                          <span className="text-zinc-500">// Klik tombol aksi di atas untuk menguji response API secara live...</span>
                        )}
                      </pre>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 6. KREDENSIAL LOGIN ADMIN */}
            {activeSection === 'credentials' && (
              <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                <div className="flex items-center gap-2.5 sm:gap-3 mb-4 sm:mb-5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                  <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-blue)] border-2 border-[var(--border-color)] flex items-center justify-center text-white shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                    <User className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <div>
                    <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                      KREDENSIAL LOGIN ADMIN (USERNAME & PASSWORD)
                    </h3>
                    <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                      Ubah username dan password untuk masuk ke halaman Admin ini.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveCredentials} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                    <div>
                      <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                        Username Admin Baru:
                      </label>
                      <input
                        type="text"
                        value={adminUserInput}
                        onChange={(e) => setAdminUserInput(e.target.value)}
                        placeholder="admin"
                        className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                        Password Baru (Kosongkan jika tidak ingin ganti):
                      </label>
                      <input
                        type="password"
                        value={adminPassInput}
                        onChange={(e) => setAdminPassInput(e.target.value)}
                        placeholder="••••••••"
                        className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={isSavingCreds}
                      className="brutal-btn bg-[var(--color-blue)] text-white hover:bg-sky-600 px-4 xs:px-6 py-2 sm:py-2.5 text-xs font-black flex items-center gap-2 cursor-pointer shadow-[2.5px_2.5px_0px_var(--shadow-color)]"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSavingCreds ? 'MENYIMPAN...' : 'SIMPAN KREDENSIAL'}</span>
                    </button>
                  </div>
                </form>

                {/* CLOUDFLARE TURNSTILE CAPTCHA SETTINGS */}
                <div className="mt-6 pt-6 border-t-2 border-dashed border-[var(--border-color)] space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-orange)] border-2 border-[var(--border-color)] flex items-center justify-center text-white shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                        <Shield className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div>
                        <h4 className="font-heading font-black text-sm xs:text-base sm:text-lg uppercase tracking-tight text-[var(--text-main)]">
                          CLOUDFLARE TURNSTILE (CAPTCHA LOGIN ADMIN)
                        </h4>
                        <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                          Lindungi form login Admin dari bot &amp; brute-force memakai widget resmi Cloudflare Turnstile.
                        </p>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer select-none self-start sm:self-auto">
                      <input
                        type="checkbox"
                        checked={turnstileEnabledInput}
                        onChange={(e) => {
                          playSound('click');
                          setTurnstileEnabledInput(e.target.checked);
                        }}
                        className="w-4 h-4 accent-[var(--color-orange)]"
                      />
                      <span
                        className={`px-2 py-0.5 text-[10px] font-mono-custom font-black border border-[var(--border-color)] uppercase ${
                          turnstileEnabledInput
                            ? 'bg-[var(--color-green)] text-white'
                            : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {turnstileEnabledInput ? 'TURNSTILE ON' : 'TURNSTILE OFF'}
                      </span>
                    </label>
                  </div>

                  <div className="p-3 bg-sky-50/70 dark:bg-sky-950/30 border-[2px] border-sky-400/80 text-[10px] xs:text-[11px] font-mono-custom text-[var(--text-main)] space-y-1">
                    <div className="font-black uppercase text-[var(--color-blue)]">
                      Cara Mengambil Key Gratis di Cloudflare:
                    </div>
                    <p className="text-[var(--text-muted)] leading-relaxed">
                      1. Masuk ke <strong>Cloudflare Dashboard &rarr; Turnstile &rarr; Add Widget</strong>.<br />
                      2. Masukkan hostname domain website Anda (mode <em>Managed</em> / <em>Non-interactive</em>).<br />
                      3. Salin <strong>Site Key</strong> &amp; <strong>Secret Key</strong> di bawah, centang <strong>TURNSTILE ON</strong>, lalu klik Simpan. (Opsional: bisa juga lewat <code>NEXT_PUBLIC_TURNSTILE_SITE_KEY</code> &amp; <code>TURNSTILE_SECRET_KEY</code> di file env).
                    </p>
                  </div>

                  <form onSubmit={handleSaveTurnstile} className="space-y-3.5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                      <div>
                        <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                          Cloudflare Site Key:
                        </label>
                        <input
                          type="text"
                          value={turnstileSiteKeyInput}
                          onChange={(e) => setTurnstileSiteKeyInput(e.target.value)}
                          placeholder="0x4AAAAAAA..."
                          className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                          Cloudflare Secret Key {turnstileHasSecret ? '(Sudah Tersimpan)' : ''}:
                        </label>
                        <input
                          type="password"
                          value={turnstileSecretKeyInput}
                          onChange={(e) => setTurnstileSecretKeyInput(e.target.value)}
                          placeholder={
                            turnstileHasSecret
                              ? 'Kosongkan jika tidak ingin mengubah Secret Key'
                              : '0x4AAAAAAA...'
                          }
                          className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={isSavingTurnstile}
                        className="brutal-btn bg-[var(--color-orange)] text-white hover:bg-orange-600 px-4 xs:px-6 py-2 sm:py-2.5 text-xs font-black flex items-center gap-2 cursor-pointer shadow-[2.5px_2.5px_0px_var(--shadow-color)]"
                      >
                        <Save className="w-4 h-4" />
                        <span>{isSavingTurnstile ? 'MENYIMPAN...' : 'SIMPAN PENGATURAN TURNSTILE'}</span>
                      </button>
                    </div>
                  </form>
                </div>

                {/* RIWAYAT LOGIN ADMIN & PEMBUKA KUNCI BRUTE-FORCE (ANTI LOCKOUT) */}
                <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-blue)] border-2 border-[var(--border-color)] flex items-center justify-center text-white shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                        <Shield className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <div>
                        <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                          RIWAYAT LOGIN ADMIN &amp; ANTI LOCKOUT
                        </h3>
                        <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                          Pantau percobaan masuk Admin &amp; buka blokir brute-force 15 menit secara instan jika diperlukan.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
                      <button
                        type="button"
                        disabled={isLoadingSecurity}
                        onClick={() => fetchAdminSecurity()}
                        className="brutal-btn bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-black dark:text-white px-2.5 py-1.5 text-[10px] font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isLoadingSecurity ? 'animate-spin' : ''}`} />
                        <span>REFRESH</span>
                      </button>
                      <button
                        type="button"
                        disabled={isClearingLocks}
                        onClick={() => handleClearLoginLocks()}
                        className="brutal-btn bg-[var(--color-green)] hover:bg-emerald-600 text-white px-2.5 py-1.5 text-[10px] font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{isClearingLocks ? 'MEMBUKA...' : 'BERSIHKAN LOCKOUT IP'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Active Brute-Force Locked IPs */}
                  <div className="p-3 bg-[#f8fbff] dark:bg-zinc-950 border-[2px] border-[var(--border-color)] space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono-custom font-black uppercase">
                      <span>STATUS IP TERKUNCI BRUTE-FORCE SAAT INI:</span>
                      <span
                        className={`px-2 py-0.5 border border-black text-[10px] ${
                          lockedLoginIps.length > 0
                            ? 'bg-[var(--color-red)] text-white'
                            : 'bg-[var(--color-green)] text-white'
                        }`}
                      >
                        {lockedLoginIps.length} IP TERKUNCI
                      </span>
                    </div>

                    {lockedLoginIps.length === 0 ? (
                      <p className="text-[11px] font-mono-custom text-[var(--text-muted)]">
                        Tidak ada IP yang sedang diblokir karena salah sandi berulang kali.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {lockedLoginIps.map((entry) => (
                          <div
                            key={entry.ip}
                            className="p-2 bg-white dark:bg-zinc-900 border border-[var(--border-color)] flex items-center justify-between gap-2 text-xs font-mono-custom"
                          >
                            <div>
                              <strong className="text-[var(--color-red)]">{entry.ip}</strong>
                              <span className="ml-2 text-[10px] text-[var(--text-muted)]">
                                Gagal {entry.count}x • Sisa ±{Math.max(1, Math.ceil(entry.remainingMs / 60000))} menit
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleClearLoginLocks(entry.ip)}
                              className="brutal-btn bg-[var(--color-yellow)] text-black px-2 py-0.5 text-[10px] font-black cursor-pointer"
                            >
                              BUKA BLOKIR
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Login Audit History */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                        CATATAN LOGIN TERBARU ({loginHistory.length}):
                      </span>
                      {loginHistory.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearLoginHistory}
                          className="text-[10px] font-mono-custom font-bold text-[var(--color-red)] hover:underline cursor-pointer flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Hapus Riwayat</span>
                        </button>
                      )}
                    </div>

                    {loginHistory.length === 0 ? (
                      <div className="p-3 text-center text-[11px] font-mono-custom text-[var(--text-muted)] border-2 border-dashed border-[var(--border-color)]">
                        Belum ada catatan login yang terekam sejak pembaruan ini.
                      </div>
                    ) : (
                      <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                        {loginHistory.map((item) => {
                          const badgeMap: Record<string, string> = {
                            success: 'bg-[var(--color-green)] text-white',
                            wrong_password: 'bg-[var(--color-orange)] text-white',
                            turnstile_failed: 'bg-[var(--color-yellow)] text-black',
                            locked: 'bg-[var(--color-red)] text-white',
                          };
                          return (
                            <div
                              key={item.id}
                              className="p-2.5 bg-white dark:bg-zinc-900 border-[2px] border-[var(--border-color)] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px] font-mono-custom"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span
                                    className={`px-1.5 py-0.2 text-[9px] font-black border border-black uppercase ${
                                      badgeMap[item.status] || 'bg-zinc-200 text-black'
                                    }`}
                                  >
                                    {item.status.replace('_', ' ')}
                                  </span>
                                  <strong className="text-[var(--text-main)]">{item.username}</strong>
                                  <span className="text-[var(--color-blue)] font-bold">IP: {item.ip}</span>
                                </div>
                                <div className="text-[10px] text-[var(--text-muted)] truncate">{item.detail}</div>
                              </div>
                              <div className="text-[10px] text-[var(--text-muted)] flex-shrink-0">
                                {new Date(item.timestamp).toLocaleString('id-ID', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  second: '2-digit',
                                  hour12: false,
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 7. KODE AKSES WEB TMAIL */}
            {activeSection === 'access' && (
              <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                  <div className="flex items-center gap-2 sm:gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-yellow)] text-black border-2 border-[var(--border-color)] flex items-center justify-center shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                      <Lock className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div>
                      <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                        KODE AKSES WEB TMAIL (ACCESS GATE)
                      </h3>
                      <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                        Kunci halaman depan website agar hanya pengguna yang punya passcode yang bisa masuk.
                      </p>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer select-none self-start sm:self-auto">
                    <input
                      type="checkbox"
                      checked={accessEnabled}
                      onChange={(e) => {
                        const next = e.target.checked;
                        playSound('click');
                        setAccessEnabled(next);
                        if (autoSaveAdminToggles) {
                          handleSaveAccess(undefined, next);
                        }
                      }}
                      className="w-4 h-4 accent-[var(--color-blue)]"
                    />
                    <span className="text-xs font-mono-custom font-black uppercase">
                      {accessEnabled ? 'PROTEKSI AKSES AKTIF' : 'PROTEKSI NONAKTIF'}
                    </span>
                  </label>
                </div>

                <form onSubmit={handleSaveAccess} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                    <div>
                      <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                        Kode Akses / Sandi Masuk Pengunjung:
                      </label>
                      <input
                        type="text"
                        value={accessKeyInput}
                        onChange={(e) => setAccessKeyInput(e.target.value)}
                        placeholder="Contoh: HEYFLATIMO-VIP-2026"
                        className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                        Pesan Petunjuk untuk Pengunjung (Opsional):
                      </label>
                      <input
                        type="text"
                        value={accessMessageInput}
                        onChange={(e) => setAccessMessageInput(e.target.value)}
                        placeholder="Masukkan kode akses dari admin Telegram..."
                        className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={isSavingAccess}
                      className="brutal-btn bg-[var(--color-green)] text-white hover:bg-emerald-600 px-4 xs:px-6 py-2 sm:py-2.5 text-xs font-black flex items-center gap-2 cursor-pointer shadow-[2.5px_2.5px_0px_var(--shadow-color)]"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSavingAccess ? 'MENYIMPAN...' : 'SIMPAN PENGATURAN AKSES'}</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* 8. KUSTOM TEKS BANNER & HEADER UTAMA */}
            {activeSection === 'hero' && (
              <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                  <div className="flex items-center gap-2 sm:gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-yellow)] text-black border-2 border-[var(--border-color)] flex items-center justify-center shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                      <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-black" />
                    </div>
                    <div>
                      <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                        KUSTOM TEKS BANNER & HEADER UTAMA
                      </h3>
                      <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                        Sesuaikan badge, judul banner, warna highlight biru, dan deskripsi pada halaman depan website.
                      </p>
                    </div>
                  </div>

                  <div className="text-[10px] xs:text-xs font-mono-custom font-black px-2.5 py-1 bg-[var(--color-blue)] text-white border-2 border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] self-start sm:self-auto flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>REALTIME WEB DISPLAY</span>
                  </div>
                </div>

                {/* Live Preview Box */}
                <div className="mb-5 p-4 sm:p-5 bg-white dark:bg-zinc-900 border-[2.5px] border-[var(--border-color)] shadow-[3px_3px_0px_var(--shadow-color)]">
                  <div className="flex items-center justify-between pb-2 mb-3 border-b border-dashed border-[var(--border-color)] text-[10px] font-mono-custom font-bold text-[var(--text-muted)] uppercase">
                    <span>LIVE PREVIEW TAMPILAN HEADER WEB:</span>
                    <span className="text-[var(--color-blue)] font-black">HASIL LANGSUNG</span>
                  </div>
                  <div className="text-center py-2 px-2">
                    {heroBadgeInput.trim() && (
                      <div className="inline-flex items-center gap-1.5 brutal-badge bg-[var(--color-yellow)] text-black px-2.5 py-0.5 sm:py-1 text-[9px] xs:text-[10px] sm:text-[11px] mb-2 font-mono-custom uppercase tracking-wide max-w-full truncate border-2 border-black">
                        <Sparkles className="w-3 h-3 text-[var(--color-orange)] flex-shrink-0" />
                        <span className="truncate">{heroBadgeInput.trim()}</span>
                      </div>
                    )}
                    <h2 className="font-heading text-lg xs:text-xl sm:text-2xl md:text-3xl font-black uppercase tracking-tight text-[var(--text-main)] mb-1.5">
                      {heroTitlePrefixInput.trim()}{' '}
                      {heroTitleHighlightInput.trim() && (
                        <span className="text-[var(--color-blue)]">{heroTitleHighlightInput.trim()}</span>
                      )}
                    </h2>
                    {heroSubtitleInput.trim() && (
                      <p className="text-[var(--text-muted)] font-mono-custom text-[11px] xs:text-xs max-w-lg mx-auto leading-relaxed">
                        {heroSubtitleInput.trim()}
                      </p>
                    )}
                  </div>
                </div>

                {/* Form Input Customization */}
                <form onSubmit={handleSaveHeroHeader} className="space-y-4">
                  <div>
                    <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                      1. Teks Badge Atas (Kuning):
                    </label>
                    <input
                      type="text"
                      value={heroBadgeInput}
                      onChange={(e) => setHeroBadgeInput(e.target.value)}
                      placeholder="DISPOSABLE INBOX SYSTEM"
                      className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                    />
                    <p className="text-[10px] font-mono-custom text-[var(--text-muted)] mt-1">
                      Label kotak kuning kecil di atas judul utama (kosongkan jika tidak ingin menampilkan badge).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                    <div>
                      <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                        2. Judul Utama (Teks Biasa / Prefix):
                      </label>
                      <input
                        type="text"
                        value={heroTitlePrefixInput}
                        onChange={(e) => setHeroTitlePrefixInput(e.target.value)}
                        placeholder="TEMPORARY"
                        className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                      />
                      <p className="text-[10px] font-mono-custom text-[var(--text-muted)] mt-1">
                        Kata pembuka judul utama sebelum teks highlight.
                      </p>
                    </div>

                    <div>
                      <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                        3. Judul Highlight (Warna Biru):
                      </label>
                      <input
                        type="text"
                        value={heroTitleHighlightInput}
                        onChange={(e) => setHeroTitleHighlightInput(e.target.value)}
                        placeholder="INBOX"
                        className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold text-[var(--color-blue)]"
                      />
                      <p className="text-[10px] font-mono-custom text-[var(--text-muted)] mt-1">
                        Kata akhir yang disorot dengan warna biru khas HeyFlatimo.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                      4. Subtitle / Deskripsi Header:
                    </label>
                    <textarea
                      rows={2}
                      value={heroSubtitleInput}
                      onChange={(e) => setHeroSubtitleInput(e.target.value)}
                      placeholder="Terima kode OTP & verifikasi instan. Otomatis terhapus, aman & tanpa data pribadi."
                      className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                    />
                    <p className="text-[10px] font-mono-custom text-[var(--text-muted)] mt-1">
                      Deskripsi penjelasan di bawah judul utama pada halaman depan.
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 flex-wrap">
                    <button
                      type="button"
                      onClick={handleResetHeroHeader}
                      className="brutal-btn bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)] cursor-pointer hover:bg-zinc-300"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>RESET DEFAULT</span>
                    </button>

                    <button
                      type="submit"
                      disabled={isSavingHeroHeader}
                      className="brutal-btn bg-[var(--color-blue)] text-white hover:bg-sky-600 px-4 xs:px-6 py-2 sm:py-2.5 text-xs font-black flex items-center gap-2 cursor-pointer shadow-[2.5px_2.5px_0px_var(--shadow-color)]"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSavingHeroHeader ? 'MENYIMPAN...' : 'SIMPAN TEKS HEADER'}</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* 8B. WELCOME LOADING SCREEN (ON / OFF) */}
            {activeSection === 'welcome' && (
              <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                  <div className="flex items-center gap-2 sm:gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-yellow)] text-black border-2 border-[var(--border-color)] flex items-center justify-center shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                      <Power className="w-4 h-4 sm:w-5 sm:h-5 text-black" />
                    </div>
                    <div>
                      <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                        WELCOME LOADING SCREEN (ARCADE INTRO)
                      </h3>
                      <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                        Atur apakah layar loading intro Arcade ditampilkan saat pengunjung membuka web atau langsung masuk ke inbox.
                      </p>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer select-none self-start sm:self-auto">
                    <input
                      type="checkbox"
                      checked={welcomeEnabled}
                      onChange={(e) => {
                        const next = e.target.checked;
                        playSound('click');
                        setWelcomeEnabled(next);
                        if (autoSaveAdminToggles) {
                          handleSaveWelcomeScreen(undefined, next);
                        }
                      }}
                      className="w-4 h-4 accent-[var(--color-green)]"
                    />
                    <span className="text-xs font-mono-custom font-black uppercase">
                      {welcomeEnabled ? 'WELCOME SCREEN ON' : 'WELCOME SCREEN OFF'}
                    </span>
                  </label>
                </div>

                <form onSubmit={handleSaveWelcomeScreen} className="space-y-4">
                  {/* Pilihan ON / OFF */}
                  <div className="p-3 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)] space-y-2.5">
                    <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom text-[var(--text-main)]">
                      Status Tampilan Loading Screen Welcome:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          playSound('click');
                          setWelcomeEnabled(true);
                          if (autoSaveAdminToggles) {
                            handleSaveWelcomeScreen(undefined, true);
                          }
                        }}
                        className={`p-3 text-left border-[2px] transition-all cursor-pointer flex flex-col justify-between ${
                          welcomeEnabled
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-[var(--color-green)] shadow-[2.5px_2.5px_0px_var(--shadow-color)]'
                            : 'bg-white dark:bg-zinc-900 border-[var(--border-color)] opacity-75 hover:opacity-100 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                            ON (AKTIF)
                          </span>
                          <span className="bg-[var(--color-green)] text-white text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] uppercase">
                            TAMPILKAN
                          </span>
                        </div>
                        <p className="text-[10px] font-mono-custom text-[var(--text-muted)] leading-relaxed">
                          Menampilkan layar loading animasi Arcade Welcome sebelum masuk ke halaman utama email sementara.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playSound('click');
                          setWelcomeEnabled(false);
                          if (autoSaveAdminToggles) {
                            handleSaveWelcomeScreen(undefined, false);
                          }
                        }}
                        className={`p-3 text-left border-[2px] transition-all cursor-pointer flex flex-col justify-between ${
                          !welcomeEnabled
                            ? 'bg-rose-50 dark:bg-rose-950/60 border-[var(--color-red)] shadow-[2.5px_2.5px_0px_var(--shadow-color)]'
                            : 'bg-white dark:bg-zinc-900 border-[var(--border-color)] opacity-75 hover:opacity-100 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                            OFF (NONAKTIF)
                          </span>
                          <span className="bg-[var(--color-red)] text-white text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] uppercase">
                            LEWATI
                          </span>
                        </div>
                        <p className="text-[10px] font-mono-custom text-[var(--text-muted)] leading-relaxed">
                          Langsung membuka halaman utama inbox tanpa loading screen welcome (bebas spam saat masuk web).
                        </p>
                      </button>
                    </div>
                  </div>

                  {/* Frekuensi jika ON */}
                  <div className={`p-3 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)] space-y-2 transition-opacity ${!welcomeEnabled ? 'opacity-50 pointer-events-none' : ''}`}>
                    <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom text-[var(--text-main)]">
                      Frekuensi Kemunculan (Saat Status ON):
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          playSound('click');
                          setWelcomeDisplayModeInput('once_per_session');
                        }}
                        className={`p-2.5 sm:p-3 text-left border-[2px] transition-all cursor-pointer flex flex-col justify-between ${
                          welcomeDisplayModeInput === 'once_per_session'
                            ? 'bg-sky-50 dark:bg-sky-950/60 border-[var(--color-blue)] shadow-[2.5px_2.5px_0px_var(--shadow-color)]'
                            : 'bg-white dark:bg-zinc-900 border-[var(--border-color)] opacity-75 hover:opacity-100 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                            1x Per Sesi Tab
                          </span>
                          <span className="bg-[var(--color-blue)] text-white text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] uppercase">
                            SESSION
                          </span>
                        </div>
                        <p className="text-[10px] font-mono-custom text-[var(--text-muted)] leading-relaxed">
                          Muncul 1 kali per sesi tab/browser (SessionStorage). Jika buka tab baru, akan muncul lagi.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playSound('click');
                          setWelcomeDisplayModeInput('once_per_device');
                        }}
                        className={`p-2.5 sm:p-3 text-left border-[2px] transition-all cursor-pointer flex flex-col justify-between ${
                          welcomeDisplayModeInput === 'once_per_device'
                            ? 'bg-sky-50 dark:bg-sky-950/60 border-[var(--color-blue)] shadow-[2.5px_2.5px_0px_var(--shadow-color)]'
                            : 'bg-white dark:bg-zinc-900 border-[var(--border-color)] opacity-75 hover:opacity-100 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                            1x Per Perangkat
                          </span>
                          <span className="bg-[var(--color-green)] text-white text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] uppercase">
                            ANTI SPAM
                          </span>
                        </div>
                        <p className="text-[10px] font-mono-custom text-[var(--text-muted)] leading-relaxed">
                          Muncul hanya 1 kali per browser/perangkat (LocalStorage). Tidak muncul lagi saat buka tab baru.
                        </p>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                    <Link
                      href="/preview-welcome"
                      target="_blank"
                      onClick={() => playSound('click')}
                      className="brutal-btn bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white px-3.5 py-2 text-xs font-black flex items-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>PREVIEW ANIMASI</span>
                    </Link>

                    <button
                      type="submit"
                      disabled={isSavingWelcomeScreen}
                      className="brutal-btn bg-[var(--color-blue)] text-white hover:bg-sky-600 px-4 xs:px-6 py-2 sm:py-2.5 text-xs font-black flex items-center gap-2 cursor-pointer shadow-[2.5px_2.5px_0px_var(--shadow-color)]"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSavingWelcomeScreen ? 'MENYIMPAN...' : 'SIMPAN PENGATURAN WELCOME'}</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* 8C. KARAKTER & ARENA WEB (ON / OFF) */}
            {activeSection === 'characters' && (
              <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                  <div className="flex items-center gap-2 sm:gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 bg-pink-500 text-white border-2 border-[var(--border-color)] flex items-center justify-center shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                      <Crown className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                        KARAKTER &amp; ARENA WEB (ON / OFF)
                      </h3>
                      <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                        Aktifkan atau nonaktifkan seluruh karakter animasi di halaman utama (Neko, Giyu, Shiba, Spiderman, Roster &amp; Arena Muzan).
                      </p>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer select-none self-start sm:self-auto">
                    <input
                      type="checkbox"
                      checked={charactersEnabled}
                      onChange={(e) => {
                        const next = e.target.checked;
                        playSound('click');
                        setCharactersEnabled(next);
                        if (autoSaveAdminToggles) {
                          handleSaveCharacters(undefined, next);
                        }
                      }}
                      className="w-4 h-4 accent-pink-500"
                    />
                    <span className="text-xs font-mono-custom font-black uppercase">
                      {charactersEnabled ? 'KARAKTER ON' : 'KARAKTER OFF'}
                    </span>
                  </label>
                </div>

                <form onSubmit={handleSaveCharacters} className="space-y-4">
                  <div className="p-3 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)] space-y-2.5">
                    <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom text-[var(--text-main)]">
                      Status Tampilan Karakter di Website:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          playSound('click');
                          setCharactersEnabled(true);
                          if (autoSaveAdminToggles) {
                            handleSaveCharacters(undefined, true);
                          }
                        }}
                        className={`p-3 text-left border-[2px] transition-all cursor-pointer flex flex-col justify-between ${
                          charactersEnabled
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-[var(--color-green)] shadow-[2.5px_2.5px_0px_var(--shadow-color)]'
                            : 'bg-white dark:bg-zinc-900 border-[var(--border-color)] opacity-75 hover:opacity-100 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                            ON (AKTIF)
                          </span>
                          <span className="bg-[var(--color-green)] text-white text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] uppercase">
                            TAMPILKAN
                          </span>
                        </div>
                        <p className="text-[10px] font-mono-custom text-[var(--text-muted)] leading-relaxed">
                          Menampilkan Squad Diorama (Neko, Giyu, Shiba), Spiderman gantung, tombol Roster Pahlawan, dan Battle HUD Arena Muzan.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playSound('click');
                          setCharactersEnabled(false);
                          if (autoSaveAdminToggles) {
                            handleSaveCharacters(undefined, false);
                          }
                        }}
                        className={`p-3 text-left border-[2px] transition-all cursor-pointer flex flex-col justify-between ${
                          !charactersEnabled
                            ? 'bg-rose-50 dark:bg-rose-950/60 border-[var(--color-red)] shadow-[2.5px_2.5px_0px_var(--shadow-color)]'
                            : 'bg-white dark:bg-zinc-900 border-[var(--border-color)] opacity-75 hover:opacity-100 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                            OFF (NONAKTIF)
                          </span>
                          <span className="bg-[var(--color-red)] text-white text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] uppercase">
                            BERSIH / MINIMAL
                          </span>
                        </div>
                        <p className="text-[10px] font-mono-custom text-[var(--text-muted)] leading-relaxed">
                          Menyembunyikan semua karakter, dialog, dan battle arena sehingga tampilan inbox lebih bersih, ringan, dan fokus.
                        </p>
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={isSavingCharacters}
                      className="brutal-btn bg-pink-500 text-white hover:bg-pink-600 px-4 xs:px-6 py-2 sm:py-2.5 text-xs font-black flex items-center gap-2 cursor-pointer shadow-[2.5px_2.5px_0px_var(--shadow-color)]"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSavingCharacters ? 'MENYIMPAN...' : 'SIMPAN PENGATURAN KARAKTER'}</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* 9. POP-UP PENGUMUMAN / BROADCAST */}
            {activeSection === 'announcement' && (
              <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                  <div className="flex items-center gap-2 sm:gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-purple)] text-white border-2 border-[var(--border-color)] flex items-center justify-center shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                      <Megaphone className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div>
                      <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                        POP-UP PENGUMUMAN / BROADCAST
                      </h3>
                      <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                        Tampilkan modal pesan atau informasi penting kepada pengunjung web.
                      </p>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer select-none self-start sm:self-auto">
                    <input
                      type="checkbox"
                      checked={announcementEnabled}
                      onChange={(e) => {
                        const next = e.target.checked;
                        playSound('click');
                        setAnnouncementEnabled(next);
                        if (autoSaveAdminToggles) {
                          handleSaveAnnouncement(undefined, next);
                        }
                      }}
                      className="w-4 h-4 accent-[var(--color-purple)]"
                    />
                    <span className="text-xs font-mono-custom font-black uppercase">
                      {announcementEnabled ? 'PENGUMUMAN AKTIF' : 'PENGUMUMAN MATI'}
                    </span>
                  </label>
                </div>

                <form onSubmit={handleSaveAnnouncement} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                    <div>
                      <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                        Tag Kategori (Badge):
                      </label>
                      <input
                        type="text"
                        value={announcementTagInput}
                        onChange={(e) => setAnnouncementTagInput(e.target.value)}
                        placeholder="UPDATE / INFO / PENTING"
                        className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                        Judul Pengumuman:
                      </label>
                      <input
                        type="text"
                        value={announcementTitleInput}
                        onChange={(e) => setAnnouncementTitleInput(e.target.value)}
                        placeholder="Contoh: Pembaruan Server & Penambahan Domain Baru"
                        className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                      Isi Pesan Pengumuman:
                    </label>
                    <textarea
                      rows={3}
                      value={announcementContentInput}
                      onChange={(e) => setAnnouncementContentInput(e.target.value)}
                      placeholder="Tuliskan isi pengumuman lengkap di sini..."
                      className="brutal-input w-full px-3 py-2 text-xs sm:text-sm font-mono-custom font-bold"
                    />
                  </div>

                  {/* Frekuensi & Aturan Kemunculan Pop-Up */}
                  <div className="p-3 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)] space-y-2">
                    <label className="block text-[11px] xs:text-xs font-black uppercase font-mono-custom text-[var(--text-main)]">
                      Aturan & Frekuensi Kemunculan Pop-Up:
                    </label>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {/* Opsi 1: once_per_device */}
                      <button
                        type="button"
                        onClick={() => {
                          playSound('click');
                          setAnnouncementDisplayModeInput('once_per_device');
                        }}
                        className={`p-2.5 sm:p-3 text-left border-[2px] transition-all cursor-pointer flex flex-col justify-between ${
                          announcementDisplayModeInput === 'once_per_device'
                            ? 'bg-purple-50 dark:bg-purple-950/60 border-[var(--color-purple)] shadow-[2.5px_2.5px_0px_var(--shadow-color)]'
                            : 'bg-white dark:bg-zinc-900 border-[var(--border-color)] opacity-75 hover:opacity-100 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                            1x Per Perangkat
                          </span>
                          <span className="bg-[var(--color-green)] text-white text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] uppercase">
                            DEFAULT
                          </span>
                        </div>
                        <p className="text-[10px] font-mono-custom text-[var(--text-muted)] leading-relaxed">
                          Muncul 1 kali per browser/device pengunjung (disimpan di LocalStorage).
                        </p>
                      </button>

                      {/* Opsi 2: once_per_session */}
                      <button
                        type="button"
                        onClick={() => {
                          playSound('click');
                          setAnnouncementDisplayModeInput('once_per_session');
                        }}
                        className={`p-2.5 sm:p-3 text-left border-[2px] transition-all cursor-pointer flex flex-col justify-between ${
                          announcementDisplayModeInput === 'once_per_session'
                            ? 'bg-purple-50 dark:bg-purple-950/60 border-[var(--color-purple)] shadow-[2.5px_2.5px_0px_var(--shadow-color)]'
                            : 'bg-white dark:bg-zinc-900 border-[var(--border-color)] opacity-75 hover:opacity-100 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                            1x Per Sesi Kunjungan
                          </span>
                          <span className="bg-[var(--color-blue)] text-white text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] uppercase">
                            SESSION
                          </span>
                        </div>
                        <p className="text-[10px] font-mono-custom text-[var(--text-muted)] leading-relaxed">
                          Muncul 1 kali per sesi. Jika pengunjung menutup browser/tab lalu membuka kembali, pop-up akan muncul lagi.
                        </p>
                      </button>

                      {/* Opsi 3: always */}
                      <button
                        type="button"
                        onClick={() => {
                          playSound('click');
                          setAnnouncementDisplayModeInput('always');
                        }}
                        className={`p-2.5 sm:p-3 text-left border-[2px] transition-all cursor-pointer flex flex-col justify-between ${
                          announcementDisplayModeInput === 'always'
                            ? 'bg-purple-50 dark:bg-purple-950/60 border-[var(--color-purple)] shadow-[2.5px_2.5px_0px_var(--shadow-color)]'
                            : 'bg-white dark:bg-zinc-900 border-[var(--border-color)] opacity-75 hover:opacity-100 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                            Selalu Muncul
                          </span>
                          <span className="bg-[var(--color-orange)] text-white text-[8px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] uppercase">
                            ALWAYS
                          </span>
                        </div>
                        <p className="text-[10px] font-mono-custom text-[var(--text-muted)] leading-relaxed">
                          Selalu muncul setiap kali pengunjung membuka atau me-refresh halaman website.
                        </p>
                      </button>
                    </div>
                  </div>

                  <div className="p-3 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)] space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ExternalLink className="w-4 h-4 text-[var(--color-blue)]" />
                        <span className="text-xs font-black uppercase font-mono-custom text-[var(--text-main)]">
                          Tombol Tautan Kustom (CTA Link):
                        </span>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={announcementButtonEnabled}
                          onChange={(e) => setAnnouncementButtonEnabled(e.target.checked)}
                          className="w-4 h-4 accent-[var(--color-blue)]"
                        />
                        <span className="text-[11px] font-mono-custom font-black uppercase">
                          {announcementButtonEnabled ? 'TOMBOL AKTIF' : 'TOMBOL MATI'}
                        </span>
                      </label>
                    </div>

                    {announcementButtonEnabled && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-dashed border-[var(--border-color)]">
                        <div>
                          <label className="block text-[10px] xs:text-[11px] font-bold uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                            Nama / Teks Tombol:
                          </label>
                          <input
                            type="text"
                            value={announcementButtonTextInput}
                            onChange={(e) => setAnnouncementButtonTextInput(e.target.value)}
                            placeholder="Contoh: Gabung Channel / Beli VIP"
                            className="brutal-input w-full px-3 py-2 text-xs font-mono-custom font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] xs:text-[11px] font-bold uppercase font-mono-custom mb-1 text-[var(--text-main)]">
                            Tautan / Link Tujuan (URL):
                          </label>
                          <input
                            type="text"
                            value={announcementButtonLinkInput}
                            onChange={(e) => setAnnouncementButtonLinkInput(e.target.value)}
                            placeholder="https://t.me/channelkamu atau https://..."
                            className="brutal-input w-full px-3 py-2 text-xs font-mono-custom font-bold"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        playSound('pop');
                        setShowAnnouncementPreview(true);
                      }}
                      className="brutal-btn bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white px-3.5 py-2 text-xs font-black flex items-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>PREVIEW POP-UP</span>
                    </button>

                    <button
                      type="submit"
                      disabled={isSavingAnnouncement}
                      className="brutal-btn bg-[var(--color-purple)] text-white hover:bg-purple-700 px-4 xs:px-6 py-2 sm:py-2.5 text-xs font-black flex items-center gap-2 cursor-pointer shadow-[2.5px_2.5px_0px_var(--shadow-color)]"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSavingAnnouncement ? 'MENYIMPAN...' : 'SIMPAN PENGUMUMAN'}</span>
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* 9. DATABASE & AUTO-DELETE (3 HARI WIB) CLEANER */}
            {activeSection === 'cleaner' && (
              <div className="brutal-card p-3.5 xs:p-4.5 sm:p-6 bg-[var(--card-bg)] w-full max-w-full overflow-hidden min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-5 pb-3 border-b-2 border-dashed border-[var(--border-color)]">
                  <div className="flex items-center gap-2 sm:gap-2.5">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--color-orange)] border-2 border-[var(--border-color)] flex items-center justify-center text-white shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0">
                      <Database className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div>
                      <h3 className="font-heading font-black text-base xs:text-lg sm:text-xl uppercase tracking-tight text-[var(--text-main)]">
                        DATABASE & AUTO-DELETE (3 HARI WIB)
                      </h3>
                      <p className="text-[11px] xs:text-xs font-mono-custom text-[var(--text-muted)]">
                        Sistem menghapus email otomatis setelah 3 hari dan menyediakan opsi pembersihan manual kapan saja.
                      </p>
                    </div>
                  </div>

                  <div className="text-[10px] xs:text-xs font-mono-custom font-black px-2.5 py-1 bg-[var(--color-green)] text-white border-2 border-[var(--border-color)] shadow-[2px_2px_0px_var(--shadow-color)] self-start sm:self-auto flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>AUTO-DELETE 3 HARI (72 JAM WIB) AKTIF</span>
                  </div>
                </div>

                {/* Retention Stats Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 mb-4">
                  <div className="p-3 bg-[#ecfdf5] dark:bg-zinc-900 border-[2px] border-[var(--border-color)]">
                    <span className="text-[9px] font-mono-custom font-black uppercase text-emerald-700 dark:text-emerald-400 block">
                      Total Email Masuk (All-Time):
                    </span>
                    <span className="text-base sm:text-lg font-heading font-black text-emerald-700 dark:text-emerald-400 block">
                      {cleanupStats?.totalReceivedAllTime ?? stats?.totalReceivedAllTime ?? cleanupStats?.totalMessages ?? stats?.totalMessages ?? 0} Pesan
                    </span>
                    <span className="text-[9px] font-mono-custom text-[var(--text-muted)] block mt-0.5">
                      Akumulatif (tetap tercatat aman)
                    </span>
                  </div>

                  <div className="p-3 bg-[#f8fbff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)]">
                    <span className="text-[9px] font-mono-custom font-black uppercase text-[var(--color-blue)] block">
                      Pesan Aktif di DB Saat Ini:
                    </span>
                    <span className="text-base sm:text-lg font-heading font-black text-[var(--color-blue)] block">
                      {cleanupStats?.totalMessages ?? stats?.totalMessages ?? 0} Pesan
                    </span>
                    <span className="text-[9px] font-mono-custom text-[var(--text-muted)] block mt-0.5">
                      {cleanupStats?.uniqueActiveMailboxes ?? 0} Alamat Mailbox Aktif
                    </span>
                  </div>

                  <div className="p-3 bg-[#fef2f2] dark:bg-zinc-900 border-[2px] border-[var(--border-color)]">
                    <span className="text-[9px] font-mono-custom font-black uppercase text-red-600 dark:text-red-400 block">
                      Pesan Kadaluwarsa (&gt; 3 Hari):
                    </span>
                    <span className="text-base sm:text-lg font-heading font-black text-[var(--color-red)] block">
                      {cleanupStats?.expiredCount ?? 0} Pesan
                    </span>
                    <span className="text-[9px] font-mono-custom text-[var(--text-muted)] block mt-0.5">
                      Melebihi batas 72 jam
                    </span>
                  </div>

                  <div className="p-3 bg-[#fdf4ff] dark:bg-zinc-900 border-[2px] border-[var(--border-color)]">
                    <span className="text-[9px] font-mono-custom font-black uppercase text-purple-700 dark:text-purple-400 block">
                      Total Pesan Dihapus (All-Time):
                    </span>
                    <span className="text-base sm:text-lg font-heading font-black text-purple-700 dark:text-purple-400 block">
                      {cleanupStats?.totalDeletedAllTime ?? 0} Pesan
                    </span>
                    <span className="text-[9px] font-mono-custom text-[var(--text-muted)] block mt-0.5">
                      Total dibersihkan seumur hidup
                    </span>
                  </div>
                </div>

                {/* Information & WIB Schedule Card */}
                <div className="p-3.5 bg-[#f0fdf4] dark:bg-zinc-900 border-[2px] border-emerald-500 shadow-[2px_2px_0px_var(--shadow-color)] space-y-2 mb-4">
                  <div className="flex items-center gap-1.5 text-xs font-mono-custom font-black text-emerald-800 dark:text-emerald-300 uppercase">
                    <Clock className="w-4 h-4 text-emerald-600" />
                    <span>KEBIJAKAN RETENSI OTOMATIS 3 HARI (ZONA WAKTU WIB / UTC+7)</span>
                  </div>
                  <div className="text-[11px] sm:text-xs font-mono-custom text-[var(--text-main)] space-y-1">
                    <p>
                      Setiap email yang masuk ke sistem HeyFlatimo Temp Mail akan <strong>otomatis terhapus permanen setelah 3 hari (72 jam)</strong> oleh background task MongoDB TTL.
                    </p>
                    <p className="text-emerald-700 dark:text-emerald-400">
                      <strong>Simulasi Jadwal:</strong> Email yang masuk saat ini akan otomatis dimusnahkan pada:{' '}
                      <code className="bg-white dark:bg-zinc-950 px-1.5 py-0.5 border border-emerald-400 font-bold break-all inline-block max-w-full">
                        {new Date(Date.now() + 72 * 3600000).toLocaleString('id-ID', {
                          timeZone: 'Asia/Jakarta',
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}{' '}
                        WIB
                      </code>
                    </p>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="space-y-3">
                  <div className="p-3 bg-[#f8fafc] dark:bg-zinc-900 border-[2px] border-[var(--border-color)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div>
                      <span className="text-xs font-mono-custom font-black text-[var(--text-main)] block">
                        Pembersihan Manual Email Kadaluwarsa (&gt; 3 Hari)
                      </span>
                      <span className="text-[10px] sm:text-[11px] font-mono-custom text-[var(--text-muted)] block">
                        Paksa hapus pesan yang usianya sudah lebih dari 72 jam sekarang tanpa menunggu background worker.
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleCleanExpired}
                      disabled={isCleaningExpired}
                      className="brutal-btn bg-[var(--color-orange)] text-white hover:bg-orange-600 px-3.5 py-2 text-xs font-black flex items-center justify-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isCleaningExpired ? 'MEMBERSIHKAN...' : 'BERSIHKAN EMAIL > 3 HARI'}</span>
                    </button>
                  </div>

                  <div className="p-3 bg-red-50 dark:bg-red-950/40 border-[2px] border-dashed border-red-300 dark:border-red-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div>
                      <span className="text-xs font-mono-custom font-black text-red-700 dark:text-red-300 block">
                        Pembersihan Total: Hapus Semua Pesan Saat Ini
                      </span>
                      <span className="text-[10px] sm:text-[11px] font-mono-custom text-zinc-500 block">
                        Menghapus seluruh pesan email yang ada di database saat ini, termasuk yang baru masuk.
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowCleanAllModal(true)}
                      className="brutal-btn bg-[var(--color-red)] text-white hover:bg-red-700 px-3.5 py-2 text-xs font-black flex items-center justify-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0 cursor-pointer"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>HAPUS SEMUA PESAN</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
            </main>
          </div>

          {showScrollTopBtn && (
            <button
              type="button"
              onClick={() => {
                playSound('click');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="brutal-btn !fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 bg-[var(--color-yellow)] text-black hover:bg-yellow-400 px-3 py-2 text-[10px] xs:text-xs font-mono-custom font-black flex items-center gap-1.5 shadow-[3px_3px_0px_var(--shadow-color)]"
              title="Kembali ke paling atas"
              aria-label="Kembali ke paling atas"
            >
              <ArrowUp className="w-3.5 h-3.5 flex-shrink-0" />
              <span>KE ATAS</span>
            </button>
          )}
        </div>
      )}

      {/* ALL MODALS (RENDERED AT ROOT LEVEL) */}
      {/* EDIT API KEY MODAL */}
      {keyToEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 xs:p-4 overflow-y-auto w-full max-w-full">
          <div className="brutal-card bg-[var(--card-bg)] max-w-md w-full p-4 xs:p-6 border-[3px] border-[var(--border-color)] shadow-[6px_6px_0px_var(--shadow-color)] my-auto min-w-0">
            <div className="flex items-center justify-between pb-3 border-b-2 border-dashed border-[var(--border-color)] mb-4">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-[var(--color-yellow)]" />
                <h4 className="font-heading font-black text-base uppercase">EDIT API KEY</h4>
              </div>
              <button
                onClick={() => setKeyToEdit(null)}
                className="p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditKey} className="space-y-3.5">
              <div>
                <label className="block text-xs font-black font-mono-custom uppercase mb-1">
                  Nama / Judul Bot:
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="brutal-input w-full px-3 py-2 text-xs font-mono-custom font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-black font-mono-custom uppercase mb-1">
                  Nilai API Key:
                </label>
                <input
                  type="text"
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  className="brutal-input w-full px-3 py-2 text-xs font-mono-custom font-bold"
                  required
                />
              </div>

              <label className="flex items-start gap-2.5 p-2.5 bg-[#f8fbff] dark:bg-zinc-900 border border-[var(--border-color)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editSingleBot}
                  onChange={(e) => setEditSingleBot(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-amber-500"
                />
                <span className="text-xs font-mono-custom font-bold">
                  Kunci 1 Bot / 1 SC (Single-Instance Lock)
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setKeyToEdit(null)}
                  className="brutal-btn bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white px-3 py-2 text-xs font-black"
                >
                  BATAL
                </button>
                <button
                  type="submit"
                  disabled={isSavingEditKey}
                  className="brutal-btn bg-[var(--color-blue)] text-white hover:bg-sky-600 px-4 py-2 text-xs font-black"
                >
                  {isSavingEditKey ? 'MENYIMPAN...' : 'SIMPAN PERUBAHAN'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE API KEY MODAL */}
      {keyToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 xs:p-4 overflow-y-auto w-full max-w-full">
          <div className="brutal-card bg-[var(--card-bg)] max-w-md w-full p-4 xs:p-6 border-[3px] border-[var(--border-color)] shadow-[6px_6px_0px_var(--shadow-color)] my-auto min-w-0">
            <div className="flex items-center gap-2.5 text-[var(--color-red)] mb-3">
              <AlertTriangle className="w-5 h-5 flex-shrink-0" />
              <h4 className="font-heading font-black text-base uppercase">HAPUS API KEY?</h4>
            </div>
            <p className="text-xs font-mono-custom mb-5">
              Apakah Anda yakin ingin menghapus API Key <strong>"{keyToDelete.name}"</strong>? Bot atau script yang menggunakan key ini tidak akan bisa mengakses endpoint API lagi.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setKeyToDelete(null)}
                className="brutal-btn bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white px-3 py-2 text-xs font-black"
              >
                BATAL
              </button>
              <button
                type="button"
                onClick={handleDeleteApiKey}
                disabled={isDeletingKey}
                className="brutal-btn bg-[var(--color-red)] text-white hover:bg-red-700 px-4 py-2 text-xs font-black"
              >
                {isDeletingKey ? 'MENGHAPUS...' : 'YA, HAPUS KEY'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOGGLE VIP CONFIRMATION MODAL */}
      {domainToToggleVip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 xs:p-4 overflow-y-auto w-full max-w-full">
          <div className="brutal-card bg-[var(--card-bg)] max-w-md w-full p-4 xs:p-6 border-[3px] border-[var(--border-color)] shadow-[6px_6px_0px_var(--shadow-color)] my-auto min-w-0">
            <div className="flex items-center gap-2.5 text-amber-500 mb-3">
              <Crown className="w-5 h-5 flex-shrink-0" />
              <h4 className="font-heading font-black text-base uppercase">
                {domainToToggleVip.isVip ? 'JADIKAN DOMAIN VIP?' : 'HAPUS STATUS VIP?'}
              </h4>
            </div>
            <p className="text-xs font-mono-custom mb-5">
              Ubah status domain <strong>@{domainToToggleVip.domain}</strong> menjadi{' '}
              <strong>{domainToToggleVip.isVip ? 'VIP (Khusus Pengguna VIP)' : 'FREE (Tersedia Bebas)'}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDomainToToggleVip(null)}
                className="brutal-btn bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white px-3 py-2 text-xs font-black"
              >
                BATAL
              </button>
              <button
                type="button"
                onClick={handleConfirmToggleVip}
                disabled={isTogglingVip}
                className="brutal-btn bg-[var(--color-yellow)] text-black hover:bg-yellow-400 px-4 py-2 text-xs font-black"
              >
                {isTogglingVip ? 'MENYIMPAN...' : 'YA, UBAH STATUS'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD DOMAIN CONFIRMATION MODAL */}
      {domainToAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 xs:p-4 overflow-y-auto w-full max-w-full">
          <div className="brutal-card bg-[var(--card-bg)] max-w-md w-full p-4 xs:p-6 border-[3px] border-[var(--border-color)] shadow-[6px_6px_0px_var(--shadow-color)] my-auto min-w-0">
            <div className="flex items-center gap-2.5 text-[var(--color-blue)] mb-3">
              <Globe className="w-5 h-5 flex-shrink-0" />
              <h4 className="font-heading font-black text-base uppercase">TAMBAH DOMAIN BARU?</h4>
            </div>
            <p className="text-xs font-mono-custom mb-5">
              Domain <strong>@{domainToAdd}</strong> akan ditambahkan ke sistem{' '}
              {isNewDomainVip ? '(sebagai domain VIP/Premium)' : '(sebagai domain publik)'}.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDomainToAdd(null)}
                className="brutal-btn bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white px-3 py-2 text-xs font-black"
              >
                BATAL
              </button>
              <button
                type="button"
                onClick={handleConfirmAddDomain}
                disabled={isAddingDomain}
                className="brutal-btn bg-[var(--color-green)] text-white hover:bg-emerald-600 px-4 py-2 text-xs font-black"
              >
                {isAddingDomain ? 'MENAMBAHKAN...' : 'YA, TAMBAHKAN'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE DOMAIN CONFIRMATION MODAL */}
      {domainToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 xs:p-4 overflow-y-auto w-full max-w-full">
          <div className="brutal-card bg-[var(--card-bg)] max-w-md w-full p-4 xs:p-6 border-[3px] border-[var(--border-color)] shadow-[6px_6px_0px_var(--shadow-color)] my-auto min-w-0">
            <div className="flex items-center gap-2.5 text-[var(--color-red)] mb-3">
              <Trash2 className="w-5 h-5 flex-shrink-0" />
              <h4 className="font-heading font-black text-base uppercase">HAPUS DOMAIN?</h4>
            </div>
            <p className="text-xs font-mono-custom mb-5">
              Apakah Anda yakin ingin menghapus domain <strong>@{domainToDelete}</strong> dari sistem?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDomainToDelete(null)}
                className="brutal-btn bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white px-3 py-2 text-xs font-black"
              >
                BATAL
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteDomain}
                className="brutal-btn bg-[var(--color-red)] text-white hover:bg-red-700 px-4 py-2 text-xs font-black"
              >
                YA, HAPUS DOMAIN
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW ANNOUNCEMENT MODAL */}
      {showAnnouncementPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 xs:p-4 overflow-y-auto w-full max-w-full">
          <div className="brutal-card bg-[var(--card-bg)] max-w-md w-full p-4 xs:p-6 border-[3px] border-[var(--border-color)] shadow-[6px_6px_0px_var(--shadow-color)] my-auto min-w-0">
            <div className="flex items-center justify-between pb-3 border-b-2 border-dashed border-[var(--border-color)] mb-4">
              <span className="bg-[var(--color-purple)] text-white text-[9px] font-mono-custom font-black px-2 py-0.5 border border-[var(--border-color)] uppercase">
                {announcementTagInput || 'PENGUMUMAN'}
              </span>
              <button
                onClick={() => setShowAnnouncementPreview(false)}
                className="p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h4 className="font-heading font-black text-base sm:text-lg uppercase text-[var(--text-main)] mb-2">
              {announcementTitleInput || 'Judul Pengumuman Preview'}
            </h4>
            <p className="text-xs font-mono-custom text-[var(--text-muted)] mb-5 leading-relaxed whitespace-pre-wrap">
              {announcementContentInput || 'Ini adalah contoh tampilan pesan pengumuman pop-up yang akan muncul pada layar pengunjung.'}
            </p>

            <div className="flex flex-col sm:flex-row gap-2">
              {announcementButtonEnabled && announcementButtonLinkInput.trim() && (
                <a
                  href={
                    announcementButtonLinkInput.trim().startsWith('http://') ||
                    announcementButtonLinkInput.trim().startsWith('https://')
                      ? announcementButtonLinkInput.trim()
                      : `https://${announcementButtonLinkInput.trim()}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="brutal-btn bg-[var(--color-blue)] text-white flex-1 py-2 text-xs font-black flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="truncate">{announcementButtonTextInput.trim() || 'Kunjungi Tautan'}</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setShowAnnouncementPreview(false)}
                className={`brutal-btn bg-[var(--color-green)] text-white ${
                  announcementButtonEnabled && announcementButtonLinkInput.trim() ? 'flex-1' : 'w-full'
                } py-2 text-xs font-black`}
              >
                MENGERTI
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM CLEAR TERMINAL LOGS MODAL */}
      {showConfirmClearLogsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 xs:p-4 overflow-y-auto w-full max-w-full animate-in fade-in duration-200">
          <div className="brutal-card bg-[var(--card-bg)] max-w-md w-full p-4 xs:p-6 border-[3px] border-[var(--border-color)] shadow-[6px_6px_0px_var(--shadow-color)] dark:shadow-[0_0_30px_rgba(239,68,68,0.25)] my-auto min-w-0">
            {/* Modal Titlebar */}
            <div className="flex items-center justify-between pb-3 border-b-2 border-dashed border-[var(--border-color)] mb-4">
              <div className="flex items-center gap-2 text-[var(--color-red)]">
                <Terminal className="w-5 h-5 text-emerald-400 animate-pulse drop-shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                <h4 className="font-heading font-black text-base uppercase tracking-wide">
                  BERSIHKAN LOG TERMINAL?
                </h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  playSound('click');
                  setShowConfirmClearLogsModal(false);
                }}
                className="p-1 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-3 mb-5 font-mono-custom text-xs">
              <div className="p-3 bg-red-950/40 border border-red-800/60 rounded flex items-start gap-2.5 text-red-300">
                <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Tindakan ini akan menghapus <strong>seluruh riwayat log bot API</strong>, permintaan OTP, tautan, dan webhook email yang tersimpan di database.
                </p>
              </div>

              <div className="p-2.5 bg-[#0b0f19] border border-zinc-800 text-[11px] text-zinc-400 space-y-1 rounded">
                <div className="flex items-center justify-between">
                  <span>Log Aktif Saat Ini:</span>
                  <span className="font-bold text-white font-mono">{botLogs.length} Baris</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Total Hit (24 Jam):</span>
                  <span className="font-bold text-sky-400 font-mono">{botLogStats.totalHits24h} Hit</span>
                </div>
                <div className="text-[10px] text-zinc-500 italic pt-1 border-t border-zinc-800/80">
                  * Riwayat log dan KPI ringkasan 24 jam terminal akan di-reset.
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  playSound('click');
                  setShowConfirmClearLogsModal(false);
                }}
                disabled={isClearingLogs}
                className="brutal-btn bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white px-3 py-2 text-xs font-black hover:scale-105 active:scale-95 transition-all"
              >
                BATAL
              </button>
              <button
                type="button"
                onClick={handleClearLogs}
                disabled={isClearingLogs}
                className="brutal-btn bg-[var(--color-red)] text-white hover:bg-red-700 px-4 py-2 text-xs font-black hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5 shadow-[2px_2px_0px_#000] dark:shadow-[0_0_15px_rgba(239,68,68,0.6)]"
              >
                {isClearingLogs ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>MEMBERSIHKAN...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>YA, BERSIHKAN</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM CLEAN ALL MODAL */}
      {showCleanAllModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 xs:p-4 overflow-y-auto w-full max-w-full">
          <div className="brutal-card bg-[var(--card-bg)] max-w-md w-full p-4 xs:p-6 border-[3px] border-[var(--border-color)] shadow-[6px_6px_0px_var(--shadow-color)] my-auto min-w-0">
            <div className="flex items-center gap-2.5 text-[var(--color-red)] mb-3">
              <AlertTriangle className="w-5 h-5 flex-shrink-0" />
              <h4 className="font-heading font-black text-base uppercase">HAPUS TOTAL SEMUA PESAN?</h4>
            </div>
            <p className="text-xs font-mono-custom mb-5 text-red-600 dark:text-red-400 font-bold">
              PERINGATAN: Tindakan ini akan memusnahkan SEMUA pesan email yang ada di database seketika tanpa bisa dikembalikan!
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCleanAllModal(false)}
                className="brutal-btn bg-zinc-200 dark:bg-zinc-800 text-black dark:text-white px-3 py-2 text-xs font-black"
              >
                BATAL
              </button>
              <button
                type="button"
                onClick={handleCleanAll}
                disabled={isCleaningAll}
                className="brutal-btn bg-[var(--color-red)] text-white hover:bg-red-700 px-4 py-2 text-xs font-black"
              >
                {isCleaningAll ? 'MEMUSNAHKAN...' : 'YA, HAPUS SEMUA'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
