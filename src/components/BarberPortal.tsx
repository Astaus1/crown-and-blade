"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Armchair,
  CalendarOff,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Pencil,
  Plus,
  Save,
  Star,
  Trash2,
  CalendarDays,
} from "lucide-react";
import type {
  Barber,
  BarberSchedule,
  BarberTimeOff,
  Reservation,
  ReservationStatus,
} from "@/lib/types";
import {
  formatPrice,
  formatReadableDate,
  formatTime12h,
  getTodayStr,
  STATUS_META,
} from "@/lib/format";
import { getLocalizedBarber } from "@/lib/i18n";
import { useLivePing } from "./LivePingProvider";
import { useLanguage } from "./LanguageProvider";

interface EditableDaySchedule {
  day_of_week: number;
  is_working: boolean;
  start_time: string;
  end_time: string;
  has_break: boolean;
  break_start: string;
  break_end: string;
}

const TL_PRESETS = [300, 400, 500, 650, 750];

export function BarberPortal() {
  const { lastEventAt } = useLivePing();
  const { locale, t } = useLanguage();

  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [selectedBarberId, setSelectedBarberId] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"queue" | "hours" | "timeoff">(
    "queue"
  );

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [schedules, setSchedules] = useState<EditableDaySchedule[]>([]);
  const [timeOffs, setTimeOffs] = useState<BarberTimeOff[]>([]);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceDraftTl, setPriceDraftTl] = useState<string>("");
  const [savingPriceId, setSavingPriceId] = useState<string | null>(null);

  const [offDate, setOffDate] = useState(getTodayStr(1));
  const [offFullDay, setOffFullDay] = useState(false);
  const [offStart, setOffStart] = useState("14:00");
  const [offEnd, setOffEnd] = useState("16:00");
  const [offReason, setOffReason] = useState("");
  const [addingOff, setAddingOff] = useState(false);

  useEffect(() => {
    fetch("/api/barbers", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        const list: Barber[] = data.barbers || [];
        setBarbers(list);
        if (list.length > 0) {
          setSelectedBarberId((prev) => prev || list[0].id);
        }
      });
  }, []);

  const loadBarberData = useCallback(async () => {
    if (!selectedBarberId) return;

    const [schRes, resRes] = await Promise.all([
      fetch(`/api/barbers/${selectedBarberId}/schedule`, { cache: "no-store" }),
      fetch(`/api/reservations?barberId=${selectedBarberId}`, {
        cache: "no-store",
      }),
    ]);

    const [schData, resData] = await Promise.all([schRes.json(), resRes.json()]);

    const rawSchedules: BarberSchedule[] = schData.schedules || [];
    const normalized: EditableDaySchedule[] = [0, 1, 2, 3, 4, 5, 6].map(
      (day) => {
        const found = rawSchedules.find((s) => s.day_of_week === day);
        return {
          day_of_week: day,
          is_working: found ? found.is_working === 1 : day !== 0,
          start_time: found?.start_time || "09:00",
          end_time: found?.end_time || "19:00",
          has_break: Boolean(found?.break_start && found?.break_end),
          break_start: found?.break_start || "13:00",
          break_end: found?.break_end || "14:00",
        };
      }
    );

    setSchedules(normalized);
    setTimeOffs(schData.timeOff || []);
    setReservations(resData.reservations || []);
  }, [selectedBarberId]);

  useEffect(() => {
    loadBarberData();
  }, [loadBarberData, lastEventAt]);

  const activeBarber = barbers.find((b) => b.id === selectedBarberId) || null;
  const activeBarberLoc = activeBarber
    ? getLocalizedBarber(activeBarber, locale)
    : null;

  const updateDay = (
    dayOfWeek: number,
    patch: Partial<EditableDaySchedule>
  ) => {
    setSchedules((prev) =>
      prev.map((d) => (d.day_of_week === dayOfWeek ? { ...d, ...patch } : d))
    );
  };

  const handleSaveSchedule = async () => {
    if (!selectedBarberId) return;
    setSavingSchedule(true);
    setSaveBanner(null);
    try {
      const payload = schedules.map((d) => ({
        day_of_week: d.day_of_week,
        is_working: d.is_working ? 1 : 0,
        start_time: d.start_time,
        end_time: d.end_time,
        break_start: d.has_break ? d.break_start : null,
        break_end: d.has_break ? d.break_end : null,
      }));

      const res = await fetch(`/api/barbers/${selectedBarberId}/schedule`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schedules: payload }),
      });

      if (res.ok) {
        setSaveBanner(t.barberPortal.savedBanner);
        setTimeout(() => setSaveBanner(null), 4000);
      }
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleAddTimeOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBarberId || !offDate) return;
    setAddingOff(true);
    try {
      const res = await fetch(`/api/barbers/${selectedBarberId}/time-off`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: offDate,
          start_time: offFullDay ? null : offStart,
          end_time: offFullDay ? null : offEnd,
          reason: offReason.trim() || t.barberPortal.defaultReason,
        }),
      });
      if (res.ok) {
        setOffReason("");
        await loadBarberData();
      }
    } finally {
      setAddingOff(false);
    }
  };

  const handleDeleteTimeOff = async (timeOffId: string) => {
    if (!selectedBarberId) return;
    await fetch(
      `/api/barbers/${selectedBarberId}/time-off?timeOffId=${encodeURIComponent(
        timeOffId
      )}`,
      { method: "DELETE" }
    );
    await loadBarberData();
  };

  const updateReservationStatus = async (
    id: string,
    status: ReservationStatus
  ) => {
    await fetch(`/api/reservations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await loadBarberData();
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
      await loadBarberData();
    } finally {
      setSavingPriceId(null);
    }
  };

  const upcomingCount = reservations.filter(
    (r) =>
      r.status === "pending" ||
      r.status === "confirmed" ||
      r.status === "in_chair"
  ).length;

  const barberTotalRevenue = reservations
    .filter((r) => r.status !== "cancelled" && r.status !== "no_show")
    .reduce((acc, r) => acc + r.price_cents, 0);

  return (
    <div className="mx-auto max-w-[1360px] px-5 lg:px-10 py-10 pb-20">
      {/* Stitch Editorial Header + Barber Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
        <div>
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em]">
            <span className="text-[#894D0D]">{t.barberPortal.eyebrow}</span>
            <span className="text-[#857467]">•</span>
            <span className="text-[#524439]">NİŞANTAŞI ATELIER</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1C1C19] mt-1">
            {t.barberPortal.title}
          </h1>
        </div>

        {/* Barber Switcher Pills */}
        <div className="flex items-center gap-2 flex-wrap">
          {barbers.map((b) => {
            const active = b.id === selectedBarberId;
            return (
              <button
                key={b.id}
                onClick={() => setSelectedBarberId(b.id)}
                className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                  active
                    ? "border-[#1A1715] bg-[#1A1715] text-[#F4F0EB] shadow-sm"
                    : "border-[#D8C3B4]/70 bg-[#FAF7F2] text-[#524439] hover:border-[#894D0D] hover:text-[#1C1C19]"
                }`}
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-white"
                  style={{ backgroundColor: b.avatar_color }}
                >
                  {b.initials}
                </span>
                {b.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Barber Profile Card + Sub-tabs */}
      {activeBarber && (
        <div className="rounded-3xl border border-[#D8C3B4]/60 bg-[#F7F3EE] p-6 mb-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-xs">
          <div className="flex items-center gap-4">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-2xl font-serif text-lg font-bold text-white shrink-0 shadow-sm"
              style={{ backgroundColor: activeBarber.avatar_color }}
            >
              {activeBarber.initials}
            </div>
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#1C1C19]">
                {activeBarber.name}
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#524439] mt-0.5">
                <span>{activeBarberLoc?.title}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#894D0D]">
                  <Star className="h-3 w-3 fill-[#B87333] text-[#B87333]" />
                  {activeBarber.rating.toFixed(2)}
                </span>
                <span>•</span>
                <span className="font-mono font-bold text-[#894D0D]">
                  {formatPrice(barberTotalRevenue)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-[#D8C3B4]/70 bg-[#FFFFFF] p-1 self-start lg:self-auto">
            <button
              onClick={() => setActiveTab("queue")}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeTab === "queue"
                  ? "bg-[#894D0D] text-white"
                  : "text-[#524439] hover:text-[#1C1C19]"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              {t.barberPortal.tabQueue} ({upcomingCount})
            </button>
            <button
              onClick={() => setActiveTab("hours")}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeTab === "hours"
                  ? "bg-[#894D0D] text-white"
                  : "text-[#524439] hover:text-[#1C1C19]"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {t.barberPortal.tabHours}
            </button>
            <button
              onClick={() => setActiveTab("timeoff")}
              className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                activeTab === "timeoff"
                  ? "bg-[#894D0D] text-white"
                  : "text-[#524439] hover:text-[#1C1C19]"
              }`}
            >
              <CalendarOff className="h-3.5 w-3.5" />
              {t.barberPortal.tabTimeOff} ({timeOffs.length})
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: CLIENT QUEUE + INLINE TL PRICE PICKER */}
      {activeTab === "queue" && (
        <div className="rounded-3xl border border-[#1A1715]/[0.07] bg-[#FAF7F2] p-6 sm:p-7 shadow-xs">
          <h3 className="font-serif text-2xl font-semibold text-[#1C1C19] mb-5">
            {t.barberPortal.reservationsTitle.replace(
              "{name}",
              activeBarber?.name || ""
            )}
          </h3>

          {reservations.length === 0 ? (
            <div className="rounded-2xl border border-[#D8C3B4]/50 bg-[#FFFFFF] p-10 text-center text-sm text-[#524439]">
              {t.barberPortal.noReservations}
            </div>
          ) : (
            <div className="space-y-3">
              {reservations.map((r) => {
                const st = STATUS_META[r.status];
                const isEditing = editingPriceId === r.id;
                return (
                  <div
                    key={r.id}
                    className="rounded-2xl border border-[#D8C3B4]/60 bg-[#FFFFFF] p-5 space-y-3 shadow-xs"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-base text-[#1C1C19]">
                            {r.customer_name}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-[#524439] bg-[#F1EDE8] px-2 py-0.5 rounded">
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
                        </div>
                        <p className="mt-1.5 text-xs text-[#524439] font-mono">
                          {formatReadableDate(r.date, locale)}{" "}
                          {t.barberPortal.atTime}{" "}
                          {formatTime12h(r.start_time, locale)} –{" "}
                          {formatTime12h(r.end_time, locale)} •{" "}
                          <span className="font-sans">{r.customer_phone}</span>
                        </p>
                        {r.notes && (
                          <p className="mt-1.5 text-xs text-[#524439] italic">
                            {t.barberPortal.notePrefix} &ldquo;{r.notes}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            isEditing
                              ? setEditingPriceId(null)
                              : openPriceEditor(r)
                          }
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                            r.price_cents > 0
                              ? "border-[#894D0D]/40 bg-[#FFDCC2]/40 text-[#894D0D] hover:bg-[#FFDCC2]/70"
                              : "border-amber-500/50 bg-amber-50 text-amber-800 hover:bg-amber-100"
                          }`}
                        >
                          <Pencil className="h-3 w-3" />
                          {r.price_cents > 0
                            ? formatPrice(r.price_cents)
                            : t.owner.setPrice}
                        </button>

                        {r.status === "pending" && (
                          <button
                            onClick={() =>
                              updateReservationStatus(r.id, "confirmed")
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {t.barberPortal.accept}
                          </button>
                        )}
                        {r.status === "confirmed" && (
                          <button
                            onClick={() =>
                              updateReservationStatus(r.id, "in_chair")
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#F1EDE8] hover:bg-[#EBE8E3] border border-[#D8C3B4] px-3 py-1.5 text-xs font-bold text-[#1C1C19]"
                          >
                            <Armchair className="h-3.5 w-3.5 text-[#894D0D]" />
                            {t.barberPortal.seat}
                          </button>
                        )}
                        {(r.status === "in_chair" ||
                          r.status === "confirmed") && (
                          <button
                            onClick={() =>
                              updateReservationStatus(r.id, "completed")
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#894D0D] hover:bg-[#A76526] px-3 py-1.5 text-xs font-bold text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {t.barberPortal.done}
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#EBE8E3]">
                        <div className="flex items-center gap-1.5">
                          {TL_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => savePrice(r.id, preset)}
                              disabled={savingPriceId === r.id}
                              className="rounded-lg border border-[#D8C3B4] bg-[#FAF7F2] px-2.5 py-1.5 font-mono text-xs font-semibold text-[#1C1C19] hover:border-[#894D0D] hover:text-[#894D0D]"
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
                            className="w-24 rounded-lg border border-[#D8C3B4] bg-[#FAF7F2] px-2.5 py-1.5 font-mono text-xs text-[#1C1C19] focus:border-[#894D0D] focus:outline-none"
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
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: WEEKLY WORK HOURS */}
      {activeTab === "hours" && (
        <div className="rounded-3xl border border-[#1A1715]/[0.07] bg-[#FAF7F2] p-6 sm:p-7 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h3 className="font-serif text-2xl font-semibold text-[#1C1C19]">
                {t.barberPortal.weeklyTitle}
              </h3>
              <p className="text-xs text-[#524439] mt-1">
                {t.barberPortal.weeklyDesc}
              </p>
            </div>
            <button
              onClick={handleSaveSchedule}
              disabled={savingSchedule}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1A1715] px-5 py-3 text-xs font-bold uppercase tracking-[0.08em] text-[#F4F0EB] hover:bg-[#894D0D] transition-colors disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingSchedule ? t.barberPortal.saving : t.barberPortal.saveHours}
            </button>
          </div>

          {saveBanner && (
            <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {saveBanner}
            </div>
          )}

          <div className="space-y-3">
            {schedules.map((day) => {
              const dayName = t.days[day.day_of_week];
              return (
                <div
                  key={day.day_of_week}
                  className={`rounded-2xl border p-4 transition-all ${
                    day.is_working
                      ? "border-[#D8C3B4]/60 bg-[#FFFFFF]"
                      : "border-[#E6E2DD] bg-[#F1EDE8]/60 opacity-70"
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-[155px]">
                      <button
                        type="button"
                        onClick={() =>
                          updateDay(day.day_of_week, {
                            is_working: !day.is_working,
                          })
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                          day.is_working ? "bg-[#894D0D]" : "bg-[#CCC5C1]"
                        }`}
                        aria-label={dayName}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-xs ${
                            day.is_working ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                      <div>
                        <p className="text-sm font-bold text-[#1C1C19]">
                          {dayName}
                        </p>
                        <p className="text-[11px] text-[#857467]">
                          {day.is_working
                            ? t.barberPortal.working
                            : t.barberPortal.dayOff}
                        </p>
                      </div>
                    </div>

                    {day.is_working ? (
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#857467]">
                            {t.barberPortal.shift}
                          </span>
                          <input
                            type="time"
                            value={day.start_time}
                            onChange={(e) =>
                              updateDay(day.day_of_week, {
                                start_time: e.target.value,
                              })
                            }
                            className="rounded-lg border border-[#D8C3B4] bg-[#FAF7F2] px-2.5 py-1.5 font-mono text-xs text-[#1C1C19] focus:border-[#894D0D] focus:outline-none"
                          />
                          <span className="text-[#857467] text-xs">
                            {t.barberPortal.to}
                          </span>
                          <input
                            type="time"
                            value={day.end_time}
                            onChange={(e) =>
                              updateDay(day.day_of_week, {
                                end_time: e.target.value,
                              })
                            }
                            className="rounded-lg border border-[#D8C3B4] bg-[#FAF7F2] px-2.5 py-1.5 font-mono text-xs text-[#1C1C19] focus:border-[#894D0D] focus:outline-none"
                          />
                        </div>

                        <div className="flex items-center gap-2 pl-0 sm:pl-3 sm:border-l sm:border-[#EBE8E3]">
                          <button
                            type="button"
                            onClick={() =>
                              updateDay(day.day_of_week, {
                                has_break: !day.has_break,
                              })
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                              day.has_break
                                ? "border-[#894D0D]/40 bg-[#FFDCC2]/40 text-[#894D0D]"
                                : "border-[#D8C3B4] bg-[#FAF7F2] text-[#524439]"
                            }`}
                          >
                            <Coffee className="h-3 w-3" />
                            {day.has_break
                              ? t.barberPortal.breakLabel
                              : t.barberPortal.addBreak}
                          </button>

                          {day.has_break && (
                            <>
                              <input
                                type="time"
                                value={day.break_start}
                                onChange={(e) =>
                                  updateDay(day.day_of_week, {
                                    break_start: e.target.value,
                                  })
                                }
                                className="rounded-lg border border-[#D8C3B4] bg-[#FAF7F2] px-2 py-1.5 font-mono text-xs text-[#1C1C19]"
                              />
                              <span className="text-[#857467] text-xs">–</span>
                              <input
                                type="time"
                                value={day.break_end}
                                onChange={(e) =>
                                  updateDay(day.day_of_week, {
                                    break_end: e.target.value,
                                  })
                                }
                                className="rounded-lg border border-[#D8C3B4] bg-[#FAF7F2] px-2 py-1.5 font-mono text-xs text-[#1C1C19]"
                              />
                            </>
                          )}
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs italic text-[#857467]">
                        {t.barberPortal.unavailableDay.replace("{day}", dayName)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: TIME OFF / BLOCK SLOTS */}
      {activeTab === "timeoff" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-3xl border border-[#1A1715]/[0.07] bg-[#FAF7F2] p-6 shadow-xs">
            <h3 className="font-serif text-2xl font-semibold text-[#1C1C19]">
              {t.barberPortal.blockTitle}
            </h3>
            <p className="text-xs text-[#524439] mt-1 mb-5">
              {t.barberPortal.blockDesc}
            </p>

            <form onSubmit={handleAddTimeOff} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1.5">
                  {t.booking.date}
                </label>
                <input
                  type="date"
                  required
                  value={offDate}
                  onChange={(e) => setOffDate(e.target.value)}
                  className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1C1C19] focus:border-[#894D0D] focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={offFullDay}
                  onChange={(e) => setOffFullDay(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#894D0D]"
                />
                <span className="text-xs font-semibold text-[#1C1C19]">
                  {t.barberPortal.blockFullDay}
                </span>
              </label>

              {!offFullDay && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1">
                      {t.barberPortal.from}
                    </label>
                    <input
                      type="time"
                      value={offStart}
                      onChange={(e) => setOffStart(e.target.value)}
                      className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#1C1C19]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1">
                      {t.barberPortal.toTime}
                    </label>
                    <input
                      type="time"
                      value={offEnd}
                      onChange={(e) => setOffEnd(e.target.value)}
                      className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3 py-2 font-mono text-xs text-[#1C1C19]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#524439] mb-1.5">
                  {t.barberPortal.reason}
                </label>
                <input
                  type="text"
                  value={offReason}
                  onChange={(e) => setOffReason(e.target.value)}
                  placeholder={t.barberPortal.reasonPlaceholder}
                  className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1C1C19] focus:border-[#894D0D] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={addingOff}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1A1715] px-4 py-3 text-xs font-bold uppercase tracking-[0.08em] text-[#F4F0EB] hover:bg-[#894D0D] disabled:opacity-50 transition-colors"
              >
                <Plus className="h-4 w-4" />
                {addingOff ? t.barberPortal.blocking : t.barberPortal.blockBtn}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 rounded-3xl border border-[#1A1715]/[0.07] bg-[#FAF7F2] p-6 shadow-xs">
            <h3 className="font-serif text-2xl font-semibold text-[#1C1C19] mb-4">
              {t.barberPortal.scheduledTimeOff}
            </h3>

            {timeOffs.length === 0 ? (
              <div className="rounded-2xl border border-[#D8C3B4]/50 bg-[#FFFFFF] p-8 text-center text-xs text-[#857467]">
                {t.barberPortal.noTimeOff} {activeBarber?.name}.
              </div>
            ) : (
              <div className="space-y-3">
                {timeOffs.map((to) => (
                  <div
                    key={to.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#D8C3B4]/60 bg-[#FFFFFF] p-4"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#1C1C19]">
                        {formatReadableDate(to.date, locale)}{" "}
                        <span className="font-mono text-xs text-[#894D0D] ml-1.5">
                          {to.start_time && to.end_time
                            ? `${formatTime12h(
                                to.start_time,
                                locale
                              )} – ${formatTime12h(to.end_time, locale)}`
                            : t.barberPortal.fullDay}
                        </span>
                      </p>
                      <p className="text-xs text-[#524439] mt-0.5">
                        {to.reason}
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteTimeOff(to.id)}
                      className="rounded-lg border border-[#BA1A1A]/25 bg-[#FFDAD6]/60 p-2 text-[#93000A] hover:bg-[#FFDAD6]"
                      title={t.barberPortal.removeBlock}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
