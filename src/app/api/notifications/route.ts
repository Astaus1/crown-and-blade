import { NextResponse } from "next/server";
import { getDb, generateId } from "@/lib/db";
import { emitLiveEvent } from "@/lib/events";
import type { PingNotification } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const barberId = searchParams.get("barberId");
    const db = getDb();

    const rows = (
      barberId && barberId !== "all"
        ? db
            .prepare(
              `SELECT * FROM notifications
               WHERE barber_id = ? OR barber_id IS NULL
               ORDER BY created_at DESC LIMIT 40`
            )
            .all(barberId)
        : db
            .prepare(
              `SELECT * FROM notifications ORDER BY created_at DESC LIMIT 40`
            )
            .all()
    ) as unknown as PingNotification[];

    const unreadCount = rows.filter((r) => r.is_read === 0).length;
    return NextResponse.json({ notifications: rows, unreadCount });
  } catch (err) {
    console.error("GET /api/notifications error:", err);
    return NextResponse.json(
      { error: "Failed to load notifications" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { id, markAllRead } = body;
    const db = getDb();

    if (markAllRead) {
      db.prepare("UPDATE notifications SET is_read = 1").run();
    } else if (id) {
      db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ?").run(id);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PATCH /api/notifications error:", err);
    return NextResponse.json(
      { error: "Failed to update notifications" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const db = getDb();
    const id = generateId("notif");
    const now = new Date().toISOString();
    const title = body.title || "Live Ping Test • Incoming Reservation";
    const message =
      body.message ||
      "Test alert: Customer Can Aydın just booked Zero Skin Fade with Kerem Yılmaz.";

    db.prepare(
      `INSERT INTO notifications (id, type, title, message, reservation_id, barber_id, is_read, created_at)
       VALUES (?, 'new_reservation', ?, ?, NULL, NULL, 0, ?)`
    ).run(id, title, message, now);

    const notification: PingNotification = {
      id,
      type: "new_reservation",
      title,
      message,
      reservation_id: null,
      barber_id: null,
      is_read: 0,
      created_at: now,
    };

    emitLiveEvent({
      event: "ping",
      notification,
      timestamp: now,
    });

    return NextResponse.json({ notification }, { status: 201 });
  } catch (err) {
    console.error("POST /api/notifications error:", err);
    return NextResponse.json(
      { error: "Failed to send ping" },
      { status: 500 }
    );
  }
}
