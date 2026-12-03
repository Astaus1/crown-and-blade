import { getDb } from "./db";
import type { BarberSchedule, BarberTimeOff, TimeSlot } from "./types";

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function getDayOfWeekFromDateStr(dateStr: string): number {
  // Parse YYYY-MM-DD in local calendar without timezone shift
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

function rangesOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

interface ExistingBooking {
  barber_id: string;
  start_time: string;
  end_time: string;
}

export function getAvailableSlots(params: {
  date: string;
  serviceDurationMin: number;
  barberId?: string | null; // null or 'any' means any available barber
  stepMin?: number;
}): TimeSlot[] {
  const { date, serviceDurationMin, barberId, stepMin = 15 } = params;
  const db = getDb();
  const dayOfWeek = getDayOfWeekFromDateStr(date);

  const activeBarbers = (
    barberId && barberId !== "any"
      ? db
          .prepare("SELECT id FROM barbers WHERE id = ? AND active = 1")
          .all(barberId)
      : db.prepare("SELECT id FROM barbers WHERE active = 1").all()
  ) as { id: string }[];

  if (activeBarbers.length === 0) return [];

  const barberIds = activeBarbers.map((b) => b.id);

  // Load schedules for this day of week
  const schedulesMap = new Map<string, BarberSchedule>();
  for (const bid of barberIds) {
    const row = db
      .prepare(
        "SELECT * FROM barber_schedules WHERE barber_id = ? AND day_of_week = ?"
      )
      .get(bid, dayOfWeek) as BarberSchedule | undefined;
    if (row && row.is_working === 1) {
      schedulesMap.set(bid, row);
    }
  }

  if (schedulesMap.size === 0) return [];

  // Load time off blocks for this date
  const timeOffByBarber = new Map<string, BarberTimeOff[]>();
  const timeOffRows = db
    .prepare("SELECT * FROM barber_time_off WHERE date = ?")
    .all(date) as unknown as BarberTimeOff[];

  for (const to of timeOffRows) {
    const list = timeOffByBarber.get(to.barber_id) ?? [];
    list.push(to);
    timeOffByBarber.set(to.barber_id, list);
  }

  // Load active reservations for this date
  const bookingsRows = db
    .prepare(
      `SELECT barber_id, start_time, end_time FROM reservations
       WHERE date = ? AND status NOT IN ('cancelled', 'no_show')`
    )
    .all(date) as unknown as ExistingBooking[];

  const bookingsByBarber = new Map<string, ExistingBooking[]>();
  for (const bk of bookingsRows) {
    const list = bookingsByBarber.get(bk.barber_id) ?? [];
    list.push(bk);
    bookingsByBarber.set(bk.barber_id, list);
  }

  // Determine min start and max end across working barbers
  let minStart = 24 * 60;
  let maxEnd = 0;
  for (const sch of schedulesMap.values()) {
    minStart = Math.min(minStart, timeToMinutes(sch.start_time));
    maxEnd = Math.max(maxEnd, timeToMinutes(sch.end_time));
  }

  // Check if date is today so we don't offer slots in the past (allow 10 min buffer)
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
  const isToday = date === todayStr;
  const nowMinutes = now.getHours() * 60 + now.getMinutes() + 10;

  const slots: TimeSlot[] = [];

  for (
    let slotStart = minStart;
    slotStart + serviceDurationMin <= maxEnd;
    slotStart += stepMin
  ) {
    const slotEnd = slotStart + serviceDurationMin;

    // Skip slots already in the past if booking for today
    if (isToday && slotStart < nowMinutes) {
      continue;
    }

    const availableForBarbers: string[] = [];

    for (const [bid, sch] of schedulesMap.entries()) {
      const workStart = timeToMinutes(sch.start_time);
      const workEnd = timeToMinutes(sch.end_time);

      if (slotStart < workStart || slotEnd > workEnd) {
        continue;
      }

      // Check break overlap
      if (sch.break_start && sch.break_end) {
        const bStart = timeToMinutes(sch.break_start);
        const bEnd = timeToMinutes(sch.break_end);
        if (rangesOverlap(slotStart, slotEnd, bStart, bEnd)) {
          continue;
        }
      }

      // Check time off
      const offs = timeOffByBarber.get(bid) ?? [];
      let isBlockedByTimeOff = false;
      for (const off of offs) {
        if (!off.start_time || !off.end_time) {
          isBlockedByTimeOff = true;
          break;
        }
        const oStart = timeToMinutes(off.start_time);
        const oEnd = timeToMinutes(off.end_time);
        if (rangesOverlap(slotStart, slotEnd, oStart, oEnd)) {
          isBlockedByTimeOff = true;
          break;
        }
      }
      if (isBlockedByTimeOff) continue;

      // Check existing bookings
      const bks = bookingsByBarber.get(bid) ?? [];
      let isConflict = false;
      for (const bk of bks) {
        const bkStart = timeToMinutes(bk.start_time);
        const bkEnd = timeToMinutes(bk.end_time);
        if (rangesOverlap(slotStart, slotEnd, bkStart, bkEnd)) {
          isConflict = true;
          break;
        }
      }
      if (isConflict) continue;

      availableForBarbers.push(bid);
    }

    slots.push({
      time: minutesToTime(slotStart),
      end_time: minutesToTime(slotEnd),
      available: availableForBarbers.length > 0,
      barber_ids: availableForBarbers,
    });
  }

  return slots;
}

export function pickLeastLoadedBarber(
  candidateIds: string[],
  date: string
): string {
  if (candidateIds.length <= 1) return candidateIds[0];
  const db = getDb();
  let bestId = candidateIds[0];
  let minCount = Infinity;

  const stmt = db.prepare(
    `SELECT COUNT(*) as c FROM reservations
     WHERE barber_id = ? AND date = ? AND status NOT IN ('cancelled', 'no_show')`
  );

  for (const id of candidateIds) {
    const row = stmt.get(id, date) as { c: number };
    if (row.c < minCount) {
      minCount = row.c;
      bestId = id;
    }
  }
  return bestId;
}
