import type { Reservation, ReservationStatus } from "./types";
import { INTL_LOCALE, TRANSLATIONS, type Locale } from "./i18n";

export function formatPrice(cents: number): string {
  const amount = cents / 100;
  const formatted = Number.isInteger(amount)
    ? amount.toLocaleString("tr-TR")
    : amount.toLocaleString("tr-TR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
  return `${formatted} TL`;
}

export function getTodayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatReadableDate(
  dateStr: string,
  locale: Locale = "en"
): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(INTL_LOCALE[locale], {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatTime12h(hhmm: string, locale: Locale = "en"): string {
  if (locale === "tr" || locale === "de") {
    return hhmm;
  }
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${ampm}`;
}

export function formatRelativeTime(
  isoStr: string,
  locale: Locale = "en"
): string {
  const tm = TRANSLATIONS[locale].time;
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(isoStr).getTime()) / 1000)
  );
  if (diffSec < 10) return tm.justNow;
  if (diffSec < 60) return tm.secAgo.replace("{n}", String(diffSec));
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return tm.minAgo.replace("{n}", String(diffMin));
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return tm.hrAgo.replace("{n}", String(diffHr));
  return tm.dayAgo.replace("{n}", String(Math.floor(diffHr / 24)));
}

export const STATUS_META: Record<
  ReservationStatus,
  { label: string; bg: string; text: string; dot: string; border: string }
> = {
  pending: {
    label: "Pending",
    bg: "bg-amber-500/15",
    text: "text-amber-800",
    dot: "bg-amber-600",
    border: "border-amber-500/35",
  },
  confirmed: {
    label: "Confirmed",
    bg: "bg-emerald-500/12",
    text: "text-emerald-800",
    dot: "bg-emerald-600",
    border: "border-emerald-600/30",
  },
  in_chair: {
    label: "In Chair",
    bg: "bg-[#894D0D]",
    text: "text-white",
    dot: "bg-[#FFDCC2]",
    border: "border-[#894D0D]",
  },
  completed: {
    label: "Completed",
    bg: "bg-[#E6E2DD]",
    text: "text-[#524439]",
    dot: "bg-[#857467]",
    border: "border-[#D8C3B4]",
  },
  cancelled: {
    label: "Cancelled",
    bg: "bg-[#FFDAD6]",
    text: "text-[#93000A]",
    dot: "bg-[#BA1A1A]",
    border: "border-[#BA1A1A]/30",
  },
  no_show: {
    label: "No-Show",
    bg: "bg-[#E9E1DD]",
    text: "text-[#686361]",
    dot: "bg-[#686361]",
    border: "border-[#CCC5C1]",
  },
};

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function downloadCalendarInvite(reservation: Reservation): void {
  const dateCompact = reservation.date.replace(/-/g, "");
  const startCompact = reservation.start_time.replace(":", "") + "00";
  const endCompact = reservation.end_time.replace(":", "") + "00";

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Crown & Blade Atelier//Barber Booking//EN",
    "BEGIN:VEVENT",
    `UID:${reservation.id}@crownandblade.local`,
    `DTSTART:${dateCompact}T${startCompact}`,
    `DTEND:${dateCompact}T${endCompact}`,
    `SUMMARY:Crown & Blade Atelier — ${reservation.barber_name || "Barber Appointment"}`,
    `DESCRIPTION:Barber: ${reservation.barber_name || "Assigned Barber"}\\nBooking Code: ${reservation.booking_code}\\nNotes: ${reservation.notes || "None"}`,
    "LOCATION:Crown & Blade Atelier, Abdi İpekçi Cad. No: 42, Nişantaşı",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `crown-and-blade-${reservation.booking_code}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
