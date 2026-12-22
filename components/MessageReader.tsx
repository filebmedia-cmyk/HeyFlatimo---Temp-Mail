'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  Trash2,
  Copy,
  Check,
  Code,
  Eye,
  Mail,
  Clock,
  User,
  Inbox,
  Sparkles,
  ArrowUpRight,
  ShieldCheck,
  Zap,
  Paperclip,
} from 'lucide-react';

function formatAttachmentSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
import { formatEmailBody, formatDateWIB, escapeHtml } from '@/lib/formatters';
import { extractOtp, extractLinks } from '@/lib/otpParser';
import { playSound } from '@/lib/sound';
import { copyToClipboard } from '@/lib/clipboard';
import SenderAvatar from './SenderAvatar';

export interface EmailMessage {
  id: string;
  recipient: string;
  sender: string;
  senderName?: string;
  senderAddress?: string;
  subject: string;
  bodyHtml?: string;
  bodyText?: string;
  isRead: boolean;
  createdAt: string | Date;
  expiresAt?: string | Date;
  attachments?: Array<{ filename: string; contentType: string; size: number }>;
}

interface MessageReaderProps {
  message: EmailMessage | null;
  onBack?: () => void;
  onDelete: (id: string) => void;
  onCopyText: (text: string) => void;
  onCopySuccess?: (msg: string) => void;
}

