'use client';

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  RefreshCw,
  Inbox,
  Mail,
  Trash2,
  Clock,
  Sparkles,
  ShieldCheck,
  Bell,
  BellOff,
  Sun,
  Moon,
  Search,
  X,
  CheckCircle,
} from 'lucide-react';
import MessageReader, { EmailMessage } from './MessageReader';
import SenderAvatar from './SenderAvatar';
import { formatDateWIB, formatTimeAgo } from '@/lib/formatters';

interface SplitInboxProps {
  currentEmail: string;
  messages: EmailMessage[];
  selectedMessage: EmailMessage | null;
  onSelectMessage: (msg: EmailMessage) => void;
  onBackToHome: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onDeleteMessage: (id: string) => void;
  onClearAll: () => void;
  onMarkAllRead?: () => void;
  unreadCount?: number;
  onCopyText: (text: string) => void;
  onCopySuccess?: (msg: string) => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
  isSoundEnabled?: boolean;
  onToggleSound?: () => void;
}

export default function SplitInbox({
  currentEmail,
  messages,
  selectedMessage,
  onSelectMessage,
  onBackToHome,
  onRefresh,
  isRefreshing,
  onDeleteMessage,
  onClearAll,
  onMarkAllRead,
  unreadCount = 0,
  onCopyText,
  onCopySuccess,
  isDark,
  onToggleTheme,
  isSoundEnabled = true,
  onToggleSound,
}: SplitInboxProps) {
  const [mobileShowReader, setMobileShowReader] = useState<boolean>(Boolean(selectedMessage));
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredMessages = messages.filter((msg) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (msg.sender && msg.sender.toLowerCase().includes(q)) ||
      (msg.senderName && msg.senderName.toLowerCase().includes(q)) ||
      (msg.senderAddress && msg.senderAddress.toLowerCase().includes(q)) ||
      (msg.subject && msg.subject.toLowerCase().includes(q)) ||
      (msg.bodyText && msg.bodyText.toLowerCase().includes(q))
    );
  });

  // Auto-switch to reader on mobile when a message is selected
  useEffect(() => {
    if (selectedMessage) {
      setMobileShowReader(true);
    }
  }, [selectedMessage]);

  const handleMessageClick = (msg: EmailMessage) => {
    onSelectMessage(msg);
    setMobileShowReader(true);
  };

  const handleMobileBack = () => {
    setMobileShowReader(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[var(--bg-color)] flex flex-col h-full h-[100dvh] min-h-[100dvh] overflow-hidden safe-top safe-bottom">
      {/* Top Navbar Header (Visible on Desktop, or on Mobile only when viewing Message List) */}
      <header
        className={`border-b-[2.5px] sm:border-b-[3.5px] border-[var(--border-color)] bg-[var(--card-bg)] justify-between items-center px-2 xs:px-3 sm:px-6 py-1.5 xs:py-2 sm:py-2.5 flex-shrink-0 shadow-[0px_2px_0px_var(--shadow-color)] sm:shadow-[0px_3px_0px_var(--shadow-color)] z-20 w-full max-w-full overflow-hidden ${
          mobileShowReader ? 'hidden md:flex' : 'flex'
        }`}
      >
        <button
          type="button"
          onClick={onBackToHome}
          className="brutal-btn bg-[var(--color-yellow)] text-black hover:bg-yellow-400 px-2 xs:px-3 sm:px-4 py-1.5 sm:py-2 text-[10px] xs:text-[11px] sm:text-xs flex items-center gap-1 sm:gap-1.5 group shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0 whitespace-nowrap"
          title="Kembali ke tampilan Beranda"
        >
          <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:-translate-x-0.5 transition-transform flex-shrink-0" />
          <span className="hidden xs:inline">BERANDA</span>
          <span className="xs:hidden">HOME</span>
        </button>

        {/* Current Email Badge with Animated Beacon */}
        <div className="flex flex-col items-center mx-1 xs:mx-2 overflow-hidden min-w-0 flex-1 sm:flex-initial sm:max-w-md select-none">
          <span className="font-heading font-black text-xs xs:text-sm sm:text-base truncate w-full text-center text-[var(--color-blue)] uppercase">
            {currentEmail}
          </span>
          <div className="flex items-center gap-1.5 text-[8px] xs:text-[9px] font-mono-custom bg-[#ecfdf5] dark:bg-emerald-950 text-[#065f46] dark:text-[#6ee7b7] px-2 py-0.2 mt-0.5 border border-[var(--border-color)] font-black truncate max-w-full motion-live-badge">
            <span className="relative flex items-center justify-center w-2 h-2 flex-shrink-0">
              <span className="motion-radar-ring" />
              <span className="relative w-1.5 h-1.5 rounded-full bg-[var(--color-green)]" />
            </span>
            <span className="truncate">INBOX READY &bull; {messages.length} PESAN</span>
          </div>
        </div>

        {/* Refresh, Theme, Sound & Clear Controls */}
        <div className="flex items-center gap-1 xs:gap-1.5 sm:gap-2 flex-shrink-0">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              className="brutal-btn bg-[var(--color-yellow)] dark:bg-zinc-800 text-black dark:text-[var(--color-yellow)] w-7 h-7 xs:w-8 xs:h-8 sm:w-9 sm:h-9 p-0 flex items-center justify-center shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0"
              title="Ganti Tema Gelap / Terang"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>
          )}

          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              className={`brutal-btn w-7 h-7 xs:w-8 xs:h-8 sm:w-9 sm:h-9 p-0 flex items-center justify-center shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0 ${
                isSoundEnabled
                  ? 'bg-[var(--color-purple)] text-white hover:bg-purple-700'
                  : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
              }`}
              title={isSoundEnabled ? 'Suara Aktif (Klik untuk Mute)' : 'Suara Mute'}
            >
              {isSoundEnabled ? <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <BellOff className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>
          )}

          {messages.length > 0 && unreadCount > 0 && onMarkAllRead && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="brutal-btn bg-[var(--color-green)] text-white hover:bg-emerald-600 px-2 xs:px-2.5 py-1.5 text-xs hidden sm:flex items-center gap-1 shadow-[2px_2px_0px_var(--shadow-color)]"
              title="Tandai Semua Pesan Sudah Dibaca"
            >
              <CheckCircle className="w-3 h-3 xs:w-3.5 xs:h-3.5" />
              <span className="text-[10px] font-bold font-mono-custom">DIBACA SEMUA</span>
            </button>
          )}

          {messages.length > 0 && (
            <button
              onClick={onClearAll}
              className="brutal-btn bg-[var(--color-red)] text-white hover:bg-red-600 px-2 xs:px-2.5 py-1.5 text-xs hidden sm:flex items-center gap-1 group shadow-[2px_2px_0px_var(--shadow-color)]"
              title="Bersihkan Semua Pesan"
            >
              <Trash2 className="w-3 h-3 xs:w-3.5 xs:h-3.5 group-hover:rotate-12 transition-transform" />
              <span className="text-[10px] font-bold font-mono-custom">BERSIHKAN</span>
            </button>
          )}

          {/* Refresh button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="brutal-btn bg-[var(--color-green)] text-white hover:bg-emerald-600 w-7 h-7 xs:w-8 xs:h-8 sm:w-9 sm:h-9 p-0 flex items-center justify-center group shadow-[2px_2px_0px_var(--shadow-color)] flex-shrink-0"
            title="Refresh Inbox"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-300 ${
                isRefreshing ? 'animate-spin-fast' : 'group-hover:rotate-180'
              }`}
            />
          </button>
        </div>
      </header>

      {/* Main Split Body */}
      <div className="flex flex-1 min-h-0 overflow-hidden relative">
        {/* Left Sidebar: Message List */}
        <div
          className={`w-full md:w-5/12 lg:w-4/12 xl:w-[32%] border-r-0 md:border-r-[3px] lg:border-r-[3.5px] border-[var(--border-color)] bg-[#f8fafc] dark:bg-zinc-900 flex flex-col overflow-y-auto touch-scroll ios-momentum-scroll ${
            mobileShowReader ? 'hidden md:flex' : 'flex'
          }`}
        >
          {messages.length > 0 && (
            <div className="sticky top-0 z-10 p-2 bg-[#f0f9ff] dark:bg-zinc-950 border-b-[2px] border-[var(--border-color)] flex items-center gap-1.5">
              <div className="relative flex-1 flex items-center">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari pengirim / subjek / OTP..."
                  className="brutal-input w-full pl-7 pr-7 py-1 text-[11px] font-mono-custom font-bold bg-white dark:bg-zinc-900"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                    title="Hapus pencarian"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {unreadCount > 0 && onMarkAllRead && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="sm:hidden brutal-btn bg-[var(--color-green)] text-white px-2 py-1 text-[10px] font-black flex items-center gap-1 flex-shrink-0"
                  title="Tandai dibaca semua"
                >
                  <CheckCircle className="w-3 h-3" />
                  <span>DIBACA</span>
                </button>
              )}
            </div>
          )}

          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 sm:p-8 text-center opacity-75 my-auto select-none">
              <div className="relative mb-4 flex items-center justify-center">
                <div className="absolute w-16 sm:w-20 h-24 sm:h-28 rounded-full border-2 border-amber-300/50 dark:border-amber-700/40 pointer-events-none -translate-x-2 -translate-y-1.5" />
                <div className="absolute w-16 sm:w-20 h-24 sm:h-28 rounded-full border-2 border-amber-300/50 dark:border-amber-700/40 pointer-events-none translate-x-2 translate-y-1.5" />
                <div className="w-12 h-12 sm:w-14 sm:h-14 bg-[var(--color-yellow)] border-[2.5px] sm:border-[3px] border-[var(--border-color)] flex items-center justify-center shadow-[3px_3px_0px_var(--shadow-color)] relative z-10">
                  <Inbox className="w-6 h-6 sm:w-7 sm:h-7 text-black" />
                </div>
              </div>
              <p className="font-heading font-black text-sm uppercase mb-1 text-[var(--text-main)]">
                Inbox Masih Kosong
              </p>
              <p className="font-mono-custom text-[11px] text-[var(--text-muted)] max-w-[220px]">
                Belum ada email masuk. Kirim email atau minta kode verifikasi ke alamat ini.
              </p>
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 text-center my-auto space-y-2">
              <p className="font-heading font-black text-xs uppercase text-[var(--text-main)]">
                Tidak Ada Pesan Cocok
              </p>
              <p className="font-mono-custom text-[11px] text-[var(--text-muted)]">
                Kata kunci &ldquo;{searchQuery}&rdquo; tidak ditemukan.
              </p>
            </div>
          ) : (
            <div className="divide-y-[2px] sm:divide-y-[2.5px] divide-[var(--border-color)]">
              {filteredMessages.map((msg) => {
                const isSelected = selectedMessage?.id === msg.id;

                return (
                  <div
                    key={msg.id}
                    onClick={() => handleMessageClick(msg)}
                    className={`motion-message-item p-3 xs:p-3.5 sm:p-4 cursor-pointer transition-all group select-none active:scale-[0.99] ${
                      isSelected
                        ? 'bg-[var(--color-blue)] text-white border-l-[6px] sm:border-l-[8px] border-l-[var(--color-yellow)]'
                        : 'bg-white dark:bg-zinc-900 hover:bg-[#f1f5f9] dark:hover:bg-zinc-800 text-[var(--text-main)]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <SenderAvatar
                        sender={msg.sender}
                        senderAddress={msg.senderAddress}
                        senderName={msg.senderName}
                        subject={msg.subject}
                        size="sm"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start mb-1 gap-2">
                          <span
                            className={`font-black font-mono-custom text-xs truncate ${
                              isSelected
                                ? 'text-[var(--color-yellow)]'
                                : 'text-[var(--color-blue)]'
                            }`}
                          >
                            {msg.sender}
                          </span>
                          <span
                            className={`text-[9px] font-mono-custom font-black px-1.5 py-0.2 border border-[var(--border-color)] flex-shrink-0 ${
                              isSelected
                                ? 'bg-[var(--color-yellow)] text-black'
                                : 'bg-[#f1f5f9] dark:bg-zinc-800 text-[var(--text-muted)]'
                            }`}
                          >
                            {formatTimeAgo(msg.createdAt)}
                          </span>
                        </div>

                        <div
                          className={`font-heading font-black text-xs sm:text-sm truncate uppercase ${
                            isSelected ? 'text-white' : 'text-[var(--text-main)]'
                          }`}
                        >
                          {msg.subject || '(Tanpa Subjek)'}
                        </div>

                        <div className="flex items-center justify-between mt-1.5 pt-1 border-t border-dashed border-current/20 text-[9px] font-mono-custom">
                          <span className="opacity-90 truncate font-bold">
                            {formatDateWIB(msg.createdAt)}
                          </span>
                          {!msg.isRead && !isSelected && (
                            <span className="bg-[var(--color-yellow)] text-black px-1.5 py-0.2 border border-[var(--border-color)] font-black uppercase">
                              NEW
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Reader Panel */}
        <div
          className={`flex-1 min-h-0 flex flex-col bg-[var(--bg-color)] overflow-hidden ${
            mobileShowReader ? 'flex' : 'hidden md:flex'
          }`}
        >
          <MessageReader
            message={selectedMessage}
            onBack={handleMobileBack}
            onDelete={(id) => {
              onDeleteMessage(id);
              if (selectedMessage?.id === id) {
                setMobileShowReader(false);
              }
            }}
            onCopyText={onCopyText}
            onCopySuccess={onCopySuccess}
          />
        </div>
      </div>
    </div>
  );
}
