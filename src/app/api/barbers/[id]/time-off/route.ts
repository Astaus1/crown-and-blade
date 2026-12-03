import { NextResponse } from "next/server";
import { getDb, generateId } from "@/lib/db";
import { emitLiveEvent } from "@/lib/events";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const { date, start_time, end_time, reason } = body;

    if (!date) {
      return NextResponse.json({ error: "Date is required" }, { status: 400 });
    }

    const db = getDb();
    const timeOffId = generateId("off");
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO barber_time_off (id, barber_id, date, start_time, end_time, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      timeOffId,
      id,
      date,
      start_time || null,
      end_time || null,
      reason || "Blocked Time",
      now
    );

    const created = db
      .prepare("SELECT * FROM barber_time_off WHERE id = ?")
      .get(timeOffId);

    emitLiveEvent({
      event: "schedule_updated",
      barberId: id,
      timestamp: now,
    });

    return NextResponse.json({ timeOff: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/barbers/[id]/time-off error:", err);
    return NextResponse.json(
      { error: "Failed to add time off block" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const timeOffId = searchParams.get("timeOffId");

    if (!timeOffId) {
      return NextResponse.json(
        { error: "timeOffId query param is required" },
        { status: 400 }
      );
    }

    const db = getDb();
    db.prepare(
      "DELETE FROM barber_time_off WHERE id = ? AND barber_id = ?"
    ).run(timeOffId, id);

    emitLiveEvent({
      event: "schedule_updated",
      barberId: id,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /api/barbers/[id]/time-off error:", err);
    return NextResponse.json(
      { error: "Failed to delete time off block" },
      { status: 500 }
    );
  }
}
