"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Scissors,
  CalendarDays,
  LayoutDashboard,
  Clock,
  Bell,
  Volume2,
  VolumeX,
  CheckCheck,
  Radio,
  Sparkles,
  Globe,
  Check,
} from "lucide-react";
import { useLivePing } from "./LivePingProvider";
import { useLanguage } from "./LanguageProvider";
import { LOCALE_OPTIONS } from "@/lib/i18n";
import { formatRelativeTime } from "@/lib/format";

export function Navbar() {
  const pathname = usePathname();
  const { locale, setLocale, t } = useLanguage();
  const {
    connected,
    soundEnabled,
    toggleSound,
    notifications,
    unreadCount,
    markAllRead,
    markRead,
    triggerTestPing,
    requestDesktopNotifications,
    desktopPermission,
  } = useLivePing();

  const [openNotif, setOpenNotif] = useState(false);
  const [openLang, setOpenLang] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const langRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setOpenNotif(false);
      }
      if (langRef.current && !langRef.current.contains(e.target as Node)) {
        setOpenLang(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const navItems = [
    { href: "/", label: t.nav.book, short: t.nav.bookShort, icon: CalendarDays },
    {
      href: "/owner",
      label: t.nav.owner,
      short: t.nav.ownerShort,
      icon: LayoutDashboard,
    },
    {
      href: "/barber",
      label: t.nav.barber,
      short: t.nav.barberShort,
      icon: Clock,
    },
  ];

  const currentLangOption =
    LOCALE_OPTIONS.find((l) => l.code === locale) || LOCALE_OPTIONS[0];

  return (
    <header className="sticky top-0 z-40 bg-[#FDF9F4]/90 backdrop-blur-xl border-b border-[#D8C3B4]/50 shadow-[0_1px_8px_rgba(28,28,25,0.04)]">
      <div className="mx-auto flex h-20 max-w-[1360px] items-center justify-between px-5 lg:px-10 gap-4">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-3 group shrink-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1A1715] text-[#FFDCC2] shadow-sm group-hover:bg-[#894D0D] transition-colors">
            <Scissors className="h-4.5 w-4.5 stroke-[2]" />
          </div>
          <div className="leading-tight">
            <span className="font-serif text-xl font-semibold tracking-tight text-[#1C1C19] uppercase block leading-none">
              CROWN &amp; BLADE
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#894D0D] mt-1">
              {t.brandSubtitle}
            </span>
          </div>
        </Link>

        {/* Role Navigation (Stitch Travertine Pill Tray) */}
        <nav className="hidden md:flex items-center gap-1 rounded-xl bg-[#F1EDE8] p-1 border border-[#D8C3B4]/50">
          {navItems.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-[0.06em] transition-all ${
                  active
                    ? "bg-[#894D0D] text-white shadow-[0_4px_16px_-4px_rgba(137,77,13,0.35)]"
                    : "text-[#524439] hover:text-[#1C1C19] hover:bg-[#EBE8E3]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls: Live Status, Language Switcher, Sound, Ping Center */}
        <div className="flex items-center gap-2">
          <div
            className="hidden sm:flex items-center gap-1.5 rounded-full bg-[#EBE8E3] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em]"
            title={t.nav.liveTooltip}
          >
            <span className="relative flex h-2 w-2">
              {connected && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#A76526] opacity-75" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  connected ? "bg-[#894D0D]" : "bg-amber-500 animate-pulse"
                }`}
              />
            </span>
            <span className="text-[#894D0D]">
              {connected ? t.nav.live : t.nav.sync}
            </span>
          </div>

          {/* Language Switcher Icon */}
          <div className="relative" ref={langRef}>
            <button
              onClick={() => {
                setOpenLang((o) => !o);
                setOpenNotif(false);
              }}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-[#F1EDE8] hover:bg-[#EBE8E3] border border-[#D8C3B4]/60 px-2.5 text-xs font-mono font-semibold text-[#1C1C19] transition-colors"
              title={t.nav.language}
              aria-label={t.nav.language}
            >
              <Globe className="h-4 w-4 text-[#894D0D]" />
              <span>{currentLangOption.short}</span>
            </button>

            {openLang && (
              <div className="absolute right-0 mt-2 w-44 rounded-xl border border-[#D8C3B4] bg-[#FFFFFF] p-1.5 shadow-[0_24px_60px_-16px_rgba(26,23,21,0.18)]">
                <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#857467]">
                  {t.nav.language}
                </div>
                {LOCALE_OPTIONS.map((opt) => {
                  const active = opt.code === locale;
                  return (
                    <button
                      key={opt.code}
                      onClick={() => {
                        setLocale(opt.code);
                        setOpenLang(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                        active
                          ? "bg-[#FFDCC2]/50 text-[#6D3A00] font-semibold"
                          : "text-[#524439] hover:bg-[#F7F3EE] hover:text-[#1C1C19]"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="font-mono text-[10px] rounded bg-[#F1EDE8] border border-[#D8C3B4]/60 px-1.5 py-0.5 text-[#894D0D]">
                          {opt.short}
                        </span>
                        <span>{opt.nativeLabel}</span>
                      </span>
                      {active && <Check className="h-3.5 w-3.5 text-[#894D0D]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            onClick={toggleSound}
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
              soundEnabled
                ? "border-[#D8C3B4]/60 bg-[#F1EDE8] text-[#894D0D] hover:bg-[#EBE8E3]"
                : "border-[#D8C3B4]/40 bg-[#F1EDE8] text-[#857467]"
            }`}
            title={soundEnabled ? t.nav.soundOn : t.nav.soundOff}
            aria-label={soundEnabled ? t.nav.soundOn : t.nav.soundOff}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </button>

          {/* Notification Center */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => {
                setOpenNotif((o) => !o);
                setOpenLang(false);
              }}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#D8C3B4]/60 bg-[#F1EDE8] text-[#1C1C19] hover:bg-[#EBE8E3] transition-colors"
              aria-label={t.nav.pingsTitle}
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#894D0D] px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            {openNotif && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-[#D8C3B4] bg-[#FFFFFF] shadow-[0_24px_60px_-16px_rgba(26,23,21,0.20)] overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#EBE8E3] bg-[#FAF7F2] px-4 py-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#1C1C19] flex items-center gap-1.5">
                      <Radio className="h-3.5 w-3.5 text-[#894D0D]" />
                      {t.nav.pingsTitle}
                    </h3>
                    <p className="text-[11px] text-[#857467]">
                      {t.nav.pingsSubtitle}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={triggerTestPing}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#894D0D]/30 bg-[#FFDCC2]/40 px-2.5 py-1 text-[11px] font-semibold text-[#894D0D] hover:bg-[#FFDCC2]/70 transition-colors"
                    >
                      <Sparkles className="h-3 w-3" />
                      {t.nav.testPing}
                    </button>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllRead}
                        className="rounded-lg p-1.5 text-[#524439] hover:bg-[#EBE8E3]"
                        title={t.nav.markAllRead}
                      >
                        <CheckCheck className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {desktopPermission === "default" && (
                  <div className="flex items-center justify-between gap-2 bg-[#FFDCC2]/35 border-b border-[#D8C3B4]/60 px-4 py-2">
                    <span className="text-[11px] text-[#6D3A00] font-medium">
                      {t.nav.enableDesktop}
                    </span>
                    <button
                      onClick={requestDesktopNotifications}
                      className="rounded-md bg-[#1A1715] px-2.5 py-0.5 text-[11px] font-semibold text-[#F4F0EB] hover:bg-[#894D0D]"
                    >
                      {t.nav.allow}
                    </button>
                  </div>
                )}

                <div className="max-h-80 overflow-y-auto divide-y divide-[#F1EDE8]">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-[#857467]">
                      {t.nav.noPings}
                    </div>
                  ) : (
                    notifications.slice(0, 15).map((n) => (
                      <div
                        key={n.id}
                        onClick={() => n.is_read === 0 && markRead(n.id)}
                        className={`px-4 py-3 transition-colors cursor-pointer ${
                          n.is_read === 0
                            ? "bg-[#FAF7F2] hover:bg-[#F1EDE8]"
                            : "hover:bg-[#FAF7F2]/60"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-[#1C1C19] flex items-center gap-1.5">
                            {n.is_read === 0 && (
                              <span className="h-1.5 w-1.5 rounded-full bg-[#894D0D] shrink-0" />
                            )}
                            {n.title}
                          </p>
                          <span className="text-[10px] font-mono text-[#857467] shrink-0">
                            {formatRelativeTime(n.created_at, locale)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#524439] leading-relaxed">
                          {n.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Nav Bar */}
      <div className="flex md:hidden items-center justify-around border-t border-[#EBE8E3] bg-[#FAF7F2] px-2 py-1.5">
        {navItems.map(({ href, short, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                active ? "bg-[#894D0D] text-white" : "text-[#524439]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {short}
            </Link>
          );
        })}
      </div>
    </header>
  );
}
