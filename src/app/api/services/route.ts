import { NextResponse } from "next/server";
import { getDb, generateId } from "@/lib/db";
import type { Service } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const services = db
      .prepare("SELECT * FROM services WHERE active = 1 ORDER BY popular DESC, price_cents ASC")
      .all() as unknown as Service[];
    return NextResponse.json({ services });
  } catch (err) {
    console.error("GET /api/services error:", err);
    return NextResponse.json({ error: "Failed to load services" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { name, category, description, duration_min, price_cents, popular } = body;

    if (!name || !duration_min || !price_cents) {
      return NextResponse.json(
        { error: "Name, duration, and price are required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const id = generateId("svc");
    db.prepare(
      `INSERT INTO services (id, name, category, description, duration_min, price_cents, popular, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
    ).run(
      id,
      String(name).trim(),
      category || "Hair",
      description || "",
      Number(duration_min),
      Number(price_cents),
      popular ? 1 : 0
    );

    const created = db.prepare("SELECT * FROM services WHERE id = ?").get(id);
    return NextResponse.json({ service: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/services error:", err);
    return NextResponse.json({ error: "Failed to create service" }, { status: 500 });
  }
}
