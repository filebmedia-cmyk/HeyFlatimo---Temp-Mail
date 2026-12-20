import { connectToDatabase } from './mongodb';
import { Setting } from './models/Setting';

export interface AccessSettings {
  enabled: boolean;
  key: string;
  message: string;
}

export interface AnnouncementSettings {
  enabled: boolean;
  id: string;
  title: string;
  content: string;
  tag: string;
  displayMode: 'always' | 'once_per_session' | 'once_per_device';
  buttonEnabled?: boolean;
  buttonText?: string;
  buttonLink?: string;
}

const DEFAULT_ACCESS_SETTINGS: AccessSettings = {
  enabled: false,
  key: '123456',
  message: 'Silakan masukkan kode akses untuk menggunakan layanan email sementara ini.',
};

const DEFAULT_ANNOUNCEMENT_SETTINGS: AnnouncementSettings = {
  enabled: false,
  id: 'ann_init',
  title: 'Pemberitahuan Sistem',
  content: 'Selamat datang di layanan HeyFlatimo Personal Temp Mail.',
  tag: 'PENGUMUMAN',
  displayMode: 'once_per_device',
  buttonEnabled: false,
  buttonText: 'Kunjungi Tautan',
  buttonLink: '',
};

export async function getAccessSettings(): Promise<AccessSettings> {
  try {
    await connectToDatabase();
    const setting = await Setting.findOne({ key: 'access_control' }).lean();
    if (setting && setting.value) {
      return { ...DEFAULT_ACCESS_SETTINGS, ...JSON.parse(setting.value) };
    }
  } catch (err) {
    console.error('Error fetching access settings:', err);
  }
  return DEFAULT_ACCESS_SETTINGS;
}

export async function saveAccessSettings(settings: Partial<AccessSettings>): Promise<AccessSettings> {
  await connectToDatabase();
  const current = await getAccessSettings();
  const updated: AccessSettings = {
    ...current,
    ...settings,
    key: settings.key !== undefined ? settings.key.trim() : current.key,
  };

  await Setting.findOneAndUpdate(
    { key: 'access_control' },
    { value: JSON.stringify(updated), updatedAt: new Date() },
    { upsert: true, new: true }
  );

  return updated;
}

export async function getAnnouncementSettings(): Promise<AnnouncementSettings> {
  try {
    await connectToDatabase();
    const setting = await Setting.findOne({ key: 'announcement' }).lean();
    if (setting && setting.value) {
      return { ...DEFAULT_ANNOUNCEMENT_SETTINGS, ...JSON.parse(setting.value) };
    }
  } catch (err) {
    console.error('Error fetching announcement settings:', err);
  }
  return DEFAULT_ANNOUNCEMENT_SETTINGS;
}

export async function saveAnnouncementSettings(
  settings: Partial<AnnouncementSettings>
): Promise<AnnouncementSettings> {
  await connectToDatabase();
  const current = await getAnnouncementSettings();
  const updated: AnnouncementSettings = {
    ...current,
    ...settings,
    buttonEnabled: settings.buttonEnabled !== undefined ? Boolean(settings.buttonEnabled) : current.buttonEnabled,
    buttonText: settings.buttonText !== undefined ? settings.buttonText.trim() : (current.buttonText || 'Kunjungi Tautan'),
    buttonLink: settings.buttonLink !== undefined ? settings.buttonLink.trim() : (current.buttonLink || ''),
    id: `ann_${Date.now()}`, // Generate new ID whenever updated so once_per_device triggers again
  };

  await Setting.findOneAndUpdate(
    { key: 'announcement' },
    { value: JSON.stringify(updated), updatedAt: new Date() },
    { upsert: true, new: true }
  );

  return updated;
}

export interface TelegramSettings {
  botToken: string;
  botUsername?: string;
  adminId?: string;
  enabled: boolean;
  webhookUrl?: string;
  alertOnLoginLock?: boolean;
  alertOnDbHigh?: boolean;
  dbAlertThresholdPercent?: number;
}

export interface RetentionSettings {
  retentionHours: number; // e.g. 24 (default 24h), 1, 6, 12, 48, 72, 168 (7d), 0 (never)
}

const DEFAULT_TELEGRAM_SETTINGS: TelegramSettings = {
  botToken: '',
  botUsername: '',
  adminId: '',
  enabled: false,
  webhookUrl: '',
  alertOnLoginLock: true,
  alertOnDbHigh: true,
  dbAlertThresholdPercent: 80,
};

