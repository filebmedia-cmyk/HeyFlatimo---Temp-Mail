'use client';

import React, { useState, useEffect } from 'react';

interface BrandDef {
  label: string;
  bg: string;
  svg: React.ReactNode;
}

const BRAND_LOGOS: Record<string, BrandDef> = {
  'google.com': {
    label: 'Google',
    bg: '#ffffff',
    svg: (
      <svg viewBox="0 0 24 24" className="w-full h-full">
        <path fill="#EA4335" d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z" />
        <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z" />
        <path fill="#FBBC05" d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.1 0 10 0 12s.6 3.9 1.6 5.6l3.7-2.8z" />
        <path fill="#34A853" d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 19.9 7.4 23 12 23z" />
      </svg>
    ),
  },
  'instagram.com': {
    label: 'Instagram',
    bg: '#ffffff',
    svg: (
      <svg viewBox="0 0 24 24" className="w-full h-full">
        <defs>
          <linearGradient id="senderIgGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#feda75" />
            <stop offset="35%" stopColor="#fa7e1e" />
            <stop offset="65%" stopColor="#d62976" />
            <stop offset="100%" stopColor="#4f5bd5" />
          </linearGradient>
        </defs>
        <rect width="20" height="20" x="2" y="2" rx="5" fill="url(#senderIgGrad)" />
        <circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" strokeWidth="2" />
        <circle cx="17.2" cy="6.8" r="1.2" fill="#fff" />
      </svg>
    ),
  },
  'discord.com': {
    label: 'Discord',
    bg: '#5865F2',
    svg: (
      <svg viewBox="0 0 24 24" fill="#ffffff" className="w-full h-full">
        <path d="M19.5 6.2A15.8 15.8 0 0 0 15.5 5l-.2.4c1.4.4 2 .9 2.7 1.5a11.3 11.3 0 0 0-4-.9 11.3 11.3 0 0 0-4 .9c.7-.6 1.5-1.1 2.7-1.5L12.5 5a15.8 15.8 0 0 0-4 1.2C6 9.9 5.3 13.5 5.6 17a16 16 0 0 0 4.9 2.5l.7-1.1a9.5 9.5 0 0 1-1.6-.8l.4-.3a11.5 11.5 0 0 0 8 0l.4.3c-.5.3-1.1.6-1.6.8l.7 1.1A16 16 0 0 0 22.4 17c.4-4-.7-7.6-2.9-10.8zM9.8 14.5c-.9 0-1.6-.8-1.6-1.8s.7-1.8 1.6-1.8 1.6.8 1.6 1.8-.7 1.8-1.6 1.8zm4.4 0c-.9 0-1.6-.8-1.6-1.8s.7-1.8 1.6-1.8 1.6.8 1.6 1.8-.7 1.8-1.6 1.8z" />
      </svg>
    ),
  },
  'tiktok.com': {
    label: 'TikTok',
    bg: '#000000',
    svg: (
      <svg viewBox="0 0 24 24" className="w-full h-full">
        <path fill="#25F4EE" d="M16.6 5.8A4.8 4.8 0 0 1 14 2h-3.1v13.2a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.5a5.8 5.8 0 1 0 5 5.7V8.7a7.8 7.8 0 0 0 4.5 1.4V7c-.7 0-1.4-.4-2-.9z" />
        <path fill="#FE2C55" d="M17.2 6.3A4.8 4.8 0 0 1 14.6 2.5h-2.5v13.2a2.6 2.6 0 1 1-2-2.5V10a5.8 5.8 0 1 0 4.5 5.7V9.2a7.8 7.8 0 0 0 4.6 1.4V7.5c-.7 0-1.4-.5-2-.9z" />
        <path fill="#ffffff" d="M16.9 6A4.8 4.8 0 0 1 14.3 2.2H11.5v13.2a2.6 2.6 0 1 1-2.3-2.6V9.7a5.8 5.8 0 1 0 5 5.7V8.9a7.8 7.8 0 0 0 4.5 1.4V7.2c-.6 0-1.3-.5-1.8-1.2z" />
      </svg>
    ),
  },
  'telegram.org': {
    label: 'Telegram',
    bg: '#229ED9',
    svg: (
      <svg viewBox="0 0 24 24" fill="#ffffff" className="w-full h-full">
        <path d="M21.5 4.2 2.9 11.4c-1.3.5-1.3 1.3-.2 1.6l4.8 1.5 11.1-7c.5-.3 1-.1.6.2l-9 8.1-.3 4.9c.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.3-1.9z" />
      </svg>
    ),
  },
  'github.com': {
    label: 'GitHub',
    bg: '#181717',
    svg: (
      <svg viewBox="0 0 24 24" fill="#ffffff" className="w-full h-full">
        <path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.9 1.3 1.9 1.3 1.1 1.9 2.9 1.3 3.6 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.3.5-2.4 1.3-3.2-.1-.3-.6-1.6.1-3.3 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6.2 0c2.3-1.5 3.4-1.2 3.4-1.2.7 1.7.2 3 .1 3.3.8.8 1.3 1.9 1.3 3.2 0 4.7-2.8 5.7-5.5 6 .4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5z" />
      </svg>
    ),
  },
  'openai.com': {
    label: 'OpenAI',
    bg: '#10A37F',
    svg: (
      <svg viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.9" className="w-full h-full">
        <circle cx="12" cy="12" r="7" />
        <path d="M12 5v14M5 12h14" />
      </svg>
    ),
  },
  'facebook.com': {
    label: 'Facebook / Meta',
    bg: '#1877F2',
    svg: (
      <svg viewBox="0 0 24 24" fill="#ffffff" className="w-full h-full">
        <path d="M14 13.5h2.5l1-4H14v-2c0-1 0-2 2-2h1.5V2.1C17.2 2 15.9 2 14.6 2 11.9 2 10 3.7 10 6.7v2.8H7v4h3V22h4v-8.5z" />
      </svg>
    ),
  },
  'x.com': {
    label: 'X / Twitter',
    bg: '#000000',
    svg: (
      <svg viewBox="0 0 24 24" fill="#ffffff" className="w-full h-full">
        <path d="M18.2 2.2h3.3l-7.2 8.2 8.5 11.3h-6.6l-5.2-6.8-6 6.8H1.7l7.7-8.8L1.3 2.2h6.8l4.7 6.2 5.4-6.2zm-1.2 17.5h1.8L7.1 4.1H5.2l11.8 15.6z" />
      </svg>
    ),
  },
  'apple.com': {
    label: 'Apple',
    bg: '#111111',
    svg: (
      <svg viewBox="0 0 24 24" fill="#ffffff" className="w-full h-full">
        <path d="M16.4 12.7c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.8-3.1.8-.6 0-1.6-.8-2.7-.7-1.4 0-2.7.8-3.4 2.1-1.5 2.5-.4 6.2 1 8.2.7 1 1.5 2.1 2.6 2 1-.1 1.4-.7 2.7-.7 1.3 0 1.6.7 2.7.7 1.1 0 1.8-1 2.5-2 .8-1.1 1.1-2.2 1.1-2.3-.1-.1-2.2-.9-2.2-3.3zM14.3 6.2c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .1 2-.5 2.5-1.2z" />
      </svg>
    ),
  },
  'microsoft.com': {
    label: 'Microsoft',
    bg: '#ffffff',
    svg: (
      <svg viewBox="0 0 24 24" className="w-full h-full">
        <path fill="#F25022" d="M2 2h9.5v9.5H2z" />
        <path fill="#7FBA00" d="M12.5 2H22v9.5h-9.5z" />
        <path fill="#00A4EF" d="M2 12.5h9.5V22H2z" />
        <path fill="#FFB900" d="M12.5 12.5H22V22h-9.5z" />
      </svg>
    ),
  },
  'netflix.com': {
    label: 'Netflix',
    bg: '#141414',
    svg: (
      <svg viewBox="0 0 24 24" className="w-full h-full">
        <path fill="#B20710" d="M6.5 2h3.3l4.7 13.7V2h3.3v20h-3.2L9.8 8.3V22H6.5V2z" />
        <path fill="#E50914" d="M6.5 2h3.3l7.9 20h-3.3L6.5 2z" />
      </svg>
    ),
  },
  'spotify.com': {
    label: 'Spotify',
    bg: '#1DB954',
    svg: (
      <svg viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" className="w-full h-full">
        <path d="M5 9.5c4.5-1.3 9.7-1 14 .9" />
        <path d="M6.3 13.3c3.7-1 7.9-.8 11.4.8" />
        <path d="M7.6 17c2.8-.7 6-.5 8.7.6" />
      </svg>
    ),
  },
  'whatsapp.com': {
    label: 'WhatsApp',
    bg: '#25D366',
    svg: (
      <svg viewBox="0 0 24 24" fill="#ffffff" className="w-full h-full">
        <path d="M12 2a9.9 9.9 0 0 0-8.6 14.9L2 22l5.3-1.4A10 10 0 1 0 12 2zm5.2 14.1c-.2.6-1.3 1.1-1.8 1.2-.5.1-1 .1-1.6-.1a14 14 0 0 1-5.8-4.7c-1.5-2-1.8-3.4-1.5-4.3.2-.6.7-1 1.2-1h.9c.3 0 .6.1.7.5l.8 1.9c.1.3.1.5-.1.7l-.5.6c-.2.2-.2.4 0 .7.5.9 1.4 1.8 2.4 2.4.3.2.5.1.7-.1l.6-.7c.2-.2.5-.3.8-.1l1.8.8c.3.2.5.4.5.7 0 .3-.1.9-.2 1.2z" />
      </svg>
    ),
  },
  'paypal.com': {
    label: 'PayPal',
    bg: '#003087',
    svg: (
      <svg viewBox="0 0 24 24" fill="#ffffff" className="w-full h-full">
        <path d="M8.4 20H5.5l1.9-12.5h5.2c2.8 0 4.5 1.3 4.1 3.9-.4 2.7-2.4 4.1-5.4 4.1H9.1L8.4 20z" />
        <path fill="#009CDE" d="M10.7 21.5H8l1.6-10h4.3c2.4 0 3.9 1.1 3.5 3.3-.4 2.3-2.1 3.5-4.7 3.5h-1.4l-.6 3.2z" />
      </svg>
    ),
  },
};

