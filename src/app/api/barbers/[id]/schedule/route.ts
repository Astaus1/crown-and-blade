import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { emitLiveEvent } from "@/lib/events";
import type { BarberSchedule, BarberTimeOff } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();

    const schedules = db
      .prepare(
        "SELECT * FROM barber_schedules WHERE barber_id = ? ORDER BY day_of_week ASC"
      )
      .all(id) as unknown as BarberSchedule[];

    const timeOff = db
      .prepare(
        "SELECT * FROM barber_time_off WHERE barber_id = ? ORDER BY date ASC, start_time ASC"
      )
      .all(id) as unknown as BarberTimeOff[];

    return NextResponse.json({ schedules, timeOff });
  } catch (err) {
    console.error("GET /api/barbers/[id]/schedule error:", err);
    return NextResponse.json(
      { error: "Failed to load barber schedule" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const { schedules } = body as {
      schedules: Array<{
        day_of_week: number;
        is_working: number | boolean;
        start_time: string;
        end_time: string;
        break_start: string | null;
        break_end: string | null;
      }>;
    };

    if (!Array.isArray(schedules) || schedules.length === 0) {
      return NextResponse.json(
        { error: "Schedules array is required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const upsert = db.prepare(`
      INSERT INTO barber_schedules (barber_id, day_of_week, is_working, start_time, end_time, break_start, break_end)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(barber_id, day_of_week) DO UPDATE SET
        is_working = excluded.is_working,
        start_time = excluded.start_time,
        end_time = excluded.end_time,
        break_start = excluded.break_start,
        break_end = excluded.break_end
    `);

    for (const s of schedules) {
      upsert.run(
        id,
        Number(s.day_of_week),
        s.is_working ? 1 : 0,
        s.start_time || "09:00",
        s.end_time || "19:00",
        s.break_start || null,
        s.break_end || null
      );
    }

    const updated = db
      .prepare(
        "SELECT * FROM barber_schedules WHERE barber_id = ? ORDER BY day_of_week ASC"
      )
      .all(id);

    emitLiveEvent({
      event: "schedule_updated",
      barberId: id,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({ schedules: updated });
  } catch (err) {
    console.error("PUT /api/barbers/[id]/schedule error:", err);
    return NextResponse.json(
      { error: "Failed to update barber schedule" },
      { status: 500 }
    );
  }
}