const DEFAULT_RETENTION_SETTINGS: RetentionSettings = {
  retentionHours: 72, // 3 Hari (72 Jam Standar WIB)
};

export async function getTelegramSettings(): Promise<TelegramSettings> {
  try {
    await connectToDatabase();
    const setting = await Setting.findOne({ key: 'telegram_bot' }).lean();
    if (setting && setting.value) {
      return { ...DEFAULT_TELEGRAM_SETTINGS, ...JSON.parse(setting.value) };
    }
  } catch (err) {
    console.error('Error fetching telegram settings:', err);
  }
  return DEFAULT_TELEGRAM_SETTINGS;
}

export async function saveTelegramSettings(settings: Partial<TelegramSettings>): Promise<TelegramSettings> {
  await connectToDatabase();
  const current = await getTelegramSettings();
  const updated: TelegramSettings = {
    ...current,
    ...settings,
    botToken: settings.botToken !== undefined ? settings.botToken.trim() : current.botToken,
    adminId: settings.adminId !== undefined ? settings.adminId.trim() : (current.adminId || ''),
  };

  await Setting.findOneAndUpdate(
    { key: 'telegram_bot' },
    { value: JSON.stringify(updated), updatedAt: new Date() },
    { upsert: true, new: true }
  );

  return updated;
}

export async function getRetentionSettings(): Promise<RetentionSettings> {
  try {
    await connectToDatabase();
    const setting = await Setting.findOne({ key: 'db_retention' }).lean();
    if (setting && setting.value) {
      return { ...DEFAULT_RETENTION_SETTINGS, ...JSON.parse(setting.value) };
    }
  } catch (err) {
    console.error('Error fetching retention settings:', err);
  }
  return DEFAULT_RETENTION_SETTINGS;
}

export async function saveRetentionSettings(settings: Partial<RetentionSettings>): Promise<RetentionSettings> {
  await connectToDatabase();
  const current = await getRetentionSettings();
  const updated: RetentionSettings = {
    ...current,
    ...settings,
    retentionHours: typeof settings.retentionHours === 'number' ? settings.retentionHours : current.retentionHours,
  };

  await Setting.findOneAndUpdate(
    { key: 'db_retention' },
    { value: JSON.stringify(updated), updatedAt: new Date() },
    { upsert: true, new: true }
  );

  return updated;
}

export interface HeroHeaderSettings {
  badgeText: string;
  titlePrefix: string;
  titleHighlight: string;
  subtitle: string;
}

const DEFAULT_HERO_HEADER_SETTINGS: HeroHeaderSettings = {
  badgeText: 'DISPOSABLE INBOX SYSTEM',
  titlePrefix: 'TEMPORARY',
  titleHighlight: 'INBOX',
  subtitle: 'Terima kode OTP & verifikasi instan. Otomatis terhapus, aman & tanpa data pribadi.',
};

export async function getHeroHeaderSettings(): Promise<HeroHeaderSettings> {
  try {
    await connectToDatabase();
    const setting = await Setting.findOne({ key: 'hero_header' }).lean();
    if (setting && setting.value) {
      return { ...DEFAULT_HERO_HEADER_SETTINGS, ...JSON.parse(setting.value) };
    }
  } catch (err) {
    console.error('Error fetching hero header settings:', err);
  }
  return DEFAULT_HERO_HEADER_SETTINGS;
}

export async function saveHeroHeaderSettings(settings: Partial<HeroHeaderSettings>): Promise<HeroHeaderSettings> {
  await connectToDatabase();
  const current = await getHeroHeaderSettings();
  const updated: HeroHeaderSettings = {
    ...current,
    ...settings,
    badgeText: settings.badgeText !== undefined ? settings.badgeText.trim() : current.badgeText,
    titlePrefix: settings.titlePrefix !== undefined ? settings.titlePrefix.trim() : current.titlePrefix,
    titleHighlight: settings.titleHighlight !== undefined ? settings.titleHighlight.trim() : current.titleHighlight,
    subtitle: settings.subtitle !== undefined ? settings.subtitle.trim() : current.subtitle,
  };

  await Setting.findOneAndUpdate(
    { key: 'hero_header' },
    { value: JSON.stringify(updated), updatedAt: new Date() },
    { upsert: true, new: true }
  );

  return updated;
}

