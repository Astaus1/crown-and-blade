import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getAvailableSlots } from "@/lib/availability";
import type { Service } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date");
    const serviceId = searchParams.get("serviceId");
    const barberId = searchParams.get("barberId") || "any";
    const durationParam = Number(searchParams.get("duration") || 45);

    if (!date) {
      return NextResponse.json(
        { error: "date is required" },
        { status: 400 }
      );
    }

    let durationMin = Number.isFinite(durationParam) && durationParam > 0 ? durationParam : 45;

    if (serviceId) {
      const db = getDb();
      const service = db
        .prepare("SELECT * FROM services WHERE id = ?")
        .get(serviceId) as unknown as Service | undefined;
      if (service) {
        durationMin = service.duration_min;
      }
    }

    const slots = getAvailableSlots({
      date,
      serviceDurationMin: durationMin,
      barberId,
      stepMin: 15,
    });

    return NextResponse.json({
      date,
      durationMin,
      barberId,
      slots,
    });
  } catch (err) {
    console.error("GET /api/availability error:", err);
    return NextResponse.json(
      { error: "Failed to calculate availability" },
      { status: 500 }
    );
  }
}
