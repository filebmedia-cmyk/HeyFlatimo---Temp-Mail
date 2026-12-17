import { decodeQuotedPrintable } from '@/lib/formatters';

// Helper cerdas dan presisi tinggi untuk mengekstrak kode OTP dan Link Verifikasi dari pesan email

export interface ExtractedOtpResult {
  found: boolean;
  otp: string | null;
  allCandidates: string[];
  context?: string;
}

export interface ExtractedLinkItem {
  url: string;
  label: string;
  score: number;
  isVerification: boolean;
}

export interface ExtractedLinksResult {
  found: boolean;
  primaryLink: string | null;
  primaryLabel?: string | null;
  allLinks: string[];
}

/**
 * Pembersih Teks: Menghapus tanggal, waktu, format mata uang, dan pola angka non-OTP
 * agar tidak salah mendeteksi tanggal (misal: 15/09/2026, 2026, 10:45:30) sebagai kode OTP.
 */
function stripHiddenHtmlBlocks(input: string): string {
  if (!input) return '';
  return input
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(style|script|head|title)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
}

function normalizeOtpWhitespaceAndEntities(input: string): string {
  if (!input) return '';
  return decodeHtmlEntities(input)
    .replace(/&nbsp;|&#160;|&ensp;|&emsp;|&thinsp;/gi, ' ')
    .replace(/&zwnj;|&zwj;|&shy;|&#8203;|&#x200B;|[\u200B-\u200D\uFEFF]/gi, '');
}

function cleanTextForOtp(input: string): string {
  if (!input) return '';

  return normalizeOtpWhitespaceAndEntities(stripHiddenHtmlBlocks(input))
    // 1. Gabungkan digit OTP yang dipecah per tag HTML (misal <span>1</span><span>2</span>...<span>6</span>)
    .replace(
      /(?:<(?:span|b|strong|td|div|font|p)[^>]*>\s*[0-9]\s*<\/(?:span|b|strong|td|div|font|p)>\s*){4,8}/gi,
      (block) => ` ${block.replace(/<[^>]*>/g, '').replace(/\s+/g, '')} `
    )
    // 2. Ganti block-level / line-break HTML tags dengan newline agar baris tetap terjaga
    .replace(/<\/?(?:br|p|div|tr|li|h[1-6]|td|th|table|section|article|header|footer)[^>]*>/gi, '\n')
    // 3. Ganti sisa inline HTML tags dengan spasi agar kata dan angka tetap punya batas kata (\b)
    .replace(/<[^>]*>/g, ' ')

    // 3. Hapus URL lengkap dan email terlebih dahulu agar angka di URL/email tidak dianggap OTP
    .replace(/https?:\/\/[^\s<>"']+/gi, ' ')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, ' ')

    // 4. Hapus format Tanggal ISO (2026-09-15T10:45:00Z)
    .replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/gi, ' ')

    // 5. Hapus Tanggal Standar (YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, YYYY/MM/DD, DD.MM.YYYY)
    .replace(/\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}\b/g, ' ')

    // 6. Hapus Tanggal Nama Bulan (misal: "15 September 2026", "15 Sep 2026", "September 15, 2026")
    .replace(
      /\b\d{1,2}\s+(?:Jan(?:uari)?|Feb(?:ruari)?|Mar(?:et)?|Apr(?:il)?|Mei|May|Jun(?:i)?|Jul(?:i)?|Agu(?:stus)?|Aug(?:ust)?|Sep(?:tember)?|Okt(?:ober)?|Oct(?:ober)?|Nov(?:ember)?|Des(?:ember)?|Dec(?:ember)?)\s+\d{2,4}\b/gi,
      ' '
    )
    .replace(
      /\b(?:Jan(?:uari)?|Feb(?:ruari)?|Mar(?:et)?|Apr(?:il)?|Mei|May|Jun(?:i)?|Jul(?:i)?|Agu(?:stus)?|Aug(?:ust)?|Sep(?:tember)?|Okt(?:ober)?|Oct(?:ober)?|Nov(?:ember)?|Des(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{2,4}\b/gi,
      ' '
    )

    // 7. Hapus Waktu/Jam (HH:MM:SS, HH:MM WIB/AM/PM)
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:WIB|WITA|WIT|AM|PM|UTC|GMT))?\b/gi, ' ')

    // 8. Hapus Nominal Uang / Rupiah (Rp 250.000, $100.00)
    .replace(/(?:Rp|IDR|\$|€|£|¥)\s*[\d.,]+/gi, ' ')

    // 9. Hapus format nomor telepon / seluler (>= 9 digit atau pakai pemisah area code, aman untuk OTP 4-8 digit awalan 0)
    .replace(/(?:\+62|62|08)\d{7,12}\b/g, ' ')
    .replace(/\(\s*0\d{1,4}\s*\)[-.\s]?\d{3,4}[-.\s]?\d{3,5}\b/g, ' ')
    .replace(/\b0\d{2,4}[-.\s]\d{3,4}[-.\s]\d{3,5}\b/g, ' ');
}

export function extractOtp(text: string = '', html: string = '', subject: string = ''): ExtractedOtpResult {
  const candidates: string[] = [];

  const decodedSubject = decodeQuotedPrintable(subject || '');
  const decodedText = decodeQuotedPrintable(text || '');
  const decodedHtml = decodeQuotedPrintable(html || '');

  // Bersihkan subject dan konten dari tanggal/waktu dan artefak HTML
  const cleanSubject = cleanTextForOtp(decodedSubject);
  const cleanBody = cleanTextForOtp(`${decodedText}\n${decodedHtml}`);
  const combined = `${cleanSubject}\n${cleanBody}`;

  // Gabungkan digit OTP yang dipisah spasi/tanda hubung bila ada konteks OTP (misal "1 2 3 4 5 6" atau "123-456")
  const hasAuthContext = /(?:otp|code|kode|verif|aktivasi|activate|confirm|konfirmasi|login|masuk|passcode|pin|auth|security|keamanan|token|account|akun|daftar|register|signup|sign in)/i.test(
    `${decodedSubject} ${decodedText} ${decodedHtml}`
  );

  const normalizedCombined = hasAuthContext
    ? combined
        // Format 3-3 digit seperti "123-456" atau "123 456"
        .replace(/\b(\d{3})[-\s](\d{3})\b/g, '$1$2')
        // Format digit satu per satu seperti "1 2 3 4 5 6" (4-8 digit)
        .replace(/\b((?:\d\s+){3,7}\d)\b/g, (m) => m.replace(/\s+/g, ''))
    : combined;

  // 1. PRIORITY TIER 1: Pola Kontekstual Kuat (Indonesian & English)
  const sep = `[\\s:=#\\-."'\\[\\]()*]*`;
  const highConfidenceRegexes = [
    // Subjek / kalimat dengan angka di depan
    /\b([0-9]{4,8})\b[\s\S]{0,40}(?:is\s+your|adalah\s+kode|adalah\s+OTP|verification\s+code|kode\s+verifikasi|to\s+verify\s+your|untuk\s+verifikasi)/i,
    // Pola Frasa Kode Verifikasi / Keamanan / Konfirmasi
    new RegExp(
      `(?:kode\\s+(?:verifikasi|keamanan|konfirmasi|otp|akses|rahasia|masuk|login)(?:\\s+(?:anda|kamu|ini|berikut))?(?:\\s+(?:adalah|:))?|verification\\s+code|security\\s+code|confirmation\\s+code|otp\\s+code|login\\s+code|passcode)${sep}([0-9]{4,8})\\b`,
      'i'
    ),
    // Pola dengan nama layanan di tengah ("Your OpenAI code is: 123456", "Kode Shopee Anda: 123456")
    new RegExp(
      `(?:your|the|kode|otp|ini|berikut)\\s+(?:[\\w.-]+\\s+){0,3}(?:otp|code|kode|passcode|pin)(?:\\s+(?:is|adalah|anda|kamu))?${sep}([0-9]{4,8})\\b`,
      'i'
    ),
    // Pola "use code / enter code / masukkan kode / gunakan kode"
    new RegExp(
      `(?:kode\\s+(?:anda|kamu|ini)\\s+(?:adalah|:)|your\\s+(?:code|otp|passcode)\\s+(?:is|:)|use\\s+(?:the\\s+)?(?:following\\s+)?code|enter\\s+(?:the\\s+)?(?:following\\s+)?code|masukkan\\s+kode(?:\\s+berikut)?|gunakan\\s+kode)${sep}([0-9]{4,8})\\b`,
      'i'
    ),
    // Pola angka yang diikuti keterangan verifikasi
    /\b([0-9]{4,8})\b[\s\S]{0,35}(?:is\s+your\s+(?:verification|security|login|otp|confirmation|access)\s+code|adalah\s+kode\s+(?:verifikasi|keamanan|otp|akses|masuk)|is\s+your\s+code)/i,
    // Pola label OTP/Kode murni
    new RegExp(`(?:one[- ]time\\s+password|passcode)${sep}([0-9]{4,8})\\b`, 'i'),
    new RegExp(`\\botp${sep}([0-9]{4,8})\\b`, 'i'),
    new RegExp(`\\bkode${sep}([0-9]{4,8})\\b`, 'i'),
    new RegExp(`\\bcode${sep}([0-9]{4,8})\\b`, 'i'),
  ];

  // Cari di Subject terlebih dahulu jika ada context kata kunci
  const hasSubjectKeyword = /(?:otp|code|kode|verif|confirm|passcode|pin|auth|security|keamanan)/i.test(decodedSubject);
  if (hasSubjectKeyword) {
    const subjNormalized = cleanSubject
      .replace(/\b(\d{3})[-\s](\d{3})\b/g, '$1$2')
      .replace(/\b((?:\d\s+){3,7}\d)\b/g, (m) => m.replace(/\s+/g, ''));
    const subjMatches = subjNormalized.match(/\b([0-9]{4,8})\b/g) || [];
    for (const c of subjMatches) {
      const num = parseInt(c, 10);
      if (c.length === 4 && num >= 1950 && num <= 2050) continue;
      if (!candidates.includes(c)) {
        candidates.push(c);
      }
    }
  }

  // Cari pola high confidence di seluruh konten bersih
  for (const regex of highConfidenceRegexes) {
    let match;
    const globalRegex = new RegExp(regex.source, 'gi');
    while ((match = globalRegex.exec(normalizedCombined)) !== null) {
      const code = match[1];
      if (code && !candidates.includes(code)) {
        candidates.push(code);
      }
    }
  }

  // 2. PRIORITY TIER 2: HTML Element dengan penekanan kuat (code, strong, b, h1-h4, span, td, div, p)
  if (candidates.length === 0 && hasAuthContext && decodedHtml) {
    const cleanedHtmlForStruct = normalizeOtpWhitespaceAndEntities(stripHiddenHtmlBlocks(decodedHtml));
    const htmlStructuralRegex =
      /<(?:code|strong|b|h1|h2|h3|h4|span|td|div|p)[^>]*>[\s\r\n]*([0-9]{4,8})[\s\r\n]*<\/(?:code|strong|b|h1|h2|h3|h4|span|td|div|p)>/gi;
    let match;
    while ((match = htmlStructuralRegex.exec(cleanedHtmlForStruct)) !== null) {
      const code = match[1];
      if (code && !candidates.includes(code)) {
        candidates.push(code);
      }
    }
  }

  // 3. PRIORITY TIER 3: Angka 4-8 digit yang berdiri sendiri pada 1 baris dalam email ber-konteks auth
  if (candidates.length === 0 && hasAuthContext) {
    const standaloneRegex = /(?:^|\n)\s*([0-9]{4,8})\s*(?:\n|$)/gm;
    let match;
    while ((match = standaloneRegex.exec(normalizedCombined)) !== null) {
      const code = match[1];
      if (code && !candidates.includes(code)) {
        candidates.push(code);
      }
    }
  }

  // Filter kandidat: buang jika tahun (1950-2050) atau format tidak wajar
  const validCandidates = candidates.filter((c) => {
    const num = parseInt(c, 10);
    // Tolak tahun umum
    if (c.length === 4 && num >= 1950 && num <= 2050) return false;
    // Tolak angka terlalu pendek (<4) atau terlalu panjang (>8)
    if (c.length < 4 || c.length > 8) return false;
    return true;
  });

  const primaryOtp = validCandidates.length > 0 ? validCandidates[0] : null;

  return {
    found: primaryOtp !== null,
    otp: primaryOtp,
    allCandidates: validCandidates,
  };
}

/**
 * Decode HTML entities in URLs and text
 */
export function decodeHtmlEntities(str: string = ''): string {
  if (!str) return '';
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .replace(/&#39;/gi, "'")
    .replace(/&#x3D;/gi, '=')
    .replace(/&#61;/gi, '=')
    .replace(/&equals;/gi, '=')
    .replace(/&#x2F;/gi, '/')
    .replace(/&#47;/gi, '/');
}

/**
 * Pembersih URL mentah: menghapus karakter pembungkus, spasi/newline internal, artefak Quoted-Printable, dan tanda baca di akhir
 */
export function cleanRawUrl(url: string = ''): string {
  if (!url) return '';
  let cleaned = decodeQuotedPrintable(decodeHtmlEntities(url));
  // Hapus sisa artefak Quoted-Printable di awal URL (seperti 3D' atau 3D" atau =3D)
  cleaned = cleaned.replace(/^(?:=3D|3D)['"]?/i, '');
  // Bersihkan spasi dan newline internal (misal URL terpecah baris di HTML attribute)
  cleaned = cleaned.replace(/[\r\n\t\s]+/g, '').trim();
  // Bersihkan tanda baca trailing yang tidak sengaja terbawa dari akhir kalimat
  cleaned = cleaned.replace(/[.,;:!?)\]}>"']+$/g, '');
  // Bersihkan kurung pembuka atau kutip di depan
  cleaned = cleaned.replace(/^[<(\[{'"]+/g, '');
  // Bersihkan trailing = atau =3D yang menggantung di akhir URL
  cleaned = cleaned.replace(/(?:=3D|=)+$/i, '');
  return cleaned;
}

/**
 * Decode nested/wrapped redirect tracking URLs secara aman tanpa memotong parameter query string
 * e.g. https://email.company.com/click?url=https%3A%2F%2Fapp.com%2Fverify%3Ftoken%3D123%26sig%3D456
 */
export function unwrapTrackingUrl(rawUrl: string = ''): string {
  if (!rawUrl) return '';
  try {
    const cleanUrl = rawUrl.replace(/&amp;/g, '&');
    const parsed = new URL(cleanUrl);
    const targetKeys = [
      'url',
      'target',
      'dest',
      'destination',
      'redirect',
      'next',
      'redirect_to',
      'redirect_uri',
      'u',
      'r',
      'link',
      'continue',
    ];

    for (const key of targetKeys) {
      if (parsed.searchParams.has(key)) {
        const val = parsed.searchParams.get(key) || '';

        // Kasus 1: URL mentah dimulai langsung dengan http:// atau https://
        if (val.startsWith('http://') || val.startsWith('https://')) {
          const searchStr = parsed.search.slice(1);
          const keyIdx = searchStr.search(new RegExp(`(?:^|&)${key}=https?://`, 'i'));
          if (keyIdx !== -1) {
            const afterKey = searchStr.slice(keyIdx + key.length + (searchStr[keyIdx] === '&' ? 2 : 1));
            if (afterKey.startsWith('http://') || afterKey.startsWith('https://')) {
              try {
                new URL(afterKey);
                return afterKey;
              } catch {}
            }
          }
          try {
            new URL(val);
            return val;
          } catch {}
        }

        // Kasus 2: URL ter-encode dalam query (e.g. https%3A%2F%2F...)
        if (/^https?%3A/i.test(val)) {
          try {
            const decoded = decodeURIComponent(val);
            if (decoded.startsWith('http://') || decoded.startsWith('https://')) {
              new URL(decoded);
              return decoded;
            }
          } catch {}
        }
      }
    }
  } catch (e) {
    // Abaikan jika bukan URL valid
  }
  return rawUrl;
}

export function extractLinks(text: string = '', html: string = ''): ExtractedLinksResult {
  const linkCandidates: ExtractedLinkItem[] = [];
  const seenUrls = new Set<string>();

  // Normalisasi Quoted-Printable (decode =3D, =20, soft breaks, dll)
  const normalizedHtml = decodeQuotedPrintable(html || '');
  let normalizedText = decodeQuotedPrintable(text || '');

  // Sambung URL plain text yang terpotong ke baris baru
  for (let i = 0; i < 3; i++) {
    normalizedText = normalizedText.replace(
      /(https?:\/\/[^\s<>"'\r\n]+)\r?\n\s*([a-zA-Z0-9%_.~#&?=\-]+)/gi,
      (m, p1, p2) => {
        if (/[=?&/_#\-]$/.test(p1) || /^[=&?#]/.test(p2)) {
          return p1 + p2;
        }
        return m;
      }
    );
  }

  // 1. Ekstrak dari Tag HTML `<a ... href="...">Text</a>`
  const anchorTagRegex = /<a\b([\s\S]*?)>([\s\S]*?)<\/a>/gi;
  let anchorMatch;

  while ((anchorMatch = anchorTagRegex.exec(normalizedHtml)) !== null) {
    const tagAttrs = anchorMatch[1] || '';
    const innerHtml = anchorMatch[2] || '';

    // Tangkap href baik menggunakan petik ganda, petik tunggal, maupun tanpa petik
    const hrefMatch = tagAttrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (!hrefMatch) continue;

    const rawHref = hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || '';
    const cleanedHref = cleanRawUrl(rawHref);

    if (!cleanedHref.startsWith('http://') && !cleanedHref.startsWith('https://')) continue;

    // Filter link tidak relevan / media / schema
    const lowerUrl = cleanedHref.toLowerCase();
    if (
      lowerUrl.includes('schemas.microsoft.com') ||
      lowerUrl.includes('w3.org') ||
      lowerUrl.includes('schema.org') ||
      lowerUrl.startsWith('mailto:') ||
      lowerUrl.startsWith('javascript:') ||
      lowerUrl.endsWith('.png') ||
      lowerUrl.endsWith('.jpg') ||
      lowerUrl.endsWith('.jpeg') ||
      lowerUrl.endsWith('.gif') ||
      lowerUrl.endsWith('.svg') ||
      lowerUrl.endsWith('.css')
    ) {
      continue;
    }

    // Bersihkan inner text dari tag child (misal <span> atau <b>)
    const labelText = decodeHtmlEntities(innerHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());

    // Ambil konteks di sekitar tag ini (150 karakter sebelum dan sesudah)
    const matchIndex = anchorMatch.index;
    const surroundingSnippet = normalizedHtml
      .slice(Math.max(0, matchIndex - 150), matchIndex + anchorMatch[0].length + 150)
      .replace(/<[^>]*>/g, ' ');

    let score = 0;
    const lowerLabel = labelText.toLowerCase();
    const lowerSurrounding = surroundingSnippet.toLowerCase();

    // ==========================================
    // SKORING: Teks Tombol / Anchor Label
    // ==========================================
    const highIntentLabelKeywords = [
      'verifikasi',
      'verify',
      'aktivasi',
      'activate',
      'aktifkan',
      'konfirmasi',
      'confirm',
      'langganan',
      'subscription',
      'subscribe',
      'ini link',
      'this link',
      'link verifikasi',
      'link aktivasi',
      'buka link',
      'klik di sini',
      'klik disini',
      'click here',
      'get started',
      'complete registration',
      'claim access',
      'masuk akun',
      'log in',
      'login',
      'setujui',
    ];

    for (const kw of highIntentLabelKeywords) {
      if (lowerLabel.includes(kw)) {
        score += 60;
        break;
      }
    }

    // Spesifik frase aksi verifikasi
    if (
      lowerLabel.includes('verifikasi email') ||
      lowerLabel.includes('verifikasi akun') ||
      lowerLabel.includes('verify email') ||
      lowerLabel.includes('verify account') ||
      lowerLabel.includes('aktifkan akun') ||
      lowerLabel.includes('activate account') ||
      lowerLabel.includes('konfirmasi langganan') ||
      lowerLabel.includes('confirm subscription') ||
      lowerLabel.includes('ini link') ||
      lowerLabel.includes('link verifikasi')
    ) {
      score += 40;
    }

    // ==========================================
    // SKORING: URL & Query Token
    // ==========================================
    const urlIntentKeywords = [
      'verify',
      'verification',
      'activate',
      'activation',
      'confirm',
      'confirmation',
      'subscribe',
      'subscription',
      'token',
      'auth',
      'magic',
      'validate',
      'action',
      'signup',
      'register',
      'access',
    ];

    for (const kw of urlIntentKeywords) {
      if (lowerUrl.includes(kw)) {
        score += 35;
        break;
      }
    }

    // Ada parameter token / kode keamanan di URL (misal ?token=... / ?code=... / ?key=...)
    if (/(?:token|code|key|auth|sig|signature|hash|id|uuid|ticket)=/i.test(cleanedHref)) {
      score += 25;
    }

    // ==========================================
    // SKORING: Konteks Kalimat Sekitar Tombol
    // ==========================================
    if (
      lowerSurrounding.includes('verifikasi') ||
      lowerSurrounding.includes('aktifkan') ||
      lowerSurrounding.includes('konfirmasi') ||
      lowerSurrounding.includes('langganan') ||
      lowerSurrounding.includes('verify') ||
      lowerSurrounding.includes('activate') ||
      lowerSurrounding.includes('confirm') ||
      lowerSurrounding.includes('subscription')
    ) {
      score += 20;
    }

    // Tombol CTA (Class seperti btn, button, cta)
    if (/(?:btn|button|cta|action-link|verify-btn)/i.test(tagAttrs)) {
      score += 20;
    }

    // ==========================================
    // PENALTI: Link Unsubscribe / Social / Privacy
    // ==========================================
    const isUnsubscribe =
      lowerLabel.includes('unsubscribe') ||
      lowerLabel.includes('berhenti langganan') ||
      lowerUrl.includes('unsubscribe') ||
      lowerUrl.includes('optout') ||
      lowerUrl.includes('opt-out');

    const isPrivacyOrTerms =
      lowerLabel.includes('privacy') ||
      lowerLabel.includes('terms') ||
      lowerLabel.includes('syarat') ||
      lowerLabel.includes('ketentuan') ||
      lowerLabel.includes('kebijakan') ||
      lowerUrl.includes('privacy') ||
      lowerUrl.includes('terms');

    const isSocialMedia = /(?:facebook\.com|twitter\.com|x\.com|instagram\.com|linkedin\.com|youtube\.com|tiktok\.com)/i.test(
      lowerUrl
    );

    if (isUnsubscribe) score -= 200;
    if (isPrivacyOrTerms) score -= 150;
    if (isSocialMedia) score -= 150;

    const finalUrl = unwrapTrackingUrl(cleanedHref);

    if (!seenUrls.has(finalUrl)) {
      seenUrls.add(finalUrl);
      linkCandidates.push({
        url: finalUrl,
        label: labelText || 'Buka Tautan',
        score,
        isVerification: score >= 40,
      });
    }
  }

  // 2. Ekstrak URL polos dari plain text & HTML
  const combinedContent = `${normalizedHtml}\n${normalizedText}`;
  const plainUrlRegex = /(https?:\/\/[^\s<>"'\r\n]+)/gi;
  let textMatch;
  while ((textMatch = plainUrlRegex.exec(combinedContent)) !== null) {
    const rawUrl = textMatch[1];
    const cleanedUrl = cleanRawUrl(rawUrl);
    const finalUrl = unwrapTrackingUrl(cleanedUrl);
    const lowerUrl = finalUrl.toLowerCase();

    if (!finalUrl.startsWith('http://') && !finalUrl.startsWith('https://')) continue;
    if (seenUrls.has(finalUrl)) continue;

    if (
      lowerUrl.includes('schemas.microsoft.com') ||
      lowerUrl.includes('w3.org') ||
      lowerUrl.includes('schema.org') ||
      lowerUrl.endsWith('.png') ||
      lowerUrl.endsWith('.jpg')
    ) {
      continue;
    }

    let score = 20;
    if (
      /(?:verify|verifikasi|activate|aktifkan|confirm|konfirmasi|token|auth|magic|subscribe|langganan|signup)/i.test(
        lowerUrl
      )
    ) {
      score += 50;
    }
    if (/(?:token|code|key|auth|sig|signature)=/i.test(finalUrl)) {
      score += 30;
    }

    if (lowerUrl.includes('unsubscribe') || lowerUrl.includes('optout')) score -= 200;
    if (lowerUrl.includes('privacy') || lowerUrl.includes('terms')) score -= 150;

    seenUrls.add(finalUrl);
    linkCandidates.push({
      url: finalUrl,
      label: 'Buka Link Verifikasi',
      score,
      isVerification: score >= 40,
    });
  }

  // Urutkan berdasarkan skor tertinggi
  linkCandidates.sort((a, b) => b.score - a.score);

  const validVerificationLinks = linkCandidates.filter((l) => l.isVerification && l.score > 0);
  const primaryItem =
    validVerificationLinks.length > 0
      ? validVerificationLinks[0]
      : linkCandidates[0]?.score > 0
      ? linkCandidates[0]
      : null;

  return {
    found: primaryItem !== null,
    primaryLink: primaryItem ? primaryItem.url : null,
    primaryLabel: primaryItem ? primaryItem.label : null,
    allLinks: linkCandidates.map((l) => l.url),
  };
}