export interface WelcomeScreenSettings {
  enabled: boolean;
  displayMode: 'once_per_session' | 'once_per_device';
}

const DEFAULT_WELCOME_SCREEN_SETTINGS: WelcomeScreenSettings = {
  enabled: true,
  displayMode: 'once_per_session',
};

export async function getWelcomeScreenSettings(): Promise<WelcomeScreenSettings> {
  try {
    await connectToDatabase();
    const setting = await Setting.findOne({ key: 'welcome_screen' }).lean();
    if (setting && setting.value) {
      const parsed = JSON.parse(setting.value);
      return {
        enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : DEFAULT_WELCOME_SCREEN_SETTINGS.enabled,
        displayMode: parsed.displayMode === 'once_per_device' ? 'once_per_device' : 'once_per_session',
      };
    }
  } catch (err) {
    console.error('Error fetching welcome screen settings:', err);
  }
  return DEFAULT_WELCOME_SCREEN_SETTINGS;
}

export async function saveWelcomeScreenSettings(
  settings: Partial<WelcomeScreenSettings>
): Promise<WelcomeScreenSettings> {
  await connectToDatabase();
  const current = await getWelcomeScreenSettings();
  const updated: WelcomeScreenSettings = {
    enabled: settings.enabled !== undefined ? Boolean(settings.enabled) : current.enabled,
    displayMode:
      settings.displayMode === 'once_per_device' || settings.displayMode === 'once_per_session'
        ? settings.displayMode
        : current.displayMode,
  };

  await Setting.findOneAndUpdate(
    { key: 'welcome_screen' },
    { value: JSON.stringify(updated), updatedAt: new Date() },
    { upsert: true, new: true }
  );

  return updated;
}

export interface CharactersSettings {
  enabled: boolean;
}

const DEFAULT_CHARACTERS_SETTINGS: CharactersSettings = {
  enabled: true,
};

export async function getCharactersSettings(): Promise<CharactersSettings> {
  try {
    await connectToDatabase();
    const setting = await Setting.findOne({ key: 'characters' }).lean();
    if (setting && setting.value) {
      const parsed = JSON.parse(setting.value);
      return {
        enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : DEFAULT_CHARACTERS_SETTINGS.enabled,
      };
    }
  } catch (err) {
    console.error('Error fetching characters settings:', err);
  }
  return DEFAULT_CHARACTERS_SETTINGS;
}

export async function saveCharactersSettings(
  settings: Partial<CharactersSettings>
): Promise<CharactersSettings> {
  await connectToDatabase();
  const current = await getCharactersSettings();
  const updated: CharactersSettings = {
    enabled: settings.enabled !== undefined ? Boolean(settings.enabled) : current.enabled,
  };

  await Setting.findOneAndUpdate(
    { key: 'characters' },
    { value: JSON.stringify(updated), updatedAt: new Date() },
    { upsert: true, new: true }
  );

  return updated;
}

export interface TurnstileSettings {
  enabled: boolean;
  siteKey: string;
  secretKey: string;
}

export async function getTurnstileSettings(): Promise<TurnstileSettings> {
  const envSiteKey = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '').trim();
  const envSecretKey = (process.env.TURNSTILE_SECRET_KEY || '').trim();

  try {
    await connectToDatabase();
    const setting = await Setting.findOne({ key: 'turnstile' }).lean();
    if (setting && setting.value) {
      const parsed = JSON.parse(setting.value);
      return {
        enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : Boolean(envSiteKey && envSecretKey),
        siteKey: (typeof parsed.siteKey === 'string' && parsed.siteKey.trim()) || envSiteKey,
        secretKey: (typeof parsed.secretKey === 'string' && parsed.secretKey.trim()) || envSecretKey,
      };
    }
  } catch (err) {
    console.error('Error fetching turnstile settings:', err);
  }

  return {
    enabled: Boolean(envSiteKey && envSecretKey),
    siteKey: envSiteKey,
    secretKey: envSecretKey,
  };
}

