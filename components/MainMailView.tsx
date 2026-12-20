'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Navbar from '@/components/Navbar';
import EmailCard from '@/components/EmailCard';
import MessageList from '@/components/MessageList';
import SplitInbox from '@/components/SplitInbox';
import Toast from '@/components/Toast';
import AccessGateModal from '@/components/AccessGateModal';
import AnnouncementModal from '@/components/AnnouncementModal';
import VipCdkModal from '@/components/VipCdkModal';
import QrCodeModal from '@/components/QrCodeModal';
import QuickSettingsModal from '@/components/QuickSettingsModal';
import WelcomeScreen from '@/components/WelcomeScreen';
import { EmailMessage } from '@/components/MessageReader';
import { generateRandomPrefix } from '@/lib/generator';
import { playSound, unlockAudio, getSoundEnabled, setSoundEnabled } from '@/lib/sound';
import { isDarkModeActive, applyTheme, initThemeListener } from '@/lib/theme';
import { copyToClipboard } from '@/lib/clipboard';
import { extractOtp } from '@/lib/otpParser';

const AUTO_SYNC_INTERVAL = 1; // Tampilan indikator tetap 1 detik
const AUTO_SYNC_MS = 800; // Interval sinkronisasi real-time (0.8 detik)

interface MainMailViewProps {
  initialSlug?: string;
  disableWelcome?: boolean;
  initialWelcomeEnabled?: boolean;
  initialWelcomeDisplayMode?: 'once_per_session' | 'once_per_device';
  initialCharactersEnabled?: boolean;
  initialMaintenance?: {
    enabled: boolean;
    title: string;
    message: string;
  };
}

function hasSeenWelcomeStorage(mode: 'once_per_session' | 'once_per_device'): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (mode === 'once_per_device') {
      return Boolean(localStorage.getItem('tmail_welcome_seen'));
    }
    return Boolean(sessionStorage.getItem('tmail_welcome_seen'));
  } catch {
    return false;
  }
}

