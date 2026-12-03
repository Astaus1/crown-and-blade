import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function GET() {
  try {
    const db = getDb();
    const today = formatDate(new Date());

    const pendingRow = db
      .prepare(
        `SELECT COUNT(*) AS pending FROM reservations WHERE status = 'pending'`
      )
      .get() as { pending: number };

    const todayStats = db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status IN ('confirmed', 'in_chair') THEN 1 ELSE 0 END) AS active,
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
          SUM(CASE WHEN status NOT IN ('cancelled', 'no_show') THEN price_cents ELSE 0 END) AS expected_revenue_cents
         FROM reservations
         WHERE date = ?`
      )
      .get(today) as {
      total: number;
      active: number;
      completed: number;
      expected_revenue_cents: number | null;
    };

    const allStats = db
      .prepare(
        `SELECT
          COUNT(*) AS total_bookings,
          SUM(CASE WHEN status NOT IN ('cancelled', 'no_show') THEN price_cents ELSE 0 END) AS total_revenue_cents,
          COUNT(DISTINCT customer_phone) AS unique_customers
         FROM reservations`
      )
      .get() as {
      total_bookings: number;
      total_revenue_cents: number | null;
      unique_customers: number;
    };

    const statusBreakdown = db
      .prepare(
        `SELECT
          status,
          COUNT(*) AS count,
          COALESCE(SUM(price_cents), 0) AS revenue_cents
         FROM reservations
         GROUP BY status
         ORDER BY count DESC`
      )
      .all();

    const barberPerformance = db
      .prepare(
        `SELECT
          b.id, b.name, b.initials, b.avatar_color, b.rating,
          COUNT(r.id) AS total_bookings,
          SUM(CASE WHEN r.date = ? AND r.status NOT IN ('cancelled', 'no_show') THEN 1 ELSE 0 END) AS today_bookings,
          COALESCE(SUM(CASE WHEN r.status NOT IN ('cancelled', 'no_show') THEN r.price_cents ELSE 0 END), 0) AS revenue_cents
         FROM barbers b
         LEFT JOIN reservations r ON r.barber_id = b.id
         WHERE b.active = 1
         GROUP BY b.id
         ORDER BY total_bookings DESC`
      )
      .all(today);

    return NextResponse.json({
      today,
      todayStats: {
        total: todayStats.total || 0,
        pending: pendingRow.pending || 0,
        active: todayStats.active || 0,
        completed: todayStats.completed || 0,
        expected_revenue_cents: todayStats.expected_revenue_cents || 0,
      },
      allStats: {
        total_bookings: allStats.total_bookings || 0,
        total_revenue_cents: allStats.total_revenue_cents || 0,
        unique_customers: allStats.unique_customers || 0,
      },
      statusBreakdown,
      barberPerformance,
    });
  } catch (err) {
    console.error("GET /api/analytics error:", err);
    return NextResponse.json(
      { error: "Failed to load analytics" },
      { status: 500 }
    );
  }
}