export async function saveTurnstileSettings(
  settings: Partial<TurnstileSettings>
): Promise<TurnstileSettings> {
  await connectToDatabase();
  const current = await getTurnstileSettings();
  const nextSiteKey =
    settings.siteKey !== undefined ? settings.siteKey.trim() : current.siteKey;
  const nextSecretKey =
    settings.secretKey !== undefined && settings.secretKey.trim()
      ? settings.secretKey.trim()
      : current.secretKey;

  const updated: TurnstileSettings = {
    enabled: settings.enabled !== undefined ? Boolean(settings.enabled) : current.enabled,
    siteKey: nextSiteKey,
    secretKey: nextSecretKey,
  };

  await Setting.findOneAndUpdate(
    { key: 'turnstile' },
    { value: JSON.stringify(updated), updatedAt: new Date() },
    { upsert: true, new: true }
  );

  return updated;
}

export interface MaintenanceSettings {
  enabled: boolean;
  title: string;
  message: string;
}

const DEFAULT_MAINTENANCE_SETTINGS: MaintenanceSettings = {
  enabled: false,
  title: 'SISTEM SEDANG MAINTENANCE',
  message:
    'Website sedang dalam pemeliharaan singkat untuk peningkatan performa & keamanan. Silakan coba muat ulang beberapa menit lagi.',
};

export async function getMaintenanceSettings(): Promise<MaintenanceSettings> {
  try {
    await connectToDatabase();
    const setting = await Setting.findOne({ key: 'maintenance' }).lean();
    if (setting && setting.value) {
      const parsed = JSON.parse(setting.value);
      return {
        enabled: Boolean(parsed.enabled),
        title: (typeof parsed.title === 'string' && parsed.title.trim()) || DEFAULT_MAINTENANCE_SETTINGS.title,
        message: (typeof parsed.message === 'string' && parsed.message.trim()) || DEFAULT_MAINTENANCE_SETTINGS.message,
      };
    }
  } catch (err) {
    console.error('Error fetching maintenance settings:', err);
  }
  return DEFAULT_MAINTENANCE_SETTINGS;
}

export async function saveMaintenanceSettings(
  settings: Partial<MaintenanceSettings>
): Promise<MaintenanceSettings> {
  await connectToDatabase();
  const current = await getMaintenanceSettings();
  const updated: MaintenanceSettings = {
    enabled: settings.enabled !== undefined ? Boolean(settings.enabled) : current.enabled,
    title:
      settings.title !== undefined && settings.title.trim()
        ? settings.title.trim()
        : current.title || DEFAULT_MAINTENANCE_SETTINGS.title,
    message:
      settings.message !== undefined && settings.message.trim()
        ? settings.message.trim()
        : current.message || DEFAULT_MAINTENANCE_SETTINGS.message,
  };

  await Setting.findOneAndUpdate(
    { key: 'maintenance' },
    { value: JSON.stringify(updated), updatedAt: new Date() },
    { upsert: true, new: true }
  );

  return updated;
}

export interface AdminLoginAuditItem {
  id: string;
  timestamp: string;
  ip: string;
  username: string;
  status: 'success' | 'wrong_password' | 'captcha_failed' | 'locked';
  message: string;
}

export async function getAdminLoginHistory(): Promise<AdminLoginAuditItem[]> {
  try {
    await connectToDatabase();
    const setting = await Setting.findOne({ key: 'admin_login_audit' }).lean();
    if (setting && setting.value) {
      const parsed = JSON.parse(setting.value);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.error('Error fetching admin login audit:', err);
  }
  return [];
}

export async function recordAdminLoginAudit(
  entry: Omit<AdminLoginAuditItem, 'id' | 'timestamp'>
): Promise<void> {
  try {
    await connectToDatabase();
    const current = await getAdminLoginHistory();
    const nextItem: AdminLoginAuditItem = {
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ip: entry.ip || 'unknown',
      username: entry.username || '-',
      status: entry.status,
      message: entry.message,
    };
    const nextList = [nextItem, ...current].slice(0, 20);
    await Setting.findOneAndUpdate(
      { key: 'admin_login_audit' },
      { value: JSON.stringify(nextList), updatedAt: new Date() },
      { upsert: true, new: true }
    );
  } catch (err) {
    console.error('Error recording admin login audit:', err);
  }
}

export async function clearAdminLoginHistory(): Promise<void> {
  await connectToDatabase();
  await Setting.findOneAndUpdate(
    { key: 'admin_login_audit' },
    { value: '[]', updatedAt: new Date() },
    { upsert: true, new: true }
  );
}
