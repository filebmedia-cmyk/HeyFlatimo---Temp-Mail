'use client';

import React from 'react';
import { X, Sun, Moon, Bell, BellOff, Crown, Sliders } from 'lucide-react';
import { playSound } from '@/lib/sound';

interface QuickSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  isSoundEnabled: boolean;
  onToggleSound: () => void;
  adminCharactersEnabled: boolean;
  hideCharactersLocally: boolean;
  onToggleLocalCharacters: () => void;
}

export default function QuickSettingsModal({
  isOpen,
  onClose,
  isDark,
  onToggleTheme,
  isSoundEnabled,
  onToggleSound,
  adminCharactersEnabled,
  hideCharactersLocally,
  onToggleLocalCharacters,
}: QuickSettingsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="brutal-card bg-[var(--card-bg)] max-w-md w-full p-4 xs:p-5 sm:p-6 border-[3px] border-[var(--border-color)] shadow-[6px_6px_0px_var(--shadow-color)] space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b-2 border-dashed border-[var(--border-color)]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-[var(--color-yellow)] text-black border-2 border-[var(--border-color)] flex items-center justify-center shadow-[2px_2px_0px_var(--shadow-color)]">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-heading font-black text-sm sm:text-base uppercase text-[var(--text-main)]">
                PENGATURAN CEPAT
              </h3>
              <p className="text-[10px] font-mono-custom text-[var(--text-muted)]">
                Preferensi tampilan di perangkat Anda
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playSound('click');
              onClose();
            }}
            className="brutal-btn w-7 h-7 bg-[var(--color-red)] text-white hover:bg-red-600 border-2 border-[var(--border-color)] flex items-center justify-center p-0 shadow-[2px_2px_0px_var(--shadow-color)]"
            title="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Options */}
        <div className="space-y-2.5">
          {/* Theme */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full p-3 bg-[#f8fbff] dark:bg-zinc-900 border-2 border-[var(--border-color)] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-sky-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 bg-[var(--color-yellow)] text-black border-2 border-[var(--border-color)] flex items-center justify-center flex-shrink-0">
                {isDark ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                  Tema Tampilan
                </div>
                <div className="text-[10px] font-mono-custom text-[var(--text-muted)]">
                  {isDark ? 'Mode Gelap (Dark)' : 'Mode Terang (Light)'}
                </div>
              </div>
            </div>
            <span className="px-2 py-0.5 text-[10px] font-mono-custom font-black bg-[var(--color-blue)] text-white border border-[var(--border-color)] uppercase flex-shrink-0">
              {isDark ? 'DARK' : 'LIGHT'}
            </span>
          </button>

          {/* Sound */}
          <button
            type="button"
            onClick={onToggleSound}
            className="w-full p-3 bg-[#f8fbff] dark:bg-zinc-900 border-2 border-[var(--border-color)] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-purple-50 dark:hover:bg-zinc-800 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 border-2 border-[var(--border-color)] flex items-center justify-center flex-shrink-0 ${
                  isSoundEnabled
                    ? 'bg-[var(--color-purple)] text-white'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {isSoundEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                  Suara Notifikasi
                </div>
                <div className="text-[10px] font-mono-custom text-[var(--text-muted)]">
                  {isSoundEnabled ? 'Aktif saat pesan masuk & klik' : 'Senyap / Mute'}
                </div>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 text-[10px] font-mono-custom font-black border border-[var(--border-color)] uppercase flex-shrink-0 ${
                isSoundEnabled
                  ? 'bg-[var(--color-green)] text-white'
                  : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              {isSoundEnabled ? 'ON' : 'MUTE'}
            </span>
          </button>

          {/* Local Character Display Override */}
          <button
            type="button"
            disabled={!adminCharactersEnabled}
            onClick={() => {
              playSound('click');
              onToggleLocalCharacters();
            }}
            className={`w-full p-3 bg-[#f8fbff] dark:bg-zinc-900 border-2 border-[var(--border-color)] flex items-center justify-between gap-3 text-left transition-colors ${
              adminCharactersEnabled
                ? 'cursor-pointer hover:bg-pink-50 dark:hover:bg-zinc-800'
                : 'opacity-60 cursor-not-allowed'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 border-2 border-[var(--border-color)] flex items-center justify-center flex-shrink-0 ${
                  adminCharactersEnabled && !hideCharactersLocally
                    ? 'bg-pink-500 text-white'
                    : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <Crown className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-mono-custom font-black uppercase text-[var(--text-main)]">
                  Karakter &amp; Arena Web
                </div>
                <div className="text-[10px] font-mono-custom text-[var(--text-muted)]">
                  {!adminCharactersEnabled
                    ? 'Dinonaktifkan secara global oleh Admin'
                    : hideCharactersLocally
                    ? 'Disembunyikan di perangkat ini'
                    : 'Tampil (klik untuk sembunyikan lokal)'}
                </div>
              </div>
            </div>
            <span
              className={`px-2 py-0.5 text-[10px] font-mono-custom font-black border border-[var(--border-color)] uppercase flex-shrink-0 ${
                adminCharactersEnabled && !hideCharactersLocally
                  ? 'bg-[var(--color-green)] text-white'
                  : 'bg-[var(--color-red)] text-white'
              }`}
            >
              {adminCharactersEnabled && !hideCharactersLocally ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            playSound('click');
            onClose();
          }}
          className="brutal-btn w-full py-2.5 bg-[var(--color-blue)] text-white hover:bg-sky-600 text-xs font-black uppercase shadow-[2.5px_2.5px_0px_var(--shadow-color)]"
        >
          SELESAI
        </button>
      </div>
    </div>
  );
}
