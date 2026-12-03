import { NextResponse } from "next/server";
import { getDb, generateId, generateBookingCode } from "@/lib/db";
import {
  getAvailableSlots,
  pickLeastLoadedBarber,
  timeToMinutes,
  minutesToTime,
} from "@/lib/availability";
import { emitLiveEvent } from "@/lib/events";
import type { PingNotification, Reservation } from "@/lib/types";

export const dynamic = "force-dynamic";

const RESERVATION_SELECT = `
  SELECT
    r.*,
    b.name AS barber_name,
    b.initials AS barber_initials,
    b.avatar_color AS barber_color,
    COALESCE(s.name, 'Barber Appointment') AS service_name,
    COALESCE(s.duration_min, 45) AS service_duration,
    (
      SELECT COUNT(*) FROM reservations r2
      WHERE r2.customer_phone = r.customer_phone
        AND r2.status NOT IN ('cancelled', 'no_show')
    ) AS customer_visits
  FROM reservations r
  JOIN barbers b ON b.id = r.barber_id
  LEFT JOIN services s ON s.id = r.service_id
`;

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date");
    const barberId = searchParams.get("barberId");
    const status = searchParams.get("status");
    const search = searchParams.get("search");
    const code = searchParams.get("code");

    const db = getDb();
    const conditions: string[] = [];
    const args: (string | number)[] = [];

    if (code) {
      conditions.push(
        "(UPPER(r.booking_code) = UPPER(?) OR REPLACE(REPLACE(REPLACE(REPLACE(r.customer_phone, ' ', ''), '-', ''), '(', ''), ')', '') LIKE ?)"
      );
      const cleanPhone = code.replace(/[\s\-()]/g, "");
      args.push(code.trim(), `%${cleanPhone}%`);
    } else {
      if (date) {
        conditions.push("r.date = ?");
        args.push(date);
      }
      if (barberId && barberId !== "all") {
        conditions.push("r.barber_id = ?");
        args.push(barberId);
      }
      if (status && status !== "all") {
        conditions.push("r.status = ?");
        args.push(status);
      }
      if (search && search.trim()) {
        const q = `%${search.trim()}%`;
        conditions.push(
          "(r.customer_name LIKE ? OR r.customer_phone LIKE ? OR r.booking_code LIKE ? OR b.name LIKE ?)"
        );
        args.push(q, q, q, q);
      }
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const sql = `${RESERVATION_SELECT} ${whereClause} ORDER BY r.date ASC, r.start_time ASC`;
    const reservations = db.prepare(sql).all(...args) as unknown as Reservation[];

    return NextResponse.json({ reservations });
  } catch (err) {
    console.error("GET /api/reservations error:", err);
    return NextResponse.json(
      { error: "Failed to load reservations" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      barber_id,
      service_id,
      customer_name,
      customer_phone,
      customer_email,
      notes,
      date,
      start_time,
      price_cents,
      duration_min = 45,
      source = "online",
    } = body;

    if (!customer_name || !customer_phone || !date || !start_time) {
      return NextResponse.json(
        {
          error:
            "customer_name, customer_phone, date, and start_time are required",
        },
        { status: 400 }
      );
    }

    const db = getDb();

    // Ensure a valid fallback service_id for FK constraint
    let resolvedServiceId = service_id;
    if (!resolvedServiceId) {
      const firstSvc = db
        .prepare("SELECT id FROM services LIMIT 1")
        .get() as { id: string } | undefined;
      resolvedServiceId = firstSvc?.id || "svc_signature_cut";
    }

    const durationMin =
      Number.isFinite(Number(duration_min)) && Number(duration_min) > 0
        ? Number(duration_min)
        : 45;

    // Validate availability (unless walk-in override with explicit barber)
    const slots = getAvailableSlots({
      date,
      serviceDurationMin: durationMin,
      barberId: barber_id || "any",
      stepMin: 15,
    });

    const matchingSlot = slots.find(
      (s) => s.time === start_time && s.available
    );

    let assignedBarberId = barber_id;

    if (!matchingSlot) {
      if (source !== "walk_in" || !barber_id || barber_id === "any") {
        return NextResponse.json(
          {
            error:
              "This time slot is no longer available. Please select another time.",
          },
          { status: 409 }
        );
      }
    } else {
      if (!assignedBarberId || assignedBarberId === "any") {
        assignedBarberId = pickLeastLoadedBarber(matchingSlot.barber_ids, date);
      }
    }

    const endTime = minutesToTime(timeToMinutes(start_time) + durationMin);
    const id = generateId("res");

    let bookingCode = generateBookingCode();
    for (let i = 0; i < 5; i++) {
      const exists = db
        .prepare("SELECT id FROM reservations WHERE booking_code = ?")
        .get(bookingCode);
      if (!exists) break;
      bookingCode = generateBookingCode();
    }

    const now = new Date().toISOString();
    const initialStatus = source === "walk_in" ? "confirmed" : "pending";
    // Price starts at 0 TL (barber chooses price at the chair) unless explicitly provided
    const resolvedPriceCents =
      typeof price_cents === "number" && price_cents >= 0
        ? Math.round(price_cents)
        : 0;

    db.prepare(
      `INSERT INTO reservations (
        id, booking_code, barber_id, service_id, customer_name, customer_phone,
        customer_email, notes, date, start_time, end_time, price_cents, status,
        source, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      bookingCode,
      assignedBarberId,
      resolvedServiceId,
      String(customer_name).trim(),
      String(customer_phone).trim(),
      customer_email ? String(customer_email).trim() : "",
      notes ? String(notes).trim() : "",
      date,
      start_time,
      endTime,
      resolvedPriceCents,
      initialStatus,
      source,
      now,
      now
    );

    const created = db
      .prepare(`${RESERVATION_SELECT} WHERE r.id = ?`)
      .get(id) as unknown as Reservation;

    const notifId = generateId("notif");
    const notifTitle =
      source === "walk_in"
        ? `Walk-In Added • ${created.customer_name}`
        : `Incoming Reservation • ${created.customer_name}`;
    const notifMessage = `${created.barber_name} • ${created.date} ${created.start_time} (${created.booking_code})`;

    db.prepare(
      `INSERT INTO notifications (id, type, title, message, reservation_id, barber_id, is_read, created_at)
       VALUES (?, 'new_reservation', ?, ?, ?, ?, 0, ?)`
    ).run(notifId, notifTitle, notifMessage, id, assignedBarberId, now);

    const notification: PingNotification = {
      id: notifId,
      type: "new_reservation",
      title: notifTitle,
      message: notifMessage,
      reservation_id: id,
      barber_id: assignedBarberId,
      is_read: 0,
      created_at: now,
      reservation: created,
    };

    emitLiveEvent({
      event: "reservation_created",
      notification,
      reservation: created,
      barberId: assignedBarberId,
      timestamp: now,
    });

    return NextResponse.json(
      { reservation: created, notification },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/reservations error:", err);
    return NextResponse.json(
      { error: "Failed to create reservation" },
      { status: 500 }
    );
  }
}
