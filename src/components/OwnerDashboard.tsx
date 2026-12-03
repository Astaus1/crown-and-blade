"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BellRing,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Wallet,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  TrendingUp,
  UserPlus,
  Users,
  X,
  XCircle,
  Armchair,
  Scissors,
} from "lucide-react";
import type { Barber, Reservation, ReservationStatus } from "@/lib/types";
import {
  formatPrice,
  formatReadableDate,
  formatTime12h,
  getTodayStr,
  STATUS_META,
} from "@/lib/format";
import { useLivePing } from "./LivePingProvider";
import { useLanguage } from "./LanguageProvider";

interface AnalyticsData {
  today: string;
  todayStats: {
    total: number;
    pending: number;
    active: number;
    completed: number;
    expected_revenue_cents: number;
  };
  allStats: {
    total_bookings: number;
    total_revenue_cents: number;
    unique_customers: number;
  };
  statusBreakdown: Array<{
    status: ReservationStatus;
    count: number;
    revenue_cents: number;
  }>;
  barberPerformance: Array<{
    id: string;
    name: string;
    initials: string;
    avatar_color: string;
    rating: number;
    total_bookings: number;
    today_bookings: number;
    revenue_cents: number;
  }>;
}

const TL_PRESETS = [300, 400, 500, 650, 750];