const BRAND_ALIASES: Record<string, string> = {
  'gmail.com': 'google.com',
  'googlemail.com': 'google.com',
  'facebookmail.com': 'facebook.com',
  'meta.com': 'facebook.com',
  'twitter.com': 'x.com',
  'discordapp.com': 'discord.com',
  'icloud.com': 'apple.com',
  'live.com': 'microsoft.com',
  'outlook.com': 'microsoft.com',
  'hotmail.com': 'microsoft.com',
  'netflix.net': 'netflix.com',
  'netflixmailer.com': 'netflix.com',
};

const ESP_RELAY_DOMAINS = new Set([
  'amazonses.com',
  'ses-smtp.com',
  'sendgrid.net',
  'sendgrid.com',
  'mailgun.org',
  'mailgun.com',
  'mandrillapp.com',
  'postmarkapp.com',
  'mtasv.net',
  'sparkpostmail.com',
  'exacttarget.com',
  'mktomail.com',
  'mailersend.net',
  'brevo.com',
  'sendinblue.com',
  'rsgsv.net',
  'mcsv.net',
  'mcdlv.net',
  'mailjet.com',
  'elasticemail.com',
  'smtp2go.com',
  'createsend.com',
  'cmail19.com',
  'cmail20.com',
]);

const BRAND_TEXT_MATCHERS: Array<{ regex: RegExp; domain: string }> = [
  { regex: /\bnetflix\b/i, domain: 'netflix.com' },
  { regex: /\binstagram\b/i, domain: 'instagram.com' },
  { regex: /\bdiscord\b/i, domain: 'discord.com' },
  { regex: /\btiktok\b/i, domain: 'tiktok.com' },
  { regex: /\btelegram\b/i, domain: 'telegram.org' },
  { regex: /\bgithub\b/i, domain: 'github.com' },
  { regex: /\b(?:openai|chatgpt)\b/i, domain: 'openai.com' },
  { regex: /\b(?:facebook|meta)\b/i, domain: 'facebook.com' },
  { regex: /\bspotify\b/i, domain: 'spotify.com' },
  { regex: /\bwhatsapp\b/i, domain: 'whatsapp.com' },
  { regex: /\bpaypal\b/i, domain: 'paypal.com' },
  { regex: /\b(?:microsoft|outlook)\b/i, domain: 'microsoft.com' },
  { regex: /\bapple\b/i, domain: 'apple.com' },
  { regex: /\bgoogle\b/i, domain: 'google.com' },
];

