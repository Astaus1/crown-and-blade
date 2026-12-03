import { NextResponse } from "next/server";
import { getDb, generateId } from "@/lib/db";
import type { Barber, BarberSchedule, BarberTimeOff } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const barbers = db
      .prepare("SELECT * FROM barbers WHERE active = 1 ORDER BY created_at ASC")
      .all() as unknown as Barber[];

    const schedules = db
      .prepare("SELECT * FROM barber_schedules ORDER BY day_of_week ASC")
      .all() as unknown as BarberSchedule[];

    const today = new Date().toISOString().slice(0, 10);
    const timeOffs = db
      .prepare("SELECT * FROM barber_time_off WHERE date >= ? ORDER BY date ASC")
      .all(today) as unknown as BarberTimeOff[];

    const enriched = barbers.map((b) => ({
      ...b,
      schedules: schedules.filter((s) => s.barber_id === b.id),
      time_off: timeOffs.filter((t) => t.barber_id === b.id),
    }));

    return NextResponse.json({ barbers: enriched });
  } catch (err) {
    console.error("GET /api/barbers error:", err);
    return NextResponse.json({ error: "Failed to load barbers" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, title, bio, specialty, avatar_color } = body;

    if (!name || !title) {
      return NextResponse.json(
        { error: "Name and title are required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const id = generateId("barber");
    const trimmedName = String(name).trim();
    const parts = trimmedName.split(/\s+/);
    const initials = (
      (parts[0]?.[0] || "B") + (parts[1]?.[0] || parts[0]?.[1] || "R")
    ).toUpperCase();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO barbers (id, name, title, bio, specialty, avatar_color, initials, rating, reviews_count, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 5.0, 1, 1, ?)`
    ).run(
      id,
      trimmedName,
      String(title).trim(),
      bio || "Experienced barber dedicated to sharp cuts and clean grooming.",
      specialty || "Fades & Classic Cuts",
      avatar_color || "#C9A25B",
      initials,
      now
    );

    const insertSchedule = db.prepare(
      `INSERT INTO barber_schedules (barber_id, day_of_week, is_working, start_time, end_time, break_start, break_end)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    for (let day = 0; day <= 6; day++) {
      insertSchedule.run(
        id,
        day,
        day === 0 ? 0 : 1,
        "09:00",
        "19:00",
        "13:00",
        "14:00"
      );
    }

    const barber = db.prepare("SELECT * FROM barbers WHERE id = ?").get(id);
    return NextResponse.json({ barber }, { status: 201 });
  } catch (err) {
    console.error("POST /api/barbers error:", err);
    return NextResponse.json({ error: "Failed to add barber" }, { status: 500 });
  }
}