export default function MessageReader({
  message,
  onBack,
  onDelete,
  onCopyText,
  onCopySuccess,
}: MessageReaderProps) {
  const [viewRaw, setViewRaw] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedOtpValue, setCopiedOtpValue] = useState<string | null>(null);

  if (!message) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-8 text-center bg-[var(--card-bg)] min-h-[350px] select-none">
        <div className="w-14 h-14 sm:w-16 sm:h-16 bg-[var(--color-yellow)] border-[2.5px] sm:border-[3px] border-[var(--border-color)] flex items-center justify-center mb-3 sm:mb-4 shadow-[3px_3px_0px_var(--shadow-color)] sm:shadow-[4px_4px_0px_var(--shadow-color)] motion-float">
          <Inbox className="w-7 h-7 sm:w-8 sm:h-8 text-black" />
        </div>
        <h3 className="font-heading font-black text-sm sm:text-lg uppercase tracking-wider mb-1 text-[var(--text-main)]">
          PILIH PESAN UNTUK DIBACA
        </h3>
        <p className="font-mono-custom text-[11px] sm:text-xs text-[var(--text-muted)] max-w-xs mb-4">
          Klik salah satu pesan dari daftar email di sebelah kiri untuk melihat konten lengkapnya.
        </p>
        {onBack && (
          <button
            onClick={onBack}
            className="brutal-btn bg-[var(--color-yellow)] text-black px-3.5 py-2 text-xs font-black md:hidden flex items-center gap-1.5 shadow-[2px_2px_0px_var(--shadow-color)]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>KEMBALI KE DAFTAR PESAN</span>
          </button>
        )}
      </div>
    );
  }

  const handleCopyBody = () => {
    const content = message.bodyText || message.bodyHtml || '';
    onCopyText(content);
    playSound('success');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formattedHtml = formatEmailBody(message.bodyHtml || message.bodyText);
  const otpResult = extractOtp(message.bodyText, message.bodyHtml, message.subject);
  const linksResult = extractLinks(message.bodyText, message.bodyHtml);

  const handleCopyLink = async (url: string) => {
    const ok = await copyToClipboard(url);
    if (ok) {
      playSound('success');
      setCopiedLink(true);
      onCopySuccess?.('Link verifikasi berhasil disalin!');
      setTimeout(() => setCopiedLink(false), 2000);
    } else {
      playSound('error');
    }
  };

  const handleCopyOtp = async (otp: string) => {
    const ok = await copyToClipboard(otp);
    if (ok) {
      playSound('success');
      setCopiedOtpValue(otp);
      onCopySuccess?.(`Kode OTP ${otp} berhasil disalin!`);
      setTimeout(() => {
        setCopiedOtpValue((prev) => (prev === otp ? null : prev));
      }, 2000);
    } else {
      playSound('error');
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[var(--card-bg)] h-full min-h-0 overflow-hidden border-0 md:border-l-[3px] lg:border-l-[3.5px] border-[var(--border-color)]">
      {/* Reader Top Header Bar */}
      <div className="border-b-[2.5px] sm:border-b-[3.5px] border-[var(--border-color)] bg-[#f8fafc] dark:bg-zinc-900 p-2.5 xs:p-3 sm:p-4 flex flex-col gap-2 flex-shrink-0">
        {/* Mobile Back Button & Action Controls */}
        <div className="flex items-center justify-between gap-2">
          {onBack && (
            <button
              onClick={() => {
                playSound('click');
                onBack();
              }}
              className="brutal-btn bg-[var(--color-yellow)] text-black hover:bg-yellow-400 px-2.5 xs:px-3 py-1.5 text-[11px] xs:text-xs font-black flex items-center gap-1 md:hidden group shadow-[2px_2px_0px_var(--shadow-color)]"
            >
              <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform flex-shrink-0" />
              <span>DAFTAR PESAN</span>
            </button>
          )}

          <div className="hidden md:flex items-center gap-1.5 text-xs font-mono-custom font-black text-[var(--color-blue)] uppercase">
            <Mail className="w-4 h-4" />
            <span>BACA PESAN</span>
          </div>

          <div className="flex items-center gap-1.5 xs:gap-2 ml-auto">
            {/* Toggle Raw Text / HTML */}
            <button
              onClick={() => {
                playSound('click');
                setViewRaw(!viewRaw);
              }}
              className="brutal-btn bg-[var(--color-orange)] text-white hover:bg-orange-600 px-2.5 xs:px-3 py-1.5 text-[11px] xs:text-xs flex items-center gap-1 font-mono-custom font-bold group shadow-[2px_2px_0px_var(--shadow-color)]"
              title={viewRaw ? 'Tampilkan Mode HTML Preview' : 'Tampilkan Plain Text / Raw'}
            >
              {viewRaw ? (
                <Eye className="w-3.5 h-3.5 group-hover:scale-110 transition-transform flex-shrink-0" />
              ) : (
                <Code className="w-3.5 h-3.5 group-hover:scale-110 transition-transform flex-shrink-0" />
              )}
              <span>{viewRaw ? 'PREVIEW' : 'RAW'}</span>
            </button>

            {/* Copy Text Button */}
            <button
              onClick={handleCopyBody}
              className="brutal-btn bg-[var(--color-blue)] text-white hover:bg-sky-600 px-2.5 xs:px-3 py-1.5 text-[11px] xs:text-xs flex items-center gap-1 font-mono-custom font-bold group shadow-[2px_2px_0px_var(--shadow-color)]"
              title="Salin isi teks email"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-white flex-shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 group-hover:-rotate-12 transition-transform flex-shrink-0" />
              )}
              <span>{copied ? 'TERSALIN' : 'SALIN'}</span>
            </button>

            {/* Delete Message Button */}
            <button
              onClick={() => {
                playSound('delete');
                onDelete(message.id);
              }}
              className="brutal-btn bg-[var(--color-red)] text-white hover:bg-red-600 px-2.5 xs:px-3 py-1.5 text-[11px] xs:text-xs flex items-center gap-1 group shadow-[2px_2px_0px_var(--shadow-color)]"
              title="Hapus pesan ini"
            >
              <Trash2 className="w-3.5 h-3.5 group-hover:rotate-12 transition-transform flex-shrink-0" />
              <span className="hidden xs:inline">HAPUS</span>
            </button>
          </div>
        </div>

        {/* Subject */}
        <h2 className="font-heading font-black text-xs xs:text-sm sm:text-base md:text-lg uppercase tracking-tight text-[var(--text-main)] break-words line-clamp-2">
          {message.subject || '(Tanpa Subjek)'}
        </h2>

        {/* Sender & Date Info */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 pt-1.5 sm:pt-2 border-t-[1.5px] sm:border-t-[2px] border-dashed border-[var(--border-color)] text-[10px] xs:text-[11px] sm:text-xs font-mono-custom">
          <div className="flex items-center gap-2 text-[var(--text-main)] min-w-0">
            <SenderAvatar
              sender={message.sender}
              senderAddress={message.senderAddress}
              senderName={message.senderName}
              subject={message.subject}
              size="sm"
            />
            <span className="font-black truncate max-w-[180px] xs:max-w-[260px] sm:max-w-none">
              DARI: {message.sender}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[var(--text-muted)] flex-shrink-0 ml-auto sm:ml-0">
            {message.attachments && message.attachments.length > 0 && (
              <span className="inline-flex items-center gap-1 bg-sky-100 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 border border-sky-400 px-1.5 py-0.2 font-black text-[9px] xs:text-[10px]">
                <Paperclip className="w-2.5 h-2.5" />
                <span>{message.attachments.length} LAMPIRAN</span>
              </span>
            )}
            <Clock className="w-3 h-3 text-[var(--color-orange)] flex-shrink-0" />
            <span className="bg-[var(--color-yellow)] text-black border border-[var(--border-color)] sm:border-2 px-1.5 py-0.2 font-black text-[9px] xs:text-[10px] sm:text-[11px] shadow-[1px_1px_0px_var(--shadow-color)]">
              {formatDateWIB(message.createdAt)}
            </span>
          </div>
        </div>
      </div>

      {/* 1-Click Verification / Magic Link Detector & Quick OTP Banner */}
      {(otpResult.found || linksResult.found || (message.attachments && message.attachments.length > 0)) && (
        <div className="bg-[#f0f9ff] dark:bg-zinc-900 border-b-[2px] sm:border-b-[3px] border-[var(--border-color)] p-2 xs:p-2.5 sm:p-3 space-y-2 flex-shrink-0">
          {/* Quick OTP Detection Bar */}
          {otpResult.found && otpResult.otp && (
            <div className="p-2 xs:p-2.5 sm:p-3 bg-amber-50 dark:bg-amber-950/40 border-[2px] border-amber-400 dark:border-amber-600 flex flex-col gap-2 shadow-[2px_2px_0px_var(--shadow-color)] motion-scale-in">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 bg-[var(--color-yellow)] text-black border border-[var(--border-color)] flex items-center justify-center flex-shrink-0 shadow-[1px_1px_0px_var(--shadow-color)]">
                    <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-black fill-black" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[8px] xs:text-[9px] font-mono-custom font-black text-amber-700 dark:text-amber-300 uppercase block leading-none">
                      KODE OTP TERDETEKSI
                    </span>
                    <span className="font-mono-custom font-black text-sm xs:text-base sm:text-lg text-black dark:text-white tracking-widest select-all">
                      {otpResult.otp}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopyOtp(otpResult.otp!)}
                  style={{ touchAction: 'manipulation' }}
                  className={`brutal-btn px-2.5 xs:px-3 py-1 text-[11px] xs:text-xs font-mono-custom font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] ${
                    copiedOtpValue === otpResult.otp
                      ? 'bg-[var(--color-green)] text-white'
                      : 'bg-[var(--color-yellow)] text-black hover:bg-yellow-400'
                  }`}
                >
                  {copiedOtpValue === otpResult.otp ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedOtpValue === otpResult.otp ? 'TERSALIN' : 'SALIN OTP'}</span>
                </button>
              </div>

              {otpResult.allCandidates.length > 1 && (
                <div className="pt-1.5 border-t border-dashed border-amber-400/80 dark:border-amber-600/80 flex flex-wrap items-center gap-1.5">
                  <span className="text-[9px] font-mono-custom font-black text-amber-800 dark:text-amber-300 uppercase mr-0.5">
                    KANDIDAT LAIN:
                  </span>
                  {otpResult.allCandidates.slice(1).map((cand) => {
                    const isCandCopied = copiedOtpValue === cand;
                    return (
                      <button
                        key={cand}
                        type="button"
                        onClick={() => handleCopyOtp(cand)}
                        style={{ touchAction: 'manipulation' }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 border border-[var(--border-color)] text-[10px] font-mono-custom font-black cursor-pointer transition-colors ${
                          isCandCopied
                            ? 'bg-[var(--color-green)] text-white'
                            : 'bg-white dark:bg-zinc-900 text-black dark:text-white hover:bg-[var(--color-yellow)] hover:text-black'
                        }`}
                        title={`Salin kandidat kode ${cand}`}
                      >
                        {isCandCopied ? <Check className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
                        <span>{isCandCopied ? 'TERSALIN' : cand}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Attachments Summary Callout */}
          {message.attachments && message.attachments.length > 0 && (
            <div className="p-2 xs:p-2.5 bg-sky-50 dark:bg-sky-950/30 border-[2px] border-sky-400 dark:border-sky-600 space-y-1.5 shadow-[2px_2px_0px_var(--shadow-color)]">
              <div className="flex items-center gap-1.5 text-[10px] font-mono-custom font-black text-sky-900 dark:text-sky-200 uppercase">
                <Paperclip className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>{message.attachments.length} LAMPIRAN TERDETEKSI</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {message.attachments.map((att, idx) => (
                  <span
                    key={`${att.filename}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-white dark:bg-zinc-900 border border-[var(--border-color)] text-[10px] font-mono-custom font-bold text-[var(--text-main)]"
                  >
                    <span className="truncate max-w-[200px]">{att.filename || 'file'}</span>
                    <span className="text-[9px] text-[var(--text-muted)]">
                      ({formatAttachmentSize(att.size)})
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Magic Link Detector Callout */}
          {linksResult.found && linksResult.primaryLink && (
            <div className="p-2 xs:p-2.5 sm:p-3 bg-[#ecfdf5] dark:bg-emerald-950/50 border-[2px] border-[var(--color-green)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-[2px_2px_0px_var(--shadow-color)] motion-scale-in group">
              <div className="min-w-0 flex items-start gap-2">
                <div className="w-6 h-6 sm:w-7 sm:h-7 bg-[var(--color-green)] text-white border border-[var(--border-color)] flex items-center justify-center flex-shrink-0 shadow-[1px_1px_0px_var(--shadow-color)]">
                  <Sparkles className="w-3.5 h-3.5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[9px] xs:text-[10px] font-mono-custom font-black text-emerald-800 dark:text-emerald-300 uppercase">
                      LINK VERIFIKASI
                    </span>
                    {linksResult.primaryLabel && (
                      <span className="bg-emerald-200 dark:bg-emerald-900/80 text-emerald-900 dark:text-emerald-200 border border-emerald-500 text-[8px] xs:text-[9px] font-mono-custom font-black px-1.5 py-0.2 rounded-none">
                        &quot;{linksResult.primaryLabel}&quot;
                      </span>
                    )}
                    <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                  </div>
                  <p
                    className="font-mono-custom text-[10px] xs:text-[11px] text-zinc-600 dark:text-zinc-300 break-all line-clamp-2 max-w-full cursor-pointer hover:underline select-all"
                    title={linksResult.primaryLink}
                    onClick={() => handleCopyLink(linksResult.primaryLink!)}
                  >
                    {linksResult.primaryLink}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => handleCopyLink(linksResult.primaryLink!)}
                  className="brutal-btn bg-white dark:bg-zinc-800 text-black dark:text-white px-2.5 py-1 text-[11px] font-mono-custom font-bold flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] hover:bg-zinc-100 cursor-pointer"
                  title="Salin URL Verifikasi Lengkap"
                >
                  {copiedLink ? <Check className="w-3 h-3 text-[var(--color-green)]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedLink ? 'TERSALIN' : 'SALIN'}</span>
                </button>

                <a
                  href={linksResult.primaryLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => playSound('click')}
                  className="brutal-btn bg-[var(--color-green)] text-white hover:bg-emerald-600 px-2.5 xs:px-3 py-1 text-[11px] font-mono-custom font-black flex items-center gap-1 shadow-[1.5px_1.5px_0px_var(--shadow-color)] cursor-pointer"
                  title="Buka Link Verifikasi di Tab Baru"
                >
                  <span>BUKA LINK</span>
                  <ArrowUpRight className="w-3 h-3 stroke-[2.5]" />
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Email Body: Sandboxed Iframe or Raw View with iOS Momentum Scrolling */}
      <div className="flex-1 min-h-0 p-2 xs:p-2.5 sm:p-3 overflow-hidden flex flex-col bg-[#f8fafc] dark:bg-zinc-950">
        {viewRaw ? (
          <div className="w-full h-full min-h-0 p-2.5 sm:p-4 bg-zinc-950 text-emerald-400 font-mono text-[11px] sm:text-xs overflow-y-auto overflow-x-auto whitespace-pre-wrap select-text border-[2px] sm:border-[3px] border-[var(--border-color)] shadow-[2.5px_2.5px_0px_var(--shadow-color)] sm:shadow-[4px_4px_0px_var(--shadow-color)] touch-scroll ios-momentum-scroll">
            {message.bodyText || message.bodyHtml || 'Tidak ada konten teks'}
          </div>
        ) : (
          <div className="w-full flex-1 min-h-0 overflow-y-auto overflow-x-hidden touch-scroll ios-momentum-scroll relative bg-white dark:bg-zinc-900 border-[2px] sm:border-[3px] border-[var(--border-color)] shadow-[2.5px_2.5px_0px_var(--shadow-color)] sm:shadow-[4px_4px_0px_var(--shadow-color)]">
            <iframe
              title="Email Content Preview"
              srcDoc={formattedHtml}
              sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"
              className="w-full h-full min-h-[300px] border-0 bg-white"
            />
          </div>
        )}
      </div>
    </div>
  );
}
