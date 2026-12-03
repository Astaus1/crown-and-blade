"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Search,
  Sparkles,
  Star,
  User,
  Users,
  XCircle,
  AlertCircle,
  ChevronRight,
  Scissors,
} from "lucide-react";
import type { Barber, Reservation, TimeSlot } from "@/lib/types";
import {
  downloadCalendarInvite,
  formatPrice,
  formatReadableDate,
  formatTime12h,
  getTodayStr,
  STATUS_META,
} from "@/lib/format";
import { getLocalizedBarber, INTL_LOCALE, type Locale } from "@/lib/i18n";
import { useLivePing } from "./LivePingProvider";
import { useLanguage } from "./LanguageProvider";

function getUpcomingDates(locale: Locale, count = 14) {
  const intl = INTL_LOCALE[locale];
  const days: {
    dateStr: string;
    dayName: string;
    dayNum: number;
    month: string;
    isToday: boolean;
  }[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
    days.push({
      dateStr,
      dayName: d.toLocaleDateString(intl, { weekday: "short" }),
      dayNum: d.getDate(),
      month: d.toLocaleDateString(intl, { month: "short" }),
      isToday: i === 0,
    });
  }
  return days;
}

export function CustomerBooking() {
  const { lastEventAt } = useLivePing();
  const { locale, t } = useLanguage();

  const [activeTab, setActiveTab] = useState<"book" | "lookup">("book");
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);

  const [selectedBarberId, setSelectedBarberId] = useState<string>("any");
  const [selectedDate, setSelectedDate] = useState<string>(getTodayStr(0));
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedTime, setSelectedTime] = useState<string>("");

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedReservation, setConfirmedReservation] =
    useState<Reservation | null>(null);

  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupResults, setLookupResults] = useState<Reservation[] | null>(
    null
  );
  const [lookupLoading, setLookupLoading] = useState(false);

  const upcomingDates = useMemo(() => getUpcomingDates(locale, 14), [locale]);

  useEffect(() => {
    let active = true;
    fetch("/api/barbers")
      .then((r) => r.json())
      .then((brbData) => {
        if (!active) return;
        setBarbers(brbData.barbers || []);
        setLoadingInit(false);
      })
      .catch(() => {
        if (active) setLoadingInit(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchAvailability = useCallback(async () => {
    if (!selectedDate) return;
    setLoadingSlots(true);
    try {
      const qs = new URLSearchParams({
        date: selectedDate,
        barberId: selectedBarberId,
        duration: "45",
      });
      const res = await fetch(`/api/availability?${qs.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      const nextSlots: TimeSlot[] = data.slots || [];
      setSlots(nextSlots);

      setSelectedTime((prev) => {
        if (!prev) return "";
        const stillOk = nextSlots.some((s) => s.time === prev && s.available);
        return stillOk ? prev : "";
      });
    } finally {
      setLoadingSlots(false);
    }
  }, [selectedDate, selectedBarberId]);

  useEffect(() => {
    fetchAvailability();
  }, [fetchAvailability, lastEventAt]);

  const selectedBarber = useMemo(
    () =>
      selectedBarberId === "any"
        ? null
        : barbers.find((b) => b.id === selectedBarberId) || null,
    [barbers, selectedBarberId]
  );

  const availableSlots = useMemo(
    () => slots.filter((s) => s.available),
    [slots]
  );

  const groupedSlots = useMemo(() => {
    const morning: TimeSlot[] = [];
    const afternoon: TimeSlot[] = [];
    const evening: TimeSlot[] = [];

    for (const s of availableSlots) {
      const hour = Number(s.time.split(":")[0]);
      if (hour < 12) morning.push(s);
      else if (hour < 17) afternoon.push(s);
      else evening.push(s);
    }
    return { morning, afternoon, evening };
  }, [availableSlots]);

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedTime) {
      setErrorMsg(t.booking.errSelectSlot);
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMsg(t.booking.errEnterDetails);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barber_id: selectedBarberId,
          date: selectedDate,
          start_time: selectedTime,
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_email: customerEmail,
          notes,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || t.booking.errGeneric);
        fetchAvailability();
        return;
      }

      setConfirmedReservation(data.reservation);
      setCustomerName("");
      setCustomerPhone("");
      setCustomerEmail("");
      setNotes("");
      setSelectedTime("");
      fetchAvailability();
    } catch {
      setErrorMsg(t.booking.errNetwork);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupQuery.trim()) return;
    setLookupLoading(true);
    try {
      const res = await fetch(
        `/api/reservations?code=${encodeURIComponent(lookupQuery.trim())}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      setLookupResults(data.reservations || []);
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCancelFromLookup = async (id: string) => {
    await fetch(`/api/reservations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled" }),
    });
    if (lookupQuery.trim()) {
      const res = await fetch(
        `/api/reservations?code=${encodeURIComponent(lookupQuery.trim())}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      setLookupResults(data.reservations || []);
    }
  };

  return (
    <div className="mx-auto max-w-[1360px] px-5 lg:px-10 py-10 pb-20">
      {/* Stitch Editorial Travertine Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-[#D8C3B4]/60 bg-[#F7F3EE] p-7 sm:p-10 mb-10 shadow-[0_12px_32px_-8px_rgba(184,115,51,0.08)]">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#B87333]/10 blur-3xl" />
        <div className="relative flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#894D0D]/25 bg-[#FFDCC2]/45 px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#894D0D] mb-4">
              <Sparkles className="h-3 w-3" />
              {t.booking.badge}
            </div>
            <h1 className="font-serif text-3xl sm:text-5xl font-semibold tracking-tight text-[#1C1C19] leading-[1.12]">
              {t.booking.heroTitle1}{" "}
              <span className="text-[#894D0D] italic">{t.booking.heroTitle2}</span>
            </h1>
            <p className="mt-3.5 text-sm sm:text-base text-[#524439] leading-relaxed">
              {t.booking.heroDesc}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-5 text-xs font-medium text-[#524439]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#894D0D]" />
                Nişantaşı • Abdi İpekçi Cad. No: 42
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#894D0D]" />
                {t.booking.openHours}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Star className="h-3.5 w-3.5 fill-[#B87333] text-[#B87333]" />
                {t.booking.reviewsSummary}
              </span>
            </div>
          </div>

          {/* Switcher between Book & Lookup */}
          <div className="flex items-center gap-1 rounded-xl border border-[#D8C3B4]/70 bg-[#FFFFFF] p-1 self-start md:self-auto shrink-0 shadow-xs">
            <button
              onClick={() => {
                setActiveTab("book");
                setConfirmedReservation(null);
              }}
              className={`rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-[0.06em] transition-all ${
                activeTab === "book"
                  ? "bg-[#1A1715] text-[#F4F0EB]"
                  : "text-[#524439] hover:text-[#1C1C19]"
              }`}
            >
              {t.booking.tabBook}
            </button>
            <button
              onClick={() => setActiveTab("lookup")}
              className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-[0.06em] transition-all ${
                activeTab === "lookup"
                  ? "bg-[#1A1715] text-[#F4F0EB]"
                  : "text-[#524439] hover:text-[#1C1C19]"
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              {t.booking.tabLookup}
            </button>
          </div>
        </div>
      </div>

      {/* LOOKUP TAB */}
      {activeTab === "lookup" ? (
        <div className="mx-auto max-w-2xl">
          <div className="rounded-3xl border border-[#D8C3B4]/70 bg-[#FAF7F2] p-6 sm:p-8 shadow-sm">
            <h2 className="font-serif text-2xl font-semibold text-[#1C1C19]">
              {t.booking.lookupTitle}
            </h2>
            <p className="mt-1.5 text-sm text-[#524439]">{t.booking.lookupDesc}</p>

            <form onSubmit={handleLookup} className="mt-5 flex gap-2">
              <input
                type="text"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder={t.booking.lookupPlaceholder}
                className="flex-1 rounded-xl border border-[#1A1715]/15 bg-[#FFFFFF] px-4 py-3 text-sm text-[#1C1C19] placeholder:text-[#857467] focus:border-[#B87333] focus:outline-none"
              />
              <button
                type="submit"
                disabled={lookupLoading}
                className="rounded-xl bg-[#1A1715] px-6 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#F4F0EB] hover:bg-[#894D0D] transition-colors disabled:opacity-60"
              >
                {lookupLoading ? t.booking.searching : t.booking.find}
              </button>
            </form>

            {lookupResults !== null && (
              <div className="mt-6 space-y-3">
                {lookupResults.length === 0 ? (
                  <div className="rounded-xl border border-[#D8C3B4]/50 bg-[#FFFFFF] p-6 text-center text-sm text-[#524439]">
                    {t.booking.noMatches} &ldquo;{lookupQuery}&rdquo;.
                  </div>
                ) : (
                  lookupResults.map((r) => {
                    const st = STATUS_META[r.status];
                    const canCancel =
                      r.status === "pending" || r.status === "confirmed";
                    return (
                      <div
                        key={r.id}
                        className="rounded-2xl border border-[#D8C3B4]/60 bg-[#FFFFFF] p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-sm font-bold text-[#894D0D]">
                              {r.booking_code}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.bg} ${st.text} ${st.border}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${st.dot}`}
                              />
                              {t.status[r.status]}
                            </span>
                          </div>
                          <span className="font-mono text-sm font-bold text-[#1C1C19]">
                            {r.price_cents > 0
                              ? formatPrice(r.price_cents)
                              : t.booking.priceAtChair}
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <span className="text-[#857467] block uppercase tracking-wider text-[10px]">
                              {t.booking.barber}
                            </span>
                            <span className="text-[#1C1C19] font-semibold">
                              {r.barber_name}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#857467] block uppercase tracking-wider text-[10px]">
                              {t.booking.dateTime}
                            </span>
                            <span className="text-[#1C1C19] font-semibold">
                              {formatReadableDate(r.date, locale)} •{" "}
                              {formatTime12h(r.start_time, locale)}
                            </span>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-[#EBE8E3]">
                          <button
                            onClick={() => downloadCalendarInvite(r)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1A1715]/20 bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold text-[#1C1C19] hover:border-[#894D0D]"
                          >
                            <Download className="h-3.5 w-3.5 text-[#894D0D]" />
                            {t.booking.addToCalendar}
                          </button>
                          {canCancel && (
                            <button
                              onClick={() => handleCancelFromLookup(r.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#BA1A1A]/30 bg-[#FFDAD6]/60 px-3 py-1.5 text-xs font-semibold text-[#93000A] hover:bg-[#FFDAD6]"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              {t.booking.cancelBooking}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      ) : confirmedReservation ? (
        /* CONFIRMATION TICKET */
        <div className="mx-auto max-w-xl">
          <div className="rounded-3xl border border-[#B87333]/40 bg-[#FFFFFF] p-7 sm:p-9 shadow-[0_24px_60px_-16px_rgba(26,23,21,0.12)]">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/12 border border-emerald-600/25 text-emerald-700">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <span className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-[#894D0D]">
                {t.booking.confirmedBadge}
              </span>
              <h2 className="mt-1 font-serif text-3xl font-semibold text-[#1C1C19]">
                {t.booking.confirmedTitle}
              </h2>
              <p className="mt-2 text-sm text-[#524439]">
                {t.booking.confirmedDescPrefix}{" "}
                <strong className="text-[#1C1C19]">
                  {confirmedReservation.barber_name}
                </strong>{" "}
                {t.booking.confirmedDescSuffix}
              </p>

              <div className="mt-6 w-full rounded-2xl border border-dashed border-[#B87333]/50 bg-[#FAF7F2] p-5">
                <div className="flex items-center justify-between border-b border-[#D8C3B4]/60 pb-3.5 mb-3.5">
                  <span className="text-[11px] font-semibold text-[#857467] uppercase tracking-[0.12em]">
                    {t.booking.bookingCode}
                  </span>
                  <span className="font-mono text-xl font-bold tracking-wider text-[#894D0D]">
                    {confirmedReservation.booking_code}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-4 text-left text-sm">
                  <div>
                    <span className="text-[11px] text-[#857467] uppercase tracking-wider block">
                      {t.booking.barber}
                    </span>
                    <span className="font-semibold text-[#1C1C19]">
                      {confirmedReservation.barber_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#857467] uppercase tracking-wider block">
                      {t.booking.total}
                    </span>
                    <span className="font-semibold text-[#894D0D]">
                      {confirmedReservation.price_cents > 0
                        ? formatPrice(confirmedReservation.price_cents)
                        : t.booking.priceAtChair}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#857467] uppercase tracking-wider block">
                      {t.booking.date}
                    </span>
                    <span className="font-semibold text-[#1C1C19]">
                      {formatReadableDate(confirmedReservation.date, locale)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[#857467] uppercase tracking-wider block">
                      {t.booking.timeLabel}
                    </span>
                    <span className="font-mono font-semibold text-[#1C1C19]">
                      {formatTime12h(confirmedReservation.start_time, locale)} –{" "}
                      {formatTime12h(confirmedReservation.end_time, locale)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 w-full">
                <button
                  onClick={() => downloadCalendarInvite(confirmedReservation)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1A1715] px-5 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#F4F0EB] hover:bg-[#894D0D] transition-colors"
                >
                  <Download className="h-4 w-4" />
                  {t.booking.addToCalendar}
                </button>
                <button
                  onClick={() => setConfirmedReservation(null)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#1A1715]/20 bg-[#FAF7F2] px-5 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-[#1C1C19] hover:border-[#894D0D] transition-colors"
                >
                  {t.booking.bookAnother}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* MAIN 3-STEP BOOKING FLOW + STICKY ATELIER SUMMARY */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 8 Columns */}
          <div className="lg:col-span-8 space-y-8">
            {/* STEP 1: BARBER */}
            <section className="rounded-3xl border border-[#1A1715]/[0.08] bg-[#FAF7F2] p-6 sm:p-7 shadow-xs">
              <div className="flex items-center gap-3 mb-6">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A1715] font-mono text-xs font-bold text-[#FFDCC2]">
                  01
                </span>
                <h2 className="font-serif text-2xl font-semibold text-[#1C1C19]">
                  {t.booking.step2}
                </h2>
              </div>

              {loadingInit ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-28 rounded-2xl bg-[#EBE8E3] animate-pulse"
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <button
                    type="button"
                    onClick={() => setSelectedBarberId("any")}
                    className={`text-left rounded-2xl border p-4 transition-all ${
                      selectedBarberId === "any"
                        ? "border-[#894D0D] bg-[#FFFFFF] shadow-[0_12px_32px_-8px_rgba(184,115,51,0.18)] ring-1 ring-[#894D0D]/20"
                        : "border-[#1A1715]/[0.08] bg-[#FFFFFF]/70 hover:bg-[#FFFFFF] hover:border-[#B87333]/50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFDCC2]/60 text-[#894D0D] border border-[#894D0D]/20 shrink-0">
                        <Users className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#1C1C19] truncate">
                          {t.booking.anyAvailable}
                        </p>
                        <p className="text-[11px] font-semibold text-[#894D0D]">
                          {t.booking.fastestChair}
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-[#524439] leading-relaxed">
                      {t.booking.anyAvailableDesc}
                    </p>
                  </button>

                  {barbers.map((b) => {
                    const active = b.id === selectedBarberId;
                    const bLoc = getLocalizedBarber(b, locale);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedBarberId(b.id)}
                        className={`text-left rounded-2xl border p-4 transition-all ${
                          active
                            ? "border-[#894D0D] bg-[#FFFFFF] shadow-[0_12px_32px_-8px_rgba(184,115,51,0.18)] ring-1 ring-[#894D0D]/20"
                            : "border-[#1A1715]/[0.08] bg-[#FFFFFF]/70 hover:bg-[#FFFFFF] hover:border-[#B87333]/50"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="flex h-11 w-11 items-center justify-center rounded-xl font-serif text-sm font-bold text-white shrink-0 shadow-xs"
                            style={{ backgroundColor: b.avatar_color }}
                          >
                            {b.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#1C1C19] truncate">
                              {b.name}
                            </p>
                            <p className="text-[11px] text-[#524439] truncate">
                              {bLoc.specialty}
                            </p>
                          </div>
                        </div>
                        <div className="mt-3 pt-2.5 border-t border-[#F1EDE8] flex items-center justify-between text-[11px] text-[#524439]">
                          <span className="inline-flex items-center gap-1 text-[#894D0D] font-mono font-semibold">
                            <Star className="h-3 w-3 fill-[#B87333] text-[#B87333]" />
                            {b.rating.toFixed(2)}
                          </span>
                          <span>
                            {b.reviews_count} {t.booking.reviews}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* STEP 2: DATE & TIME */}
            <section className="rounded-3xl border border-[#1A1715]/[0.08] bg-[#FAF7F2] p-6 sm:p-7 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A1715] font-mono text-xs font-bold text-[#FFDCC2]">
                    02
                  </span>
                  <h2 className="font-serif text-2xl font-semibold text-[#1C1C19]">
                    {t.booking.step3}
                  </h2>
                </div>
                <span className="rounded-full bg-[#F1EDE8] border border-[#D8C3B4]/60 px-3 py-1 text-[11px] font-mono font-semibold text-[#894D0D]">
                  {availableSlots.length}{" "}
                  {availableSlots.length === 1
                    ? t.booking.openSlot
                    : t.booking.openSlots}
                </span>
              </div>

              {/* 14-day horizontal date strip */}
              <div className="flex gap-2 overflow-x-auto pb-3 mb-6">
                {upcomingDates.map((d) => {
                  const active = d.dateStr === selectedDate;
                  return (
                    <button
                      key={d.dateStr}
                      type="button"
                      onClick={() => {
                        setSelectedDate(d.dateStr);
                        setSelectedTime("");
                      }}
                      className={`flex flex-col items-center justify-center min-w-[70px] rounded-xl border px-3 py-2.5 transition-all shrink-0 ${
                        active
                          ? "border-[#1A1715] bg-[#1A1715] text-[#F4F0EB] shadow-md"
                          : "border-[#D8C3B4]/60 bg-[#FFFFFF] text-[#1C1C19] hover:border-[#894D0D]"
                      }`}
                    >
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider ${
                          active ? "text-[#FFB77B]" : "text-[#857467]"
                        }`}
                      >
                        {d.isToday ? t.time.today : d.dayName}
                      </span>
                      <span className="text-lg font-bold leading-tight mt-0.5">
                        {d.dayNum}
                      </span>
                      <span
                        className={`text-[10px] ${
                          active ? "text-[#F4F0EB]/80" : "text-[#857467]"
                        }`}
                      >
                        {d.month}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Time slots grid */}
              {loadingSlots ? (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
                    <div
                      key={i}
                      className="h-10 rounded-lg bg-[#EBE8E3] animate-pulse"
                    />
                  ))}
                </div>
              ) : availableSlots.length === 0 ? (
                <div className="rounded-2xl border border-[#D8C3B4]/50 bg-[#FFFFFF] p-7 text-center">
                  <Calendar className="mx-auto h-7 w-7 text-[#857467] mb-2" />
                  <p className="text-sm font-semibold text-[#1C1C19]">
                    {t.booking.noSlotsTitle}{" "}
                    {formatReadableDate(selectedDate, locale)}
                  </p>
                  <p className="mt-1 text-xs text-[#524439]">
                    {selectedBarber
                      ? `${selectedBarber.name} ${t.booking.noSlotsBarber}`
                      : t.booking.noSlotsAll}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    {selectedBarberId !== "any" && (
                      <button
                        type="button"
                        onClick={() => setSelectedBarberId("any")}
                        className="rounded-lg border border-[#894D0D]/40 bg-[#FFDCC2]/40 px-3.5 py-1.5 text-xs font-semibold text-[#894D0D] hover:bg-[#FFDCC2]/70"
                      >
                        {t.booking.tryAnyBarber}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedDate(getTodayStr(1))}
                      className="rounded-lg border border-[#1A1715]/20 bg-[#FAF7F2] px-3.5 py-1.5 text-xs font-semibold text-[#1C1C19] hover:border-[#894D0D]"
                    >
                      {t.booking.checkTomorrow}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {(
                    [
                      { label: t.time.morning, items: groupedSlots.morning },
                      {
                        label: t.time.afternoon,
                        items: groupedSlots.afternoon,
                      },
                      { label: t.time.evening, items: groupedSlots.evening },
                    ] as const
                  )
                    .filter((g) => g.items.length > 0)
                    .map((group) => (
                      <div key={group.label}>
                        <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#857467] mb-2.5">
                          {group.label}
                        </h3>
                        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                          {group.items.map((slot) => {
                            const active = slot.time === selectedTime;
                            return (
                              <button
                                key={slot.time}
                                type="button"
                                onClick={() => setSelectedTime(slot.time)}
                                className={`rounded-lg border py-2.5 px-2 text-center font-mono text-xs font-semibold transition-all ${
                                  active
                                    ? "border-[#1A1715] bg-[#1A1715] text-[#FFB77B] shadow-sm"
                                    : "border-[#D8C3B4]/60 bg-[#FFFFFF] text-[#1C1C19] hover:border-[#894D0D] hover:text-[#894D0D]"
                                }`}
                              >
                                {formatTime12h(slot.time, locale)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </section>

            {/* STEP 3: DETAILS */}
            <section className="rounded-3xl border border-[#1A1715]/[0.08] bg-[#FAF7F2] p-6 sm:p-7 shadow-xs">
              <div className="flex items-center gap-3 mb-6">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1A1715] font-mono text-xs font-bold text-[#FFDCC2]">
                  03
                </span>
                <h2 className="font-serif text-2xl font-semibold text-[#1C1C19]">
                  {t.booking.step4}
                </h2>
              </div>

              <form
                id="booking-form"
                onSubmit={handleSubmitBooking}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#524439] mb-1.5">
                      {t.booking.fullName}
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={t.booking.fullNamePlaceholder}
                      className="w-full h-12 rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3.5 text-sm text-[#1C1C19] placeholder:text-[#857467]/70 focus:border-[#B87333] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#524439] mb-1.5">
                      {t.booking.phone}
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder={t.booking.phonePlaceholder}
                      className="w-full h-12 rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3.5 text-sm text-[#1C1C19] placeholder:text-[#857467]/70 focus:border-[#B87333] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#524439] mb-1.5">
                    {t.booking.email}
                  </label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder={t.booking.emailPlaceholder}
                    className="w-full h-12 rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3.5 text-sm text-[#1C1C19] placeholder:text-[#857467]/70 focus:border-[#B87333] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-[#524439] mb-1.5">
                    {t.booking.styleNotes}
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t.booking.styleNotesPlaceholder}
                    className="w-full rounded-lg border border-[#1A1715]/15 bg-[#FFFFFF] px-3.5 py-3 text-sm text-[#1C1C19] placeholder:text-[#857467]/70 focus:border-[#B87333] focus:outline-none resize-none"
                  />
                </div>

                {errorMsg && (
                  <div className="flex items-center gap-2 rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6]/70 px-4 py-3 text-xs font-medium text-[#93000A]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {errorMsg}
                  </div>
                )}

                <div className="lg:hidden pt-2">
                  <button
                    type="submit"
                    disabled={submitting || !selectedTime}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1A1715] px-5 py-3.5 text-xs font-bold uppercase tracking-[0.08em] text-[#F4F0EB] hover:bg-[#894D0D] transition-colors disabled:opacity-40"
                  >
                    {submitting
                      ? t.booking.bookingBtn
                      : t.booking.confirmMobile}
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </section>
          </div>

          {/* Right 4 Columns: Sticky Atelier Booking Summary */}
          <aside className="lg:col-span-4 lg:sticky lg:top-28">
            <div className="rounded-3xl border border-[#B87333]/30 bg-[#FFFFFF] p-6 sm:p-7 shadow-[0_12px_32px_-8px_rgba(184,115,51,0.12),0_2px_6px_-1px_rgba(26,23,21,0.04)]">
              <div className="flex items-center gap-2.5 pb-4 border-b border-[#EBE8E3]">
                <Scissors className="h-4 w-4 text-[#894D0D]" />
                <h3 className="font-serif text-xl font-semibold text-[#1C1C19]">
                  {t.booking.summaryTitle}
                </h3>
              </div>

              <div className="mt-5 space-y-4 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs uppercase tracking-wider text-[#857467] font-semibold">
                    {t.booking.barber}
                  </span>
                  <span className="text-right font-semibold text-[#1C1C19] flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-[#894D0D]" />
                    {selectedBarber
                      ? selectedBarber.name
                      : t.booking.firstAvailable}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs uppercase tracking-wider text-[#857467] font-semibold">
                    {t.booking.date}
                  </span>
                  <span className="font-semibold text-[#1C1C19]">
                    {formatReadableDate(selectedDate, locale)}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs uppercase tracking-wider text-[#857467] font-semibold">
                    {t.booking.timeLabel}
                  </span>
                  <span className="font-mono font-bold text-[#894D0D]">
                    {selectedTime
                      ? formatTime12h(selectedTime, locale)
                      : t.booking.pickSlot}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs uppercase tracking-wider text-[#857467] font-semibold">
                    {t.booking.duration}
                  </span>
                  <span className="font-mono text-[#524439]">
                    45 {t.time.min}
                  </span>
                </div>

                <div className="pt-4 mt-4 border-t border-[#EBE8E3] flex items-center justify-between gap-2">
                  <span className="text-xs uppercase tracking-wider text-[#524439] font-bold">
                    {t.booking.total}
                  </span>
                  <span className="text-sm font-bold text-[#894D0D]">
                    {t.booking.priceAtChair}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                form="booking-form"
                disabled={submitting || !selectedTime}
                className="mt-6 w-full flex items-center justify-center gap-2 rounded-xl bg-[#1A1715] px-5 py-4 text-xs font-bold uppercase tracking-[0.1em] text-[#F4F0EB] hover:bg-[#894D0D] transition-all shadow-[0_6px_20px_-6px_rgba(26,23,21,0.35)] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  t.booking.sendingBtn
                ) : (
                  <>
                    <Check className="h-4 w-4 stroke-[2.5]" />
                    {t.booking.confirmAndPing}
                  </>
                )}
              </button>

              <p className="mt-3.5 text-center text-[11px] text-[#857467] leading-relaxed">
                {t.booking.payInStudio}
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