export function OwnerDashboard() {
  const { lastEventAt, triggerTestPing } = useLivePing();
  const { locale, t } = useLanguage();

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const [dateFilter, setDateFilter] = useState<string>("");
  const [barberFilter, setBarberFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceDraftTl, setPriceDraftTl] = useState<string>("");
  const [savingPriceId, setSavingPriceId] = useState<string | null>(null);

  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [showBarberModal, setShowBarberModal] = useState(false);

  const [wiName, setWiName] = useState("");
  const [wiPhone, setWiPhone] = useState("");
  const [wiBarberId, setWiBarberId] = useState("");
  const [wiPriceTl, setWiPriceTl] = useState("");
  const [wiDate, setWiDate] = useState(getTodayStr(0));
  const [wiTime, setWiTime] = useState("14:00");
  const [wiNotes, setWiNotes] = useState("");
  const [wiSubmitting, setWiSubmitting] = useState(false);

  const [newBarberName, setNewBarberName] = useState("");
  const [newBarberTitle, setNewBarberTitle] = useState("Usta Berber");
  const [newBarberSpecialty, setNewBarberSpecialty] =
    useState("Skin Fade & Sakal");
  const [newBarberColor, setNewBarberColor] = useState("#894D0D");
  const [addingBarber, setAddingBarber] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (dateFilter) qs.set("date", dateFilter);
      if (barberFilter !== "all") qs.set("barberId", barberFilter);
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (searchQuery.trim()) qs.set("search", searchQuery.trim());

      const [resResp, brbResp, anaResp] = await Promise.all([
        fetch(`/api/reservations?${qs.toString()}`, { cache: "no-store" }),
        fetch("/api/barbers", { cache: "no-store" }),
        fetch("/api/analytics", { cache: "no-store" }),
      ]);

      const [resData, brbData, anaData] = await Promise.all([
        resResp.json(),
        brbResp.json(),
        anaResp.json(),
      ]);

      setReservations(resData.reservations || []);
      const loadedBarbers: Barber[] = brbData.barbers || [];
      setBarbers(loadedBarbers);
      setAnalytics(anaData);
      setWiBarberId((prev) => prev || loadedBarbers[0]?.id || "");
    } finally {
      setLoading(false);
    }
  }, [dateFilter, barberFilter, statusFilter, searchQuery]);

  useEffect(() => {
    loadData();
  }, [loadData, lastEventAt]);

  const updateStatus = async (id: string, status: ReservationStatus) => {
    await fetch(`/api/reservations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    loadData();
  };

  const openPriceEditor = (r: Reservation) => {
    setEditingPriceId(r.id);
    setPriceDraftTl(
      r.price_cents > 0 ? String(Math.round(r.price_cents / 100)) : ""
    );
  };

  const savePrice = async (id: string, overrideTl?: number) => {
    const tlNum = overrideTl !== undefined ? overrideTl : Number(priceDraftTl);
    if (!Number.isFinite(tlNum) || tlNum < 0) return;
    setSavingPriceId(id);
    try {
      await fetch(`/api/reservations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ price_cents: Math.round(tlNum * 100) }),
      });
      setEditingPriceId(null);
      await loadData();
    } finally {
      setSavingPriceId(null);
    }
  };

  const handleCreateWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wiName.trim() || !wiPhone.trim() || !wiBarberId) return;
    setWiSubmitting(true);
    try {
      const parsedPrice = wiPriceTl.trim()
        ? Math.round(Number(wiPriceTl) * 100)
        : 0;
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barber_id: wiBarberId,
          customer_name: wiName,
          customer_phone: wiPhone,
          date: wiDate,
          start_time: wiTime,
          notes: wiNotes,
          price_cents:
            Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : 0,
          source: "walk_in",
        }),
      });
      if (res.ok) {
        setShowWalkInModal(false);
        setWiName("");
        setWiPhone("");
        setWiPriceTl("");
        setWiNotes("");
        loadData();
      }
    } finally {
      setWiSubmitting(false);
    }
  };

  const handleAddBarber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBarberName.trim()) return;
    setAddingBarber(true);
    try {
      const res = await fetch("/api/barbers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newBarberName,
          title: newBarberTitle,
          specialty: newBarberSpecialty,
          avatar_color: newBarberColor,
        }),
      });
      if (res.ok) {
        setShowBarberModal(false);
        setNewBarberName("");
        loadData();
      }
    } finally {
      setAddingBarber(false);
    }
  };

  const today = getTodayStr(0);
  const tomorrow = getTodayStr(1);

  const maxBarberRev = Math.max(
    1,
    ...(analytics?.barberPerformance.map((b) => b.revenue_cents) || [1])
  );

  return (
    <div className="mx-auto max-w-[1360px] px-5 lg:px-10 py-10 pb-20">
      {/* Stitch Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 mb-9">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em]">
            <span className="text-[#894D0D]">{t.owner.eyebrow}</span>
            <span className="text-[#857467]">•</span>
            <span className="text-[#524439]">NİŞANTAŞI ATELIER</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1C1C19]">
            {t.owner.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={triggerTestPing}
            className="inline-flex items-center gap-2 rounded-xl border border-[#1A1715]/20 bg-[#F7F3EE] hover:border-[#894D0D] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-[#1C1C19] transition-all"
          >
            <BellRing className="h-3.5 w-3.5 text-[#894D0D]" />
            {t.owner.testPing}
          </button>
          <button
            onClick={() => setShowBarberModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#1A1715]/20 bg-[#F7F3EE] hover:border-[#894D0D] px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-[#1C1C19] transition-all"
          >
            <UserPlus className="h-3.5 w-3.5 text-[#894D0D]" />
            {t.owner.addBarber}
          </button>
          <button
            onClick={() => setShowWalkInModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#894D0D] hover:bg-[#A76526] px-4 py-2.5 text-xs font-bold uppercase tracking-[0.06em] text-white shadow-[0_4px_16px_-4px_rgba(137,77,13,0.4)] transition-all"
          >
            <Plus className="h-4 w-4" />
            {t.owner.walkIn}
          </button>
        </div>
      </div>

      {/* 4 Stitch Travertine KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-9">
        <div className="rounded-2xl bg-[#F7F3EE] border border-[#1A1715]/[0.06] p-5 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#524439]">
              {t.owner.kpiToday}
            </span>
            <span className="w-8 h-8 rounded-lg bg-[#EBE8E3] flex items-center justify-center text-[#894D0D]">
              <CalendarDays className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p className="font-serif text-3xl font-semibold text-[#1C1C19]">
              {analytics?.todayStats.total ?? 0}
            </p>
            <p className="mt-1 text-xs text-[#524439]">
              {t.owner.kpiConfirmedDone
                .replace("{active}", String(analytics?.todayStats.active ?? 0))
                .replace("{done}", String(analytics?.todayStats.completed ?? 0))}
            </p>
          </div>
        </div>

        <button
          onClick={() =>
            setStatusFilter((prev) => (prev === "pending" ? "all" : "pending"))
          }
          className={`text-left rounded-2xl p-5 shadow-xs transition-all flex flex-col justify-between gap-3 border ${
            (analytics?.todayStats.pending ?? 0) > 0
              ? "border-amber-500/40 bg-amber-50/70 hover:border-amber-600"
              : "border-[#1A1715]/[0.06] bg-[#F7F3EE]"
          }`}
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-amber-900">
              {t.owner.kpiPending}
            </span>
            <span className="w-8 h-8 rounded-lg bg-amber-500/15 flex items-center justify-center text-amber-700">
              <Sparkles className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p className="font-serif text-3xl font-semibold text-[#1C1C19]">
              {analytics?.todayStats.pending ?? 0}
            </p>
            <p className="mt-1 text-xs text-amber-800/80">
              {t.owner.kpiPendingHint}
            </p>
          </div>
        </button>

        <div className="rounded-2xl bg-[#F7F3EE] border border-[#1A1715]/[0.06] p-5 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#524439]">
              {t.owner.kpiRevenue}
            </span>
            <span className="w-8 h-8 rounded-lg bg-[#EBE8E3] flex items-center justify-center text-[#894D0D]">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p className="font-serif text-3xl font-semibold text-[#1C1C19]">
              {formatPrice(analytics?.todayStats.expected_revenue_cents ?? 0)}
            </p>
            <p className="mt-1 text-xs text-[#524439]">
              {t.owner.kpiAllTime}{" "}
              <span className="font-mono font-semibold text-[#894D0D]">
                {formatPrice(analytics?.allStats.total_revenue_cents ?? 0)}
              </span>
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F7F3EE] border border-[#1A1715]/[0.06] p-5 shadow-xs flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#524439]">
              {t.owner.kpiClients}
            </span>
            <span className="w-8 h-8 rounded-lg bg-[#EBE8E3] flex items-center justify-center text-[#894D0D]">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <div>
            <p className="font-serif text-3xl font-semibold text-[#1C1C19]">
              {analytics?.allStats.unique_customers ?? 0}
            </p>
            <p className="mt-1 text-xs text-[#524439]">
              {t.owner.kpiActiveBarbers.replace("{n}", String(barbers.length))}
            </p>
          </div>
        </div>
      </div>

      {/* Main 2-Column Stitch Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left 8 Cols: Controls + Appointment Cards */}
        <div className="lg:col-span-8 space-y-4">
          {/* Stitch Controls Toolbar */}
          <div className="rounded-2xl bg-[#F7F3EE] border border-[#1A1715]/[0.06] p-4 space-y-3 shadow-xs">
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#857467]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.owner.searchPlaceholder}
                  className="w-full rounded-lg bg-[#FFFFFF] border border-[#D8C3B4]/60 pl-9 pr-3 py-2 text-xs text-[#1C1C19] placeholder:text-[#857467] focus:border-[#894D0D] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
                {(
                  [
                    { key: "all", label: t.owner.allStatuses },
                    { key: "pending", label: t.status.pending },
                    { key: "confirmed", label: t.status.confirmed },
                    { key: "in_chair", label: t.status.in_chair },
                    { key: "completed", label: t.status.completed },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    onClick={() => setStatusFilter(item.key)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      statusFilter === item.key
                        ? "bg-[#894D0D] text-white"
                        : "bg-[#F1EDE8] text-[#524439] hover:bg-[#EBE8E3]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Barber & Date Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#E6E2DD]">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#857467] mr-1">
                  {t.booking.barber}:
                </span>
                <button
                  onClick={() => setBarberFilter("all")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                    barberFilter === "all"
                      ? "bg-[#FFDCC2]/70 text-[#894D0D] font-bold"
                      : "bg-[#F1EDE8] text-[#524439] hover:text-[#1C1C19]"
                  }`}
                >
                  {t.owner.allBarbers}
                </button>
                {barbers.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setBarberFilter(b.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                      barberFilter === b.id
                        ? "bg-[#FFDCC2]/70 text-[#894D0D] font-bold"
                        : "bg-[#F1EDE8] text-[#524439] hover:text-[#1C1C19]"
                    }`}
                  >
                    {b.name}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {[
                  { label: t.owner.allDates, value: "" },
                  { label: t.time.today, value: today },
                  { label: t.time.tomorrow, value: tomorrow },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    onClick={() => setDateFilter(opt.value)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      dateFilter === opt.value
                        ? "bg-[#1A1715] text-[#F4F0EB]"
                        : "bg-[#FFFFFF] text-[#524439] border border-[#D8C3B4]/50 hover:border-[#894D0D]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Appointment Cards */}
          <div className="space-y-3">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-28 rounded-2xl bg-[#F7F3EE] animate-pulse"
                  />
                ))}
              </div>
            ) : reservations.length === 0 ? (
              <div className="rounded-2xl border border-[#D8C3B4]/60 bg-[#F7F3EE] p-10 text-center">
                <CalendarDays className="mx-auto h-8 w-8 text-[#857467] mb-2" />
                <p className="text-sm font-semibold text-[#1C1C19]">
                  {t.owner.noResults}
                </p>
                <button
                  onClick={() => {
                    setDateFilter("");
                    setBarberFilter("all");
                    setStatusFilter("all");
                    setSearchQuery("");
                  }}
                  className="mt-3 text-xs font-semibold text-[#894D0D] hover:underline"
                >
                  {t.owner.resetFilters}
                </button>
              </div>
            ) : (
              reservations.map((r) => {
                const st = STATUS_META[r.status];
                const isEditing = editingPriceId === r.id;
                const leftAccent =
                  r.status === "pending"
                    ? "border-l-4 border-l-amber-500"
                    : r.status === "in_chair"
                    ? "border-l-4 border-l-[#894D0D]"
                    : "";
                return (
                  <div
                    key={r.id}
                    className={`rounded-2xl border border-[#1A1715]/[0.07] bg-[#F7F3EE] hover:bg-[#FFFFFF] p-5 shadow-xs hover:shadow-md transition-all space-y-3 ${leftAccent} ${
                      r.status === "completed" ? "opacity-80" : ""
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-4">
                        <div
                          className="w-12 h-12 rounded-xl font-serif text-base font-bold text-white flex items-center justify-center shrink-0 shadow-xs"
                          style={{
                            backgroundColor: r.barber_color || "#894D0D",
                          }}
                        >
                          {r.barber_initials || "CB"}
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-base font-bold text-[#1C1C19]">
                              {r.customer_name}
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-[#524439] bg-[#EBE8E3] px-2 py-0.5 rounded">
                              {r.booking_code}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${st.bg} ${st.text} ${st.border}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${st.dot}`}
                              />
                              {t.status[r.status]}
                            </span>
                            {r.source === "walk_in" && (
                              <span className="rounded-full bg-[#1A1715] px-2 py-0.5 text-[10px] font-semibold text-[#F4F0EB]">
                                {t.owner.walkInTag}
                              </span>
                            )}
                            {(r.customer_visits ?? 0) > 1 && (
                              <span className="rounded-full bg-emerald-500/12 border border-emerald-600/25 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                {t.owner.regularTag.replace(
                                  "{n}",
                                  String(r.customer_visits)
                                )}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-[#524439]">
                            <span className="inline-flex items-center gap-1 font-semibold text-[#894D0D]">
                              <Scissors className="h-3.5 w-3.5" />
                              {r.barber_name}
                            </span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Clock className="h-3.5 w-3.5 text-[#857467]" />
                              {formatReadableDate(r.date, locale)},{" "}
                              {formatTime12h(r.start_time, locale)} –{" "}
                              {formatTime12h(r.end_time, locale)}
                            </span>
                            <span>•</span>
                            <span>{r.customer_phone}</span>
                          </div>

                          {r.notes && (
                            <p className="mt-1 rounded-lg bg-[#FFFFFF] border border-[#E6E2DD] px-3 py-1.5 text-xs text-[#524439] italic">
                              &ldquo;{r.notes}&rdquo;
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between md:justify-end gap-3 pt-3 md:pt-0 border-t md:border-0 border-[#E6E2DD] shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            isEditing
                              ? setEditingPriceId(null)
                              : openPriceEditor(r)
                          }
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                            r.price_cents > 0
                              ? "border-[#D8C3B4] bg-[#FFFFFF] text-[#894D0D] hover:border-[#894D0D]"
                              : "border-amber-500/50 bg-amber-50 text-amber-800 hover:bg-amber-100"
                          }`}
                        >
                          <Pencil className="h-3 w-3" />
                          {r.price_cents > 0
                            ? formatPrice(r.price_cents)
                            : t.owner.setPrice}
                        </button>

                        <div className="flex items-center gap-1.5">
                          {r.status === "pending" && (
                            <button
                              onClick={() => updateStatus(r.id, "confirmed")}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-[11px] font-bold text-white"
                            >
                              <Check className="h-3 w-3" />
                              {t.owner.confirmBtn}
                            </button>
                          )}
                          {r.status === "confirmed" && (
                            <button
                              onClick={() => updateStatus(r.id, "in_chair")}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#F1EDE8] hover:bg-[#EBE8E3] border border-[#D8C3B4] px-3 py-1.5 text-[11px] font-bold text-[#1C1C19]"
                            >
                              <Armchair className="h-3 w-3 text-[#894D0D]" />
                              {t.owner.inChairBtn}
                            </button>
                          )}
                          {(r.status === "in_chair" ||
                            r.status === "confirmed") && (
                            <button
                              onClick={() => updateStatus(r.id, "completed")}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#894D0D] hover:bg-[#A76526] px-3 py-1.5 text-[11px] font-bold text-white"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              {t.owner.completeBtn}
                            </button>
                          )}
                          {(r.status === "pending" ||
                            r.status === "confirmed") && (
                            <button
                              onClick={() => updateStatus(r.id, "cancelled")}
                              className="inline-flex items-center justify-center rounded-lg bg-[#FFDAD6]/70 hover:bg-[#FFDAD6] p-1.5 text-[#93000A]"
                              title={t.owner.cancelTooltip}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E6E2DD]">
                        <div className="flex items-center gap-1.5">
                          {TL_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => savePrice(r.id, preset)}
                              disabled={savingPriceId === r.id}
                              className="rounded-lg border border-[#D8C3B4] bg-[#FFFFFF] px-2.5 py-1.5 font-mono text-xs font-semibold text-[#1C1C19] hover:border-[#894D0D] hover:text-[#894D0D]"
                            >
                              {preset} TL
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5 ml-auto">
                          <input
                            type="number"
                            min={0}
                            step={50}
                            value={priceDraftTl}
                            onChange={(e) => setPriceDraftTl(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                savePrice(r.id);
                              }
                            }}
                            placeholder="TL"
                            className="w-24 rounded-lg border border-[#D8C3B4] bg-[#FFFFFF] px-2.5 py-1.5 font-mono text-xs text-[#1C1C19] focus:border-[#894D0D] focus:outline-none"
                          />
                          <span className="font-mono text-xs text-[#524439]">
                            TL
                          </span>
                          <button
                            type="button"
                            onClick={() => savePrice(r.id)}
                            disabled={savingPriceId === r.id}
                            className="rounded-lg bg-[#1A1715] px-3 py-1.5 text-xs font-bold text-[#F4F0EB] hover:bg-[#894D0D] disabled:opacity-50"
                          >
                            {t.owner.savePrice}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right 4 Cols: Stitch Studio Insights */}
        <div className="lg:col-span-4 space-y-5">
          {/* Barber Performance Progress Bars */}
          <div className="rounded-2xl bg-[#F7F3EE] border border-[#1A1715]/[0.06] p-6 shadow-xs">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-sm font-bold uppercase tracking-[0.06em] text-[#1C1C19]">
                {t.owner.barberPerformance}
              </h2>
              <TrendingUp className="h-4 w-4 text-[#894D0D]" />
            </div>
            <div className="space-y-4">
              {analytics?.barberPerformance.map((bp) => {
                const pct = Math.round((bp.revenue_cents / maxBarberRev) * 100);
                return (
                  <div key={bp.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#1C1C19] flex items-center gap-1.5">
                        {bp.name}
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-[#894D0D]">
                          <Star className="h-2.5 w-2.5 fill-[#B87333] text-[#B87333]" />
                          {bp.rating.toFixed(2)}
                        </span>
                      </span>
                      <span className="font-mono font-bold text-[#894D0D]">
                        {formatPrice(bp.revenue_cents)}{" "}
                        <span className="font-sans font-normal text-[#857467]">
                          ({t.owner.todayCount.replace("{n}", String(bp.today_bookings))})
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#E6E2DD] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#894D0D]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Stitch 2x2 Status Breakdown Grid */}
          <div className="rounded-2xl bg-[#F7F3EE] border border-[#1A1715]/[0.06] p-6 shadow-xs">
            <h2 className="text-sm font-bold uppercase tracking-[0.06em] text-[#1C1C19] mb-4">
              {t.owner.topServices}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {analytics?.statusBreakdown.map((sb) => (
                <div
                  key={sb.status}
                  className={`rounded-xl p-3.5 border ${
                    sb.status === "pending"
                      ? "bg-amber-50 border-amber-500/35"
                      : "bg-[#FFFFFF] border-[#E6E2DD]"
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#524439] block">
                    {t.status[sb.status]}
                  </span>
                  <span className="font-serif text-2xl font-bold text-[#1C1C19] mt-1 block">
                    {sb.count}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#894D0D]">
                    {formatPrice(sb.revenue_cents)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* WALK-IN MODAL */}
      {showWalkInModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1715]/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#1A1715] bg-[#FAF7F2] p-6 shadow-[0_24px_60px_-16px_rgba(26,23,21,0.28)]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-serif text-2xl font-semibold text-[#1C1C19]">
                {t.owner.walkInModalTitle}
              </h3>
              <button
                onClick={() => setShowWalkInModal(false)}
                className="text-[#857467] hover:text-[#1C1C19]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateWalkIn} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1">
                  {t.owner.clientName}
                </label>
                <input
                  required
                  value={wiName}
                  onChange={(e) => setWiName(e.target.value)}
                  placeholder={t.owner.clientNamePlaceholder}
                  className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#1C1C19] focus:border-[#894D0D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1">
                  {t.owner.phoneLabel}
                </label>
                <input
                  required
                  value={wiPhone}
                  onChange={(e) => setWiPhone(e.target.value)}
                  placeholder={t.booking.phonePlaceholder}
                  className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#1C1C19] focus:border-[#894D0D] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1">
                    {t.booking.barber}
                  </label>
                  <select
                    value={wiBarberId}
                    onChange={(e) => setWiBarberId(e.target.value)}
                    className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3 py-2.5 text-xs text-[#1C1C19]"
                  >
                    {barbers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1">
                    {t.owner.priceOptional}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={wiPriceTl}
                    onChange={(e) => setWiPriceTl(e.target.value)}
                    placeholder="500"
                    className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3 py-2.5 font-mono text-xs text-[#1C1C19]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1">
                    {t.booking.date}
                  </label>
                  <input
                    type="date"
                    value={wiDate}
                    onChange={(e) => setWiDate(e.target.value)}
                    className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3 py-2.5 text-xs text-[#1C1C19]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1">
                    {t.owner.startTime}
                  </label>
                  <input
                    type="time"
                    value={wiTime}
                    onChange={(e) => setWiTime(e.target.value)}
                    className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3 py-2.5 text-xs text-[#1C1C19]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1">
                  {t.owner.notesLabel}
                </label>
                <input
                  value={wiNotes}
                  onChange={(e) => setWiNotes(e.target.value)}
                  placeholder={t.owner.notesPlaceholder}
                  className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#1C1C19]"
                />
              </div>
              <button
                type="submit"
                disabled={wiSubmitting}
                className="w-full rounded-xl bg-[#1A1715] py-3 text-xs font-bold uppercase tracking-[0.08em] text-[#F4F0EB] hover:bg-[#894D0D] disabled:opacity-50 transition-colors"
              >
                {wiSubmitting ? t.owner.saving : t.owner.addWalkInBtn}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ADD BARBER MODAL */}
      {showBarberModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1715]/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#1A1715] bg-[#FAF7F2] p-6 shadow-[0_24px_60px_-16px_rgba(26,23,21,0.28)]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-serif text-2xl font-semibold text-[#1C1C19]">
                {t.owner.addBarberTitle}
              </h3>
              <button
                onClick={() => setShowBarberModal(false)}
                className="text-[#857467] hover:text-[#1C1C19]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddBarber} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1">
                  {t.owner.barberName}
                </label>
                <input
                  required
                  value={newBarberName}
                  onChange={(e) => setNewBarberName(e.target.value)}
                  placeholder={t.owner.barberNamePlaceholder}
                  className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#1C1C19]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1">
                  {t.owner.barberTitleLabel}
                </label>
                <input
                  required
                  value={newBarberTitle}
                  onChange={(e) => setNewBarberTitle(e.target.value)}
                  className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#1C1C19]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1">
                  {t.owner.barberSpecialtyLabel}
                </label>
                <input
                  value={newBarberSpecialty}
                  onChange={(e) => setNewBarberSpecialty(e.target.value)}
                  className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#1C1C19]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1.5">
                  {t.owner.badgeColor}
                </label>
                <div className="flex items-center gap-2">
                  {[
                    "#894D0D",
                    "#6B8E78",
                    "#8E6B7B",
                    "#5B7FA6",
                    "#B87333",
                    "#1A1715",
                  ].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewBarberColor(c)}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${
                        newBarberColor === c
                          ? "border-[#1A1715] scale-110 ring-2 ring-[#894D0D]/40"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <button
                type="submit"
                disabled={addingBarber}
                className="w-full rounded-xl bg-[#1A1715] py-3 text-xs font-bold uppercase tracking-[0.08em] text-[#F4F0EB] hover:bg-[#894D0D] disabled:opacity-50 transition-colors"
              >
                {addingBarber ? t.owner.adding : t.owner.addBarberBtn}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