const STRIP_SUBDOMAINS = new Set([
  'mail',
  'email',
  'mg',
  'sg',
  'em',
  'mailer',
  'noreply',
  'no-reply',
  'notify',
  'notifications',
  'accounts',
  'account',
  'auth',
  'info',
  'e',
  'm',
  't',
  'bounce',
  'bounces',
  'newsletter',
  'news',
  'security',
  'support',
]);

const TWO_PART_TLDS = new Set([
  'co.id',
  'co.uk',
  'com.sg',
  'com.au',
  'or.id',
  'ac.id',
  'web.id',
  'my.id',
  'co.jp',
  'com.br',
]);

const AVATAR_PALETTE = [
  '#0066ff',
  '#ec4899',
  '#f97316',
  '#7c3aed',
  '#059669',
  '#dc2626',
  '#0891b2',
];

function extractSingleEmail(raw?: string): string {
  const candidate = (raw || '').trim();
  if (!candidate) return '';
  const angleMatch = candidate.match(/<([^>]+)>/);
  if (angleMatch?.[1]) return angleMatch[1].trim().toLowerCase();
  const inlineMatch = candidate.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return inlineMatch ? inlineMatch[0].trim().toLowerCase() : '';
}

function extractDisplayLabel(raw?: string): string {
  const candidate = (raw || '').trim();
  if (!candidate) return '';
  const beforeAngle = candidate.replace(/<[^>]+>/g, '').replace(/["']/g, '').trim();
  return beforeAngle;
}

function resolveSenderBrandAndDomain(
  sender?: string,
  senderAddress?: string,
  senderName?: string,
  subject?: string
): { email: string; rootDomain: string; brandKey: string | null } {
  // Prioritaskan `sender` (From header) dibanding `senderAddress` (SMTP Return-Path/ESP seperti amazonses.com)
  const primaryEmail = extractSingleEmail(sender);
  const secondaryEmail = extractSingleEmail(senderAddress);
  const primaryRoot = normalizeRootDomain(primaryEmail);
  const secondaryRoot = normalizeRootDomain(secondaryEmail);

  const chosenEmail =
    primaryRoot && !ESP_RELAY_DOMAINS.has(primaryRoot)
      ? primaryEmail
      : secondaryRoot && !ESP_RELAY_DOMAINS.has(secondaryRoot)
      ? secondaryEmail
      : primaryEmail || secondaryEmail;

  const chosenRoot = normalizeRootDomain(chosenEmail);
  if (chosenRoot && BRAND_LOGOS[chosenRoot]) {
    return { email: chosenEmail, rootDomain: chosenRoot, brandKey: chosenRoot };
  }

  // Cek kecocokan nama brand dari display name / local-part / subject (terutama jika melewati ESP relay seperti AWS SES)
  const nameHints = [
    senderName || '',
    extractDisplayLabel(sender),
    extractDisplayLabel(senderAddress),
    chosenEmail.split('@')[0] || '',
    subject || '',
  ]
    .filter(Boolean)
    .join(' ');

  for (const matcher of BRAND_TEXT_MATCHERS) {
    if (matcher.regex.test(nameHints)) {
      return {
        email: chosenEmail,
        rootDomain: chosenRoot && !ESP_RELAY_DOMAINS.has(chosenRoot) ? chosenRoot : matcher.domain,
        brandKey: matcher.domain,
      };
    }
  }

  // Jika domain yang tersisa adalah ESP relay (amazonses.com, sendgrid.net, dll), jangan tampilkan logo AWS/SendGrid
  if (chosenRoot && ESP_RELAY_DOMAINS.has(chosenRoot)) {
    return { email: chosenEmail, rootDomain: '', brandKey: null };
  }

  return { email: chosenEmail, rootDomain: chosenRoot, brandKey: null };
}

function normalizeRootDomain(email: string): string {
  const atIdx = email.indexOf('@');
  if (atIdx === -1) return '';
  const host = email
    .slice(atIdx + 1)
    .replace(/[^a-z0-9.-]/g, '');
  if (!host) return '';

  const parts = host.split('.').filter(Boolean);
  if (parts.length <= 2) return BRAND_ALIASES[host] || host;

  const lastTwo = parts.slice(-2).join('.');
  const keepLen = TWO_PART_TLDS.has(lastTwo) ? 3 : 2;

  while (
    parts.length > keepLen &&
    (STRIP_SUBDOMAINS.has(parts[0]) || /^em\d+$/i.test(parts[0]))
  ) {
    parts.shift();
  }

  const root = parts.length > keepLen ? parts.slice(-keepLen).join('.') : parts.join('.');
  return BRAND_ALIASES[root] || root;
}

function getFallbackColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

function isFetchablePublicDomain(domain: string): boolean {
  if (!domain || !domain.includes('.')) return false;
  if (
    domain.endsWith('.local') ||
    domain.endsWith('.internal') ||
    domain.endsWith('.localhost') ||
    domain === 'localhost'
  ) {
    return false;
  }
  return true;
}

interface SenderAvatarProps {
  sender?: string;
  senderAddress?: string;
  senderName?: string;
  subject?: string;
  size?: 'sm' | 'md';
}

export default function SenderAvatar({
  sender,
  senderAddress,
  senderName,
  subject,
  size = 'md',
}: SenderAvatarProps) {
  const { email, rootDomain, brandKey } = resolveSenderBrandAndDomain(
    sender,
    senderAddress,
    senderName,
    subject
  );
  const brand = brandKey ? BRAND_LOGOS[brandKey] : undefined;
  const [faviconFailed, setFaviconFailed] = useState(false);

  useEffect(() => {
    setFaviconFailed(false);
  }, [rootDomain]);

  const displayName = extractDisplayLabel(sender) || senderName;
  const labelSeed = (displayName || rootDomain || email || subject || '?').trim();
  const initial = labelSeed.replace(/^[^a-zA-Z0-9]+/, '').slice(0, 1).toUpperCase() || '?';
  const fallbackBg = getFallbackColor(rootDomain || email || labelSeed);

  const boxSizeClass =
    size === 'sm'
      ? 'w-7 h-7 sm:w-8 sm:h-8 p-1'
      : 'w-8 h-8 xs:w-9 xs:h-9 sm:w-10 sm:h-10 p-1.5';

  if (brand) {
    return (
      <div
        className={`${boxSizeClass} flex-shrink-0 border-[2px] border-[var(--border-color)] shadow-[1.5px_1.5px_0px_var(--shadow-color)] flex items-center justify-center overflow-hidden`}
        style={{ backgroundColor: brand.bg }}
        title={`${brand.label} (${rootDomain})`}
      >
        {brand.svg}
      </div>
    );
  }

  if (!faviconFailed && isFetchablePublicDomain(rootDomain)) {
    const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(rootDomain)}&sz=64`;
    return (
      <div
        className={`${boxSizeClass} flex-shrink-0 bg-white border-[2px] border-[var(--border-color)] shadow-[1.5px_1.5px_0px_var(--shadow-color)] flex items-center justify-center overflow-hidden`}
        title={rootDomain}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={faviconUrl}
          alt={rootDomain}
          loading="lazy"
          onError={() => setFaviconFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${boxSizeClass} flex-shrink-0 border-[2px] border-[var(--border-color)] shadow-[1.5px_1.5px_0px_var(--shadow-color)] flex items-center justify-center text-white font-heading font-black ${
        size === 'sm' ? 'text-xs' : 'text-xs sm:text-sm'
      } select-none`}
      style={{ backgroundColor: fallbackBg }}
      title={rootDomain || email || 'Pengirim'}
    >
      {initial}
    </div>
  );
}
