import { NextResponse } from "next/server";
import { getDb, generateId } from "@/lib/db";
import { timeToMinutes, minutesToTime } from "@/lib/availability";
import { emitLiveEvent } from "@/lib/events";
import type { Reservation, Service } from "@/lib/types";

export const dynamic = "force-dynamic";

const RESERVATION_SELECT = `
  SELECT
    r.*,
    b.name AS barber_name,
    b.initials AS barber_initials,
    b.avatar_color AS barber_color,
    s.name AS service_name,
    s.duration_min AS service_duration,
    (
      SELECT COUNT(*) FROM reservations r2
      WHERE r2.customer_phone = r.customer_phone
        AND r2.status NOT IN ('cancelled', 'no_show')
    ) AS customer_visits
  FROM reservations r
  JOIN barbers b ON b.id = r.barber_id
  JOIN services s ON s.id = r.service_id
`;

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const { status, date, start_time, barber_id, notes, price_cents } = body;

    const db = getDb();
    const existing = db
      .prepare("SELECT * FROM reservations WHERE id = ?")
      .get(id) as unknown as Reservation | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: "Reservation not found" },
        { status: 404 }
      );
    }

    const nextStatus = status ?? existing.status;
    const nextDate = date ?? existing.date;
    const nextStart = start_time ?? existing.start_time;
    const nextBarber = barber_id ?? existing.barber_id;
    const nextNotes = notes !== undefined ? notes : existing.notes;
    const nextPriceCents =
      typeof price_cents === "number" && price_cents >= 0
        ? Math.round(price_cents)
        : existing.price_cents;

    let nextEnd = existing.end_time;
    if (start_time && start_time !== existing.start_time) {
      const svc = db
        .prepare("SELECT * FROM services WHERE id = ?")
        .get(existing.service_id) as unknown as Service;
      nextEnd = minutesToTime(
        timeToMinutes(start_time) + (svc?.duration_min || 45)
      );
    }

    const now = new Date().toISOString();

    db.prepare(
      `UPDATE reservations
       SET status = ?, date = ?, start_time = ?, end_time = ?, barber_id = ?, notes = ?, price_cents = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextStatus,
      nextDate,
      nextStart,
      nextEnd,
      nextBarber,
      nextNotes,
      nextPriceCents,
      now,
      id
    );

    const updated = db
      .prepare(`${RESERVATION_SELECT} WHERE r.id = ?`)
      .get(id) as unknown as Reservation;

    if (status && status !== existing.status) {
      const notifId = generateId("notif");
      const label = String(status).replace("_", " ").toUpperCase();
      db.prepare(
        `INSERT INTO notifications (id, type, title, message, reservation_id, barber_id, is_read, created_at)
         VALUES (?, 'status_change', ?, ?, ?, ?, 0, ?)`
      ).run(
        notifId,
        `Status Updated • ${updated.customer_name}`,
        `Booking ${updated.booking_code} marked as ${label}`,
        id,
        updated.barber_id,
        now
      );
    }

    emitLiveEvent({
      event: "reservation_updated",
      reservation: updated,
      barberId: updated.barber_id,
      timestamp: now,
    });

    return NextResponse.json({ reservation: updated });
  } catch (err) {
    console.error("PATCH /api/reservations/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update reservation" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();
    db.prepare("DELETE FROM reservations WHERE id = ?").run(id);
    emitLiveEvent({
      event: "reservation_updated",
      timestamp: new Date().toISOString(),
    });
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /api/reservations/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete reservation" },
      { status: 500 }
    );
  }
}