export default function MainMailView({
  initialSlug,
  disableWelcome = false,
  initialWelcomeEnabled = true,
  initialWelcomeDisplayMode = 'once_per_session',
  initialCharactersEnabled = true,
  initialMaintenance = {
    enabled: false,
    title: 'SISTEM SEDANG PEMELIHARAAN',
    message: 'Layanan temporary email sedang dalam pemeliharaan berkala. Silakan coba beberapa saat lagi.',
  },
}: MainMailViewProps) {
  const [maintenance, setMaintenance] = useState(initialMaintenance);
  const [appName, setAppName] = useState('HeyFlatimo');
  const [isDark, setIsDark] = useState(false);
  const [activeView, setActiveView] = useState<'home' | 'split'>('home');
  const [charactersEnabled, setCharactersEnabled] = useState<boolean>(initialCharactersEnabled);
  const [hideCharactersLocally, setHideCharactersLocally] = useState<boolean>(false);
  const [isQuickSettingsOpen, setIsQuickSettingsOpen] = useState<boolean>(false);
  const [emailHistory, setEmailHistory] = useState<string[]>([]);
  const [pinnedEmails, setPinnedEmails] = useState<string[]>([]);
  const [tabAlertTitle, setTabAlertTitle] = useState<string | null>(null);
  const pinnedEmailsRef = useRef<string[]>([]);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  } | null>(null);
  const [isPwaInstalled, setIsPwaInstalled] = useState<boolean>(false);

  // Sound Notification State (Default: ON, immediately synchronized with localStorage)
  const [isSoundEnabled, setIsSoundEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return getSoundEnabled();
    }
    return true;
  });
  const isSoundEnabledRef = useRef<boolean>(true);

  // QR Code Modal State
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  // VIP Access State (Resets on page refresh / browser close via sessionStorage)
  const [isVipUnlocked, setIsVipUnlocked] = useState(false);
  const [isVipModalOpen, setIsVipModalOpen] = useState(false);
  const [targetVipDomain, setTargetVipDomain] = useState<string | null>(null);
  const [targetVipPrefix, setTargetVipPrefix] = useState<string | null>(null);

  // Access Gate State
  const [isAccessLocked, setIsAccessLocked] = useState(false);
  const [accessMessage, setAccessMessage] = useState('Silakan masukkan kode akses untuk menggunakan layanan email.');

  // Welcome Arcade Animation Screen (Controlled by Admin Setting & Session/Device Cache)
  const [welcomeEnabled, setWelcomeEnabled] = useState<boolean>(initialWelcomeEnabled);
  const [welcomeDisplayMode, setWelcomeDisplayMode] = useState<'once_per_session' | 'once_per_device'>(
    initialWelcomeDisplayMode
  );
  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    if (disableWelcome || !initialWelcomeEnabled || initialMaintenance?.enabled) {
      return false;
    }
    if (typeof window !== 'undefined') {
      return !hasSeenWelcomeStorage(initialWelcomeDisplayMode);
    }
    return true;
  });

  useEffect(() => {
    try {
      if (typeof window === 'undefined') return;
      localStorage.setItem('tmail_welcome_enabled', welcomeEnabled ? 'true' : 'false');
      localStorage.setItem('tmail_welcome_mode', welcomeDisplayMode);

      if (disableWelcome || !welcomeEnabled || maintenance.enabled) {
        setShowWelcome(false);
        document.documentElement.classList.remove('welcome-pending');
        return;
      }

      const hasSeen = hasSeenWelcomeStorage(welcomeDisplayMode);
      if (hasSeen) {
        setShowWelcome(false);
        document.documentElement.classList.remove('welcome-pending');
      } else {
        setShowWelcome(true);
        document.documentElement.classList.add('welcome-pending');
      }
    } catch (e) {}
  }, [welcomeEnabled, welcomeDisplayMode, disableWelcome, maintenance.enabled]);

  // Announcement State
  const [announcementData, setAnnouncementData] = useState<{
    enabled: boolean;
    id: string;
    title: string;
    content: string;
    tag: string;
    displayMode: 'always' | 'once_per_session' | 'once_per_device';
    buttonEnabled?: boolean;
    buttonText?: string;
    buttonLink?: string;
  } | null>(null);
  const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false);

  const [heroHeader, setHeroHeader] = useState<{
    badgeText?: string;
    titlePrefix?: string;
    titleHighlight?: string;
    subtitle?: string;
  }>({
    badgeText: 'DISPOSABLE INBOX SYSTEM',
    titlePrefix: 'TEMPORARY',
    titleHighlight: 'INBOX',
    subtitle: 'Terima kode OTP & verifikasi instan. Otomatis terhapus, aman & tanpa data pribadi.',
  });

  const [availableDomains, setAvailableDomains] = useState<string[]>([]);
  const [domainDetails, setDomainDetails] = useState<{ domain: string; isVip?: boolean }[]>([]);
  const [currentPrefix, setCurrentPrefix] = useState<string>('');
  const [currentDomain, setCurrentDomain] = useState<string>('');
  const [currentEmail, setCurrentEmail] = useState<string>('');


  const [messages, setMessages] = useState<EmailMessage[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<EmailMessage | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number>(AUTO_SYNC_INTERVAL);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');

  const previousCountRef = useRef<number>(0);
  const hasInitialFetchDoneRef = useRef<boolean>(false);
  const initializedRef = useRef<boolean>(false);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'success') => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    setToastMessage(msg);
    setToastType(type);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  // 1. Inisialisasi Tema, App Name, & VIP Session State
  useEffect(() => {
    const activeDark = isDarkModeActive();
    setIsDark(activeDark);
    applyTheme(activeDark);

    const unsubscribeTheme = initThemeListener((dark) => {
      setIsDark(dark);
    });

    if (process.env.NEXT_PUBLIC_APP_NAME) {
      setAppName(process.env.NEXT_PUBLIC_APP_NAME);
    }

    // Inisialisasi status Suara Notifikasi (Default: MUTE / SILENT)
    const soundActive = getSoundEnabled();
    setIsSoundEnabled(soundActive);
    isSoundEnabledRef.current = soundActive;

    // Inisialisasi preferensi karakter lokal & riwayat email
    try {
      setHideCharactersLocally(localStorage.getItem('tmail_hide_characters') === 'true');
      let loadedPinned: string[] = [];
      const savedPinned = localStorage.getItem('tmail_pinned_emails');
      if (savedPinned) {
        const parsedPinned = JSON.parse(savedPinned);
        if (Array.isArray(parsedPinned)) {
          loadedPinned = parsedPinned.filter((item) => typeof item === 'string' && item.includes('@'));
          setPinnedEmails(loadedPinned);
          pinnedEmailsRef.current = loadedPinned;
        }
      }
      const savedHistory = localStorage.getItem('tmail_email_history');
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory);
        if (Array.isArray(parsed)) {
          const validHistory = parsed.filter((item) => typeof item === 'string' && item.includes('@'));
          const pinnedSet = new Set(loadedPinned.map((p) => p.toLowerCase()));
          const pinnedPart = loadedPinned.concat(
            validHistory.filter((item) => pinnedSet.has(item.toLowerCase()) && !loadedPinned.some((p) => p.toLowerCase() === item.toLowerCase()))
          );
          const unpinnedPart = validHistory.filter((item) => !pinnedSet.has(item.toLowerCase())).slice(0, 8);
          setEmailHistory([...pinnedPart, ...unpinnedPart]);
        }
      } else if (loadedPinned.length > 0) {
        setEmailHistory(loadedPinned);
      }
    } catch {}

    // Cek apakah sesi ini memiliki token VIP yang valid
    const isVipActive = sessionStorage.getItem('tmail_vip_session') === 'true';
    const vipToken = sessionStorage.getItem('tmail_vip_token');
    if (isVipActive && vipToken) {
      setIsVipUnlocked(true);
    } else {
      setIsVipUnlocked(false);
      sessionStorage.removeItem('tmail_vip_session');
      sessionStorage.removeItem('tmail_vip_token');
    }

    return () => {
      unsubscribeTheme();
    };
  }, []);

  // Registrasi Service Worker & event Install PWA (Android/Chrome/iOS)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const checkStandalone = () => {
      const standaloneMatch =
        window.matchMedia?.('(display-mode: standalone)').matches ||
        (window.navigator as { standalone?: boolean }).standalone === true;
      setIsPwaInstalled(Boolean(standaloneMatch));
    };
    checkStandalone();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(
        e as unknown as {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
        }
      );
    };

    const handleAppInstalled = () => {
      setIsPwaInstalled(true);
      setDeferredInstallPrompt(null);
      playSound('success');
      showToast('Aplikasi berhasil dipasang ke Home Screen!', 'success');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallPwa = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredInstallPrompt) return 'unavailable';
    try {
      playSound('click');
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredInstallPrompt(null);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  };

  const handleToggleSound = () => {
    unlockAudio();
    const next = !isSoundEnabled;
    setIsSoundEnabled(next);
    isSoundEnabledRef.current = next;
    setSoundEnabled(next);
    if (next) {
      playSound('notification', true);
      showToast('Suara Notifikasi Diaktifkan', 'info');
    } else {
      showToast('Suara Notifikasi Dinonaktifkan (Mute)', 'info');
    }
  };

  const toggleTheme = () => {
    playSound('click');
    const nextDark = !isDark;
    setIsDark(nextDark);
    applyTheme(nextDark);
  };

  const handleToggleLocalCharacters = () => {
    const nextHide = !hideCharactersLocally;
    setHideCharactersLocally(nextHide);
    try {
      localStorage.setItem('tmail_hide_characters', nextHide ? 'true' : 'false');
    } catch {}
    showToast(
      nextHide ? 'Karakter disembunyikan di perangkat ini.' : 'Karakter kembali ditampilkan.',
      'info'
    );
  };

  useEffect(() => {
    pinnedEmailsRef.current = pinnedEmails;
  }, [pinnedEmails]);

  // Dynamic Tab Title Alert & Reset on Focus
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = tabAlertTitle || `${appName} | Personal Temp Mail`;
  }, [tabAlertTitle, appName]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setTabAlertTitle(null);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const recordEmailHistory = useCallback((emailAddr: string) => {
    if (!emailAddr || !emailAddr.includes('@')) return;
    setEmailHistory((prev) => {
      const cleaned = [emailAddr, ...prev.filter((e) => e.toLowerCase() !== emailAddr.toLowerCase())];
      const pinnedSet = new Set(pinnedEmailsRef.current.map((e) => e.toLowerCase()));
      const pinnedPart = cleaned.filter((e) => pinnedSet.has(e.toLowerCase()));
      const unpinnedPart = cleaned.filter((e) => !pinnedSet.has(e.toLowerCase())).slice(0, 8);
      const next = [...pinnedPart, ...unpinnedPart];
      try {
        localStorage.setItem('tmail_email_history', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);



  // 2. Fetch Available Domains & Initialize Email (Handling / or /[slug])
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    async function initDomainsAndEmail() {
      let domainsList: string[] = [];
      let detailsList: { domain: string; isVip?: boolean }[] = [];
      try {
        const res = await fetch('/api/domains');
        const data = await res.json();
        if (data.domainDetails && Array.isArray(data.domainDetails)) {
          detailsList = data.domainDetails.map((d: any) => ({
            domain: typeof d === 'string' ? d.trim().toLowerCase().replace(/^@+/, '') : (d.domain || '').trim().toLowerCase().replace(/^@+/, ''),
            isVip: Boolean(d.isVip),
          }));
          setDomainDetails(detailsList);
          domainsList = detailsList.map((d) => d.domain);
          setAvailableDomains(domainsList);
        } else if (data.domains && Array.isArray(data.domains)) {
          domainsList = data.domains.map((d: string) => d.trim().toLowerCase().replace(/^@+/, ''));
          detailsList = domainsList.map((d) => ({ domain: d, isVip: false }));
          setAvailableDomains(domainsList);
          setDomainDetails(detailsList);
        }
      } catch (err) {
        console.error('Error fetching domains:', err);
      }

      // Fetch public system config (Access Gate & Announcement)
      try {
        const configRes = await fetch('/api/config');
        const configData = await configRes.json();
        if (configData.success) {
          if (configData.accessMessage) {
            setAccessMessage(configData.accessMessage);
          }

          if (configData.accessKeyRequired) {
            // Selalu kunci dan minta kode akses setiap kali buka web / refresh halaman
            setIsAccessLocked(true);
          } else {
            setIsAccessLocked(false);
          }

          if (configData.heroHeader) {
            setHeroHeader({
              badgeText: configData.heroHeader.badgeText || 'DISPOSABLE INBOX SYSTEM',
              titlePrefix: configData.heroHeader.titlePrefix || 'TEMPORARY',
              titleHighlight: configData.heroHeader.titleHighlight || 'INBOX',
              subtitle: configData.heroHeader.subtitle || 'Terima kode OTP & verifikasi instan. Otomatis terhapus, aman & tanpa data pribadi.',
            });
          }

          if (configData.welcomeScreen) {
            const nextEnabled = Boolean(configData.welcomeScreen.enabled);
            const nextMode =
              configData.welcomeScreen.displayMode === 'once_per_device'
                ? 'once_per_device'
                : 'once_per_session';
            setWelcomeEnabled(nextEnabled);
            setWelcomeDisplayMode(nextMode);
          }

          if (configData.characters) {
            setCharactersEnabled(Boolean(configData.characters.enabled));
          }

          if (configData.maintenance) {
            setMaintenance({
              enabled: Boolean(configData.maintenance.enabled),
              title: configData.maintenance.title || 'SISTEM SEDANG PEMELIHARAAN',
              message:
                configData.maintenance.message ||
                'Layanan temporary email sedang dalam pemeliharaan berkala. Silakan coba beberapa saat lagi.',
            });
          }

          if (configData.announcement && configData.announcement.enabled) {
            const ann = configData.announcement;
            setAnnouncementData(ann);
            const annId = ann.id || 'default';
            const mode = ann.displayMode || 'once_per_device';

            let shouldShow = true;
            if (mode === 'once_per_session') {
              shouldShow = !sessionStorage.getItem(`tmail_seen_ann_${annId}`);
            } else if (mode === 'once_per_device') {
              shouldShow = !localStorage.getItem(`tmail_seen_ann_${annId}`);
            }

            if (shouldShow) {
              setIsAnnouncementOpen(true);
            }
          }
        }
      } catch (err) {
        console.error('Error fetching config:', err);
      }

      // Jika belum ada domain sama sekali yang didaftarkan di admin
      if (domainsList.length === 0) {
        setAvailableDomains([]);
        setCurrentPrefix('');
        setCurrentDomain('');
        setCurrentEmail('');
        if (typeof window !== 'undefined') {
          localStorage.removeItem('tmail_address');
        }
        return;
      }

      // Daftar domain Free (Biasa) untuk inisialisasi default aman bagi pengunjung biasa
      const freeDomains = detailsList.filter((d) => !d.isVip).map((d) => d.domain);
      const hasFree = freeDomains.length > 0;
      const safeDefaultPool = hasFree ? freeDomains : domainsList;

      // Prioritas 1: initialSlug dari URL path jika membuka domain.com/emailtemp atau domain.com/slug
      let parsedSlug = '';
      if (initialSlug && initialSlug.trim().length > 0) {
        parsedSlug = decodeURIComponent(initialSlug).trim();
      } else if (typeof window !== 'undefined') {
        const path = window.location.pathname.replace(/^\/+/, '').trim();
        if (path && !['admin', 'api', '_next', 'favicon.ico'].some((prefix) => path.startsWith(prefix))) {
          parsedSlug = decodeURIComponent(path);
        }
      }

      const savedEmail = typeof window !== 'undefined' ? localStorage.getItem('tmail_address') : null;
      const isSessionVip =
        sessionStorage.getItem('tmail_vip_session') === 'true' &&
        Boolean(sessionStorage.getItem('tmail_vip_token'));

      let initialPrefix = '';
      let initialDomain = safeDefaultPool[0] || 'tempmail.com';

      if (parsedSlug && parsedSlug.length > 0) {
        if (parsedSlug.includes('@')) {
          const parts = parsedSlug.split('@');
          const reqPrefix = parts[0]?.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') || generateRandomPrefix();
          const reqDomain = parts[parts.length - 1]?.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9.-]/g, '');

          const matchedDetail = detailsList.find(
            (d) => d.domain.toLowerCase().trim().replace(/^@+/, '') === reqDomain
          );
          const isVipDomain = matchedDetail ? Boolean(matchedDetail.isVip) : false;

          if (isVipDomain && !isSessionVip) {
            // Domain berstatus VIP tapi sesi belum membuka akses VIP CDK!
            const targetDom = matchedDetail?.domain || reqDomain;
            setTargetVipDomain(targetDom);
            setTargetVipPrefix(reqPrefix);
            setIsVipModalOpen(true);
            showToast(`Domain @${targetDom} berstatus VIP eksklusif. Masukkan Kode Passcode / CDK.`, 'error');

            if (hasFree) {
              initialPrefix = generateRandomPrefix();
              initialDomain = freeDomains[0];
            } else {
              initialPrefix = '';
              initialDomain = '';
            }
          } else if (matchedDetail) {
            initialPrefix = reqPrefix;
            initialDomain = matchedDetail.domain;
          } else {
            // Jika domain tidak ada di daftar resmi
            if (hasFree) {
              initialPrefix = reqPrefix;
              initialDomain = freeDomains[0];
            } else if (!isSessionVip) {
              setTargetVipDomain(domainsList[0]);
              setTargetVipPrefix(reqPrefix);
              setIsVipModalOpen(true);
              initialPrefix = '';
              initialDomain = '';
            } else {
              initialPrefix = reqPrefix;
              initialDomain = domainsList[0];
            }
          }
        } else {
          // Slug tanpa @
          const cleanPrefix = parsedSlug.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') || generateRandomPrefix();
          if (hasFree) {
            initialPrefix = cleanPrefix;
            initialDomain = freeDomains[0];
          } else if (!isSessionVip) {
            setTargetVipDomain(domainsList[0]);
            setTargetVipPrefix(cleanPrefix);
            setIsVipModalOpen(true);
            initialPrefix = '';
            initialDomain = '';
          } else {
            initialPrefix = cleanPrefix;
            initialDomain = domainsList[0];
          }
        }
      } else if (savedEmail && savedEmail.includes('@')) {
        const parts = savedEmail.split('@');
        const savedPrefix = parts[0]?.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '') || generateRandomPrefix();
        const savedDom = parts[parts.length - 1]?.trim().toLowerCase().replace(/^@+/, '');
        const matchedDetail = detailsList.find(
          (d) => d.domain.toLowerCase().trim().replace(/^@+/, '') === savedDom
        );
        const savedIsVip = matchedDetail ? Boolean(matchedDetail.isVip) : false;

        // Jika domain lama adalah VIP tapi sesi ini belum unlock, beralih ke domain Free
        if (matchedDetail && (!savedIsVip || isSessionVip)) {
          initialPrefix = savedPrefix;
          initialDomain = matchedDetail.domain;
        } else if (hasFree) {
          initialPrefix = generateRandomPrefix();
          initialDomain = freeDomains[0];
        } else if (!isSessionVip) {
          setTargetVipDomain(domainsList[0]);
          setIsVipModalOpen(true);
          initialPrefix = '';
          initialDomain = '';
        } else {
          initialPrefix = savedPrefix;
          initialDomain = domainsList[0];
        }
      } else {
        if (hasFree) {
          initialPrefix = generateRandomPrefix();
          initialDomain = freeDomains[Math.floor(Math.random() * freeDomains.length)] || freeDomains[0];
        } else if (!isSessionVip) {
          setTargetVipDomain(domainsList[0]);
          setIsVipModalOpen(true);
          initialPrefix = '';
          initialDomain = '';
        } else {
          initialPrefix = generateRandomPrefix();
          initialDomain = domainsList[0];
        }
      }

      if (initialDomain) {
        setCurrentPrefix(initialPrefix);
        setCurrentDomain(initialDomain);
        const fullEmail = `${initialPrefix}@${initialDomain}`;
        setCurrentEmail(fullEmail);

        if (typeof window !== 'undefined') {
          localStorage.setItem('tmail_address', fullEmail);
        }
        recordEmailHistory(fullEmail);
      } else {
        setCurrentPrefix('');
        setCurrentDomain('');
        setCurrentEmail('');
      }
    }

    initDomainsAndEmail();
  }, [initialSlug]);

  // 3. Fetch Inbox Messages
  const isFetchingRef = useRef(false);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const refreshSpinnerTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const fetchMessages = useCallback(
    async (emailToFetch: string, isSilent = false) => {
      if (!emailToFetch) {
        if (!isSilent) {
          showToast('Alamat email belum tersedia. Silakan pilih domain terlebih dahulu.', 'error');
        }
        return;
      }

      if (isFetchingRef.current) {
        if (isSilent) return;
        // Manual refresh supersedes any in-flight silent auto-sync request
        try {
          fetchAbortRef.current?.abort();
        } catch {}
      }

      const controller = new AbortController();
      fetchAbortRef.current = controller;
      isFetchingRef.current = true;

      if (!isSilent) {
        if (refreshSpinnerTimeoutRef.current) {
          clearTimeout(refreshSpinnerTimeoutRef.current);
          refreshSpinnerTimeoutRef.current = null;
        }
        setIsRefreshing(true);
      }

      const startedAt = Date.now();

      try {
        const vipToken = typeof window !== 'undefined' ? sessionStorage.getItem('tmail_vip_token') || '' : '';
        const accessToken = typeof window !== 'undefined' ? sessionStorage.getItem('tmail_access_token') || '' : '';
        const headers: Record<string, string> = {};
        if (vipToken) headers['x-vip-token'] = vipToken;
        if (accessToken) headers['x-access-token'] = accessToken;

        const cacheBust = !isSilent ? `&_t=${Date.now()}` : '';
        const res = await fetch(
          `/api/messages?email=${encodeURIComponent(emailToFetch)}${cacheBust}`,
          {
            headers,
            cache: 'no-store',
            signal: controller.signal,
          }
        );
        const result = await res.json();

        if (res.status === 403) {
          if (result.isVipRequired) {
            setMessages([]);
            setSelectedMessage(null);
            if (result.domain) {
              setTargetVipDomain(result.domain);
            }
            setIsVipModalOpen(true);
            showToast(result.error || 'Akses VIP diperlukan untuk melihat pesan.', 'error');
            return;
          }
          if (result.isAccessLocked) {
            setMessages([]);
            setSelectedMessage(null);
            setIsAccessLocked(true);
            showToast(result.error || 'Akses layanan email dikunci.', 'error');
            return;
          }
        }

        if (!res.ok) {
          if (!isSilent) {
            showToast(result?.error || 'Gagal menyinkronkan inbox. Coba lagi.', 'error');
          }
          return;
        }

        if (result.success && Array.isArray(result.data)) {
          const fetchedMessages: EmailMessage[] = result.data;
          setMessages(fetchedMessages);

          let hasNewMail = false;
          // Jika ada pesan baru masuk setelah inisialisasi awal, bunyikan alert visual dan suara jika diizinkan
          if (hasInitialFetchDoneRef.current) {
            if (fetchedMessages.length > previousCountRef.current) {
              hasNewMail = true;
              const newCount = fetchedMessages.length - previousCountRef.current;
              const latestMsg = fetchedMessages[0];
              if (latestMsg) {
                const otpRes = extractOtp(latestMsg.bodyText || '', latestMsg.bodyHtml || '', latestMsg.subject || '');
                if (otpRes.found && otpRes.otp) {
                  setTabAlertTitle(`[OTP: ${otpRes.otp}] • ${appName}`);
                } else {
                  setTabAlertTitle(`(${newCount}) Pesan Baru • ${appName}`);
                }
              } else {
                setTabAlertTitle(`(${newCount}) Pesan Baru • ${appName}`);
              }
              showToast(`Ada ${newCount} pesan baru diterima!`, 'info');
              if (isSoundEnabledRef.current) {
                playSound('notification');
              }
            }
          } else {
            hasInitialFetchDoneRef.current = true;
          }
          previousCountRef.current = fetchedMessages.length;

          if (!isSilent && !hasNewMail) {
            showToast(
              fetchedMessages.length > 0
                ? `Inbox disinkronkan (${fetchedMessages.length} pesan).`
                : 'Inbox disinkronkan — belum ada pesan baru.',
              'info'
            );
          }

          // Perbarui selected message secara fungsional tanpa memicu re-trigger dependency
          setSelectedMessage((prev) => {
            if (!prev) return null;
            const updated = fetchedMessages.find((m) => m.id === prev.id);
            return updated || prev;
          });
        } else if (!isSilent) {
          showToast('Gagal memuat data inbox dari server.', 'error');
        }
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        console.error('Error fetching messages:', err);
        if (!isSilent) {
          showToast('Koneksi gagal saat menyinkronkan inbox.', 'error');
        }
      } finally {
        if (fetchAbortRef.current === controller) {
          isFetchingRef.current = false;
          fetchAbortRef.current = null;
        }
        if (!isSilent) {
          const elapsed = Date.now() - startedAt;
          const remaining = Math.max(0, 450 - elapsed);
          refreshSpinnerTimeoutRef.current = setTimeout(() => {
            setIsRefreshing(false);
            refreshSpinnerTimeoutRef.current = null;
          }, remaining);
        }
      }
    },
    []
  );

  // Fetch when email changes (Silent background load to prevent spinning button)
  useEffect(() => {
    if (currentEmail) {
      hasInitialFetchDoneRef.current = false;
      previousCountRef.current = 0;
      fetchMessages(currentEmail, true);
      setCountdown(AUTO_SYNC_INTERVAL);
    }
  }, [currentEmail, fetchMessages]);

  // 4. Timer Interval Auto-Sync (Realtime ~0.8 Detik di latar belakang, tampilan 1s)
  useEffect(() => {
    if (!currentEmail) return;

    const timer = setInterval(() => {
      setCountdown(AUTO_SYNC_INTERVAL);
      fetchMessages(currentEmail, true);
    }, AUTO_SYNC_MS);

    return () => clearInterval(timer);
  }, [currentEmail, fetchMessages]);

  // 5. Handler Actions
  const handleRandomizeEmail = () => {
    playSound('click');
    if (availableDomains.length === 0) {
      showToast('Belum ada domain email aktif. Silakan tambahkan domain di Menu Admin.', 'error');
      return;
    }
    const newPrefix = generateRandomPrefix();
    // Jika VIP belum terbuka, acak hanya dari domain Free agar domain VIP tidak terpakai otomatis
    const freePool = domainDetails.filter((d) => !d.isVip).map((d) => d.domain);
    const candidateDomains = isVipUnlocked
      ? availableDomains
      : freePool.length > 0
      ? freePool
      : availableDomains;

    const newDomain =
      candidateDomains[Math.floor(Math.random() * candidateDomains.length)] || candidateDomains[0];
    const newEmail = `${newPrefix}@${newDomain}`;

    setCurrentPrefix(newPrefix);
    setCurrentDomain(newDomain);
    setCurrentEmail(newEmail);
    localStorage.setItem('tmail_address', newEmail);
    recordEmailHistory(newEmail);
    setSelectedMessage(null);
    setTabAlertTitle(null);
    showToast('Alamat email acak baru dibuat!');
  };

  const handleChangeDomain = (newDomain: string) => {
    playSound('click');
    const matched = availableDomains.find((d) => d.toLowerCase() === newDomain.toLowerCase()) || newDomain;

    const isVip = domainDetails.find((d) => d.domain.toLowerCase() === matched.toLowerCase())?.isVip;
    if (isVip && !isVipUnlocked) {
      playSound('pop');
      setTargetVipDomain(matched);
      setIsVipModalOpen(true);
      return;
    }

    setCurrentDomain(matched);
    const prefix = currentPrefix || generateRandomPrefix();
    setCurrentPrefix(prefix);
    const newEmail = `${prefix}@${matched}`;
    setCurrentEmail(newEmail);
    localStorage.setItem('tmail_address', newEmail);
    recordEmailHistory(newEmail);
    setSelectedMessage(null);
    setTabAlertTitle(null);

    if (isVip) {
      showToast(`Domain VIP @${matched} Terpilih! Nikmati pengalaman eksklusif.`, 'success');
    } else {
      showToast(`Domain diubah ke @${matched}`);
    }
  };

  const handleApplyCustom = (prefix: string, domain: string) => {
    const validDomain = availableDomains.includes(domain) ? domain : (availableDomains[0] || '');
    if (!validDomain) {
      playSound('error');
      showToast('Pilih domain yang valid dari daftar aktif', 'error');
      return;
    }

    const isVip = domainDetails.find((d) => d.domain.toLowerCase() === validDomain.toLowerCase())?.isVip;
    if (isVip && !isVipUnlocked) {
      playSound('pop');
      setTargetVipDomain(validDomain);
      setIsVipModalOpen(true);
      return;
    }

    playSound('success');
    setCurrentPrefix(prefix);
    setCurrentDomain(validDomain);
    const newEmail = `${prefix}@${validDomain}`;
    setCurrentEmail(newEmail);
    localStorage.setItem('tmail_address', newEmail);
    recordEmailHistory(newEmail);
    setSelectedMessage(null);
    setTabAlertTitle(null);

    if (isVip) {
      showToast(`Domain VIP @${validDomain} Terpilih! Email aktif: ${newEmail}`, 'success');
    } else {
      showToast(`Email diatur ke: ${newEmail}`);
    }
  };

  const handleSelectHistoryEmail = (historyEmail: string) => {
    if (!historyEmail || !historyEmail.includes('@')) return;
    playSound('click');
    const [prefix, dom] = historyEmail.split('@');
    const cleanDom = (dom || '').toLowerCase().trim();
    const isVip = domainDetails.find((d) => d.domain.toLowerCase() === cleanDom)?.isVip;
    if (isVip && !isVipUnlocked) {
      playSound('pop');
      setTargetVipDomain(cleanDom);
      setTargetVipPrefix(prefix || generateRandomPrefix());
      setIsVipModalOpen(true);
      return;
    }
    setCurrentPrefix(prefix);
    setCurrentDomain(cleanDom);
    setCurrentEmail(historyEmail);
    localStorage.setItem('tmail_address', historyEmail);
    recordEmailHistory(historyEmail);
    setSelectedMessage(null);
    setTabAlertTitle(null);
    showToast(`Beralih ke: ${historyEmail}`, 'info');
  };

  const handleTogglePinEmail = (emailAddr: string) => {
    if (!emailAddr || !emailAddr.includes('@')) return;
    playSound('pop');
    const exists = pinnedEmails.some((e) => e.toLowerCase() === emailAddr.toLowerCase());
    const nextPinned = exists
      ? pinnedEmails.filter((e) => e.toLowerCase() !== emailAddr.toLowerCase())
      : [emailAddr, ...pinnedEmails];
    setPinnedEmails(nextPinned);
    pinnedEmailsRef.current = nextPinned;
    try {
      localStorage.setItem('tmail_pinned_emails', JSON.stringify(nextPinned));
    } catch {}
    showToast(
      exists ? 'Pin alamat email dilepas.' : 'Alamat email disematkan ke daftar atas!',
      'info'
    );
  };

  const handleClearHistory = () => {
    playSound('delete');
    const pinnedSet = new Set(pinnedEmails.map((e) => e.toLowerCase()));
    const keptPinned = emailHistory.filter((e) => pinnedSet.has(e.toLowerCase()));
    const next = currentEmail
      ? [currentEmail, ...keptPinned.filter((e) => e.toLowerCase() !== currentEmail.toLowerCase())]
      : keptPinned;
    setEmailHistory(next);
    try {
      localStorage.setItem('tmail_email_history', JSON.stringify(next));
    } catch {}
    showToast(
      keptPinned.length > 0
        ? 'Riwayat non-pin dibersihkan (email ter-pin dipertahankan).'
        : 'Riwayat alamat email dibersihkan.',
      'info'
    );
  };

  const handleCopyEmail = async (text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      playSound('success');
      showToast('Alamat email berhasil disalin!');
    } else {
      playSound('error');
      showToast('Gagal menyalin alamat email', 'error');
    }
  };

  const handleCopyText = async (text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      playSound('success');
      showToast('Teks berhasil disalin!');
    } else {
      playSound('error');
      showToast('Gagal menyalin teks', 'error');
    }
  };

  const handleManualRefresh = () => {
    playSound('click');
    setCountdown(AUTO_SYNC_INTERVAL);
    fetchMessages(currentEmail);
  };

  const handleDeleteMessage = async (id: string) => {
    try {
      playSound('delete');
      const vipToken = typeof window !== 'undefined' ? sessionStorage.getItem('tmail_vip_token') || '' : '';
      const accessToken = typeof window !== 'undefined' ? sessionStorage.getItem('tmail_access_token') || '' : '';
      const headers: Record<string, string> = {};
      if (vipToken) headers['x-vip-token'] = vipToken;
      if (accessToken) headers['x-access-token'] = accessToken;

      const res = await fetch(`/api/messages/${id}`, { method: 'DELETE', headers });
      if (res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== id));
        if (selectedMessage?.id === id) {
          setSelectedMessage(null);
        }
        showToast('Pesan berhasil dihapus');
      }
    } catch (err) {
      showToast('Gagal menghapus pesan', 'error');
    }
  };

  const handleClearAll = async () => {
    if (!confirm('Apakah Anda yakin ingin menghapus semua pesan di inbox ini?')) return;

    try {
      playSound('delete');
      const vipToken = typeof window !== 'undefined' ? sessionStorage.getItem('tmail_vip_token') || '' : '';
      const accessToken = typeof window !== 'undefined' ? sessionStorage.getItem('tmail_access_token') || '' : '';
      const headers: Record<string, string> = {};
      if (vipToken) headers['x-vip-token'] = vipToken;
      if (accessToken) headers['x-access-token'] = accessToken;

      const res = await fetch(`/api/messages?email=${encodeURIComponent(currentEmail)}`, {
        method: 'DELETE',
        headers,
      });
      if (res.ok) {
        setMessages([]);
        setSelectedMessage(null);
        setTabAlertTitle(null);
        showToast('Semua pesan berhasil dibersihkan');
      }
    } catch (err) {
      showToast('Gagal membersihkan pesan', 'error');
    }
  };

  const handleMarkAllRead = async () => {
    if (!currentEmail || messages.length === 0) return;
    playSound('click');
    setMessages((prev) => prev.map((m) => ({ ...m, isRead: true })));
    setTabAlertTitle(null);
    try {
      const vipToken = typeof window !== 'undefined' ? sessionStorage.getItem('tmail_vip_token') || '' : '';
      const accessToken = typeof window !== 'undefined' ? sessionStorage.getItem('tmail_access_token') || '' : '';
      const headers: Record<string, string> = {};
      if (vipToken) headers['x-vip-token'] = vipToken;
      if (accessToken) headers['x-access-token'] = accessToken;

      const res = await fetch(`/api/messages?email=${encodeURIComponent(currentEmail)}`, {
        method: 'PATCH',
        headers,
      });
      if (res.ok) {
        playSound('success');
        showToast('Semua pesan ditandai sudah dibaca!', 'success');
      }
    } catch {
      showToast('Semua pesan ditandai terbaca secara lokal', 'info');
    }
  };

  const unreadCount = messages.filter((m) => !m.isRead).length;
  const effectiveCharactersEnabled = charactersEnabled && !hideCharactersLocally;

  if (maintenance.enabled) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-brutal-bg dark:bg-[#0D1117]">
        <div className="max-w-lg w-full brutal-card p-6 sm:p-8 bg-white dark:bg-[#161B22] border-4 border-black dark:border-zinc-700 shadow-brutal">
          <div className="flex items-center justify-between gap-2 mb-5 pb-3 border-b-3 border-black dark:border-zinc-700">
            <span className="inline-flex items-center gap-2 px-3 py-1 bg-brutal-yellow text-black border-2 border-black font-black text-xs uppercase tracking-wider shadow-[2px_2px_0px_0px_#000]">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse border border-black" />
              MAINTENANCE MODE
            </span>
            <span className="font-mono text-xs font-black uppercase text-zinc-500 dark:text-zinc-400">
              {appName}
            </span>
          </div>

          <h1 className="font-black text-2xl sm:text-3xl uppercase tracking-tight leading-tight text-black dark:text-white mb-3">
            {maintenance.title || 'SISTEM SEDANG PEMELIHARAAN'}
          </h1>

          <p className="text-sm sm:text-base font-bold text-zinc-700 dark:text-zinc-300 leading-relaxed mb-6 bg-zinc-50 dark:bg-zinc-900/70 border-2 border-black dark:border-zinc-700 p-4">
            {maintenance.message ||
              'Layanan temporary email sedang dalam pemeliharaan berkala. Silakan coba beberapa saat lagi.'}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="brutal-btn px-5 py-2.5 bg-brutal-blue text-white font-black text-xs sm:text-sm uppercase tracking-wider"
            >
              MUAT ULANG HALAMAN
            </button>
            <span className="text-[11px] font-mono font-bold text-zinc-500 dark:text-zinc-400">
              HTTP 503 • SCHEDULED UPKEEP
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Toast Notification */}
      <Toast message={toastMessage} type={toastType} onClose={() => setToastMessage(null)} />

      {/* Top Navbar */}
      <Navbar
        appName={appName}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        onOpenQuickSettings={() => setIsQuickSettingsOpen(true)}
        activeView={activeView}
        onToggleView={(v) => {
          playSound('click');
          setActiveView(v);
        }}
        unreadCount={unreadCount}
      />

      {/* Main Content Area */}
      {activeView === 'home' ? (
        <main className="max-w-4xl mx-auto px-3 xs:px-4 sm:px-6 py-4 xs:py-5 sm:py-8 md:py-10 w-full flex-1">
          {/* Email Generator / Address Card */}
          <EmailCard
            currentEmail={currentEmail}
            currentPrefix={currentPrefix}
            currentDomain={currentDomain}
            availableDomains={domainDetails.length > 0 ? domainDetails : availableDomains}
            isRefreshing={isRefreshing}
            onRefresh={handleManualRefresh}
            onRandomize={handleRandomizeEmail}
            onChangeDomain={handleChangeDomain}
            onApplyCustom={handleApplyCustom}
            onCopy={handleCopyEmail}
            countdownSeconds={countdown}
            isVipUnlocked={isVipUnlocked}
            onOpenVipModal={() => {
              playSound('pop');
              setTargetVipDomain(null);
              setIsVipModalOpen(true);
            }}
            onRequestVipUnlock={(dom) => {
              playSound('pop');
              setTargetVipDomain(dom);
              setIsVipModalOpen(true);
            }}
            isDark={isDark}
            onToggleTheme={toggleTheme}
            isSoundEnabled={isSoundEnabled}
            onToggleSound={handleToggleSound}
            heroHeader={heroHeader}
            showCharacters={effectiveCharactersEnabled}
            emailHistory={emailHistory}
            pinnedEmails={pinnedEmails}
            onSelectHistoryEmail={handleSelectHistoryEmail}
            onTogglePinEmail={handleTogglePinEmail}
            onClearHistory={handleClearHistory}
            onOpenQrModal={() => {
              playSound('pop');
              setIsQrModalOpen(true);
            }}
          />

          {/* Inbox Messages Accordion List */}
          <MessageList
            messages={messages}
            currentEmail={currentEmail}
            onOpenSplitView={() => {
              playSound('click');
              if (typeof window !== 'undefined' && window.innerWidth >= 768) {
                if (messages.length > 0 && !selectedMessage) {
                  setSelectedMessage(messages[0]);
                }
              }
              setActiveView('split');
            }}
            onSelectMessageForSplit={(msg) => {
              playSound('click');
              setSelectedMessage(msg);
              setTabAlertTitle(null);
              setActiveView('split');
            }}
            onDeleteMessage={handleDeleteMessage}
            onClearAll={handleClearAll}
            onMarkAllRead={handleMarkAllRead}
            unreadCount={unreadCount}
            onCopySuccess={(msg) => {
              setTabAlertTitle(null);
              showToast(msg, 'success');
            }}
            onReadMessage={() => setTabAlertTitle(null)}
          />

          {/* Footer Branding */}
          <footer className="pt-4 sm:pt-6 pb-4 sm:pb-6 flex justify-center">
            <div className="brutal-card bg-[var(--card-bg)] px-4 xs:px-5 sm:px-6 py-2.5 sm:py-3 inline-flex items-center justify-center gap-2 border-[2.5px] sm:border-[3px] border-[var(--border-color)] shadow-[3px_3px_0px_var(--shadow-color)] sm:shadow-[4px_4px_0px_var(--shadow-color)] max-w-full">
              <span className="w-2 h-2 rounded-full bg-[var(--color-blue)] flex-shrink-0" />
              <p className="text-[10px] xs:text-[11px] font-mono-custom font-black text-[var(--text-main)] uppercase tracking-wider text-center">
                &copy; 2026 {appName} &bull; Personal Mail System
              </p>
            </div>
          </footer>
        </main>
      ) : (
        /* Full Split-Screen Inbox View */
        <SplitInbox
          currentEmail={currentEmail}
          messages={messages}
          selectedMessage={selectedMessage}
          onSelectMessage={(msg) => {
            playSound('click');
            setSelectedMessage(msg);
            setTabAlertTitle(null);
          }}
          onBackToHome={() => {
            playSound('click');
            setActiveView('home');
          }}
          onRefresh={handleManualRefresh}
          isRefreshing={isRefreshing}
          onDeleteMessage={handleDeleteMessage}
          onClearAll={handleClearAll}
          onMarkAllRead={handleMarkAllRead}
          unreadCount={unreadCount}
          onCopyText={handleCopyText}
          onCopySuccess={(msg) => showToast(msg, 'success')}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          isSoundEnabled={isSoundEnabled}
          onToggleSound={handleToggleSound}
        />
      )}

      {/* Access Gate Modal Overlay */}
      <AccessGateModal
        isOpen={isAccessLocked}
        message={accessMessage}
        onUnlockSuccess={() => {
          playSound('success');
          setIsAccessLocked(false);
        }}
      />

      {/* QR Code Modal Dialog */}
      <QrCodeModal
        isOpen={isQrModalOpen}
        email={currentEmail}
        onClose={() => {
          playSound('click');
          setIsQrModalOpen(false);
        }}
        onCopySuccess={(msg) => {
          playSound('success');
          showToast(msg, 'success');
        }}
      />

      {/* Broadcast Announcement Modal */}
      {announcementData && (
        <AnnouncementModal
          isOpen={isAnnouncementOpen && !isAccessLocked}
          id={announcementData.id}
          tag={announcementData.tag}
          title={announcementData.title}
          content={announcementData.content}
          displayMode={announcementData.displayMode}
          buttonEnabled={announcementData.buttonEnabled}
          buttonText={announcementData.buttonText}
          buttonLink={announcementData.buttonLink}
          onClose={() => {
            playSound('click');
            setIsAnnouncementOpen(false);
          }}
        />
      )}

      {/* VIP CDK Passcode Modal */}
      <VipCdkModal
        isOpen={isVipModalOpen}
        targetDomain={targetVipDomain}
        onClose={() => {
          playSound('click');
          setIsVipModalOpen(false);
          setTargetVipDomain(null);
          setTargetVipPrefix(null);
          // Jika URL path sebelumnya adalah slug VIP, bersihkan URL ke /
          if (typeof window !== 'undefined' && window.location.pathname !== '/') {
            window.history.replaceState(null, '', '/');
          }
          // Jika saat ini belum ada email aktif karena semua domain VIP, dan user menutup modal:
          const freeDomains = domainDetails.filter((d) => !d.isVip).map((d) => d.domain);
          if (freeDomains.length > 0 && !currentEmail) {
            const prefix = generateRandomPrefix();
            const dom = freeDomains[0];
            const mail = `${prefix}@${dom}`;
            setCurrentPrefix(prefix);
            setCurrentDomain(dom);
            setCurrentEmail(mail);
            localStorage.setItem('tmail_address', mail);
          }
        }}
        onSuccess={(unlockedDomain) => {
          playSound('success');
          setIsVipUnlocked(true);
          showToast('Akses VIP Aktif! Semua domain bermahkota terbuka.', 'success');
          const targetDom = unlockedDomain || targetVipDomain || availableDomains[0];
          if (targetDom) {
            const prefix = targetVipPrefix || currentPrefix || generateRandomPrefix();
            setCurrentPrefix(prefix);
            setCurrentDomain(targetDom);
            const newEmail = `${prefix}@${targetDom}`;
            setCurrentEmail(newEmail);
            localStorage.setItem('tmail_address', newEmail);
            setSelectedMessage(null);
            setTargetVipDomain(null);
            setTargetVipPrefix(null);
          }
        }}
      />

      {/* Quick Visitor Settings Modal */}
      <QuickSettingsModal
        isOpen={isQuickSettingsOpen}
        onClose={() => setIsQuickSettingsOpen(false)}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        isSoundEnabled={isSoundEnabled}
        onToggleSound={handleToggleSound}
        adminCharactersEnabled={charactersEnabled}
        hideCharactersLocally={hideCharactersLocally}
        onToggleLocalCharacters={handleToggleLocalCharacters}
        canInstallPwa={Boolean(deferredInstallPrompt)}
        isPwaInstalled={isPwaInstalled}
        onInstallPwa={handleInstallPwa}
      />

      {/* Arcade Welcome Screen (Controlled via Admin Settings) */}
      {!disableWelcome && welcomeEnabled && showWelcome && (
        <WelcomeScreen
          appName={appName}
          isSoundEnabled={isSoundEnabled}
          showCharacters={effectiveCharactersEnabled}
          onComplete={() => {
            try {
              if (typeof window !== 'undefined') {
                sessionStorage.setItem('tmail_welcome_seen', 'true');
                if (welcomeDisplayMode === 'once_per_device') {
                  localStorage.setItem('tmail_welcome_seen', 'true');
                }
                document.documentElement.classList.remove('welcome-pending');
              }
            } catch (e) {}
            setShowWelcome(false);
          }}
        />
      )}
    </div>
  );
}
