import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

declare global {
  var __barberDb: DatabaseSync | undefined;
}

function getTodayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export function generateBookingCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `CB-${num}`;
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS barbers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      title TEXT NOT NULL,
      bio TEXT NOT NULL,
      specialty TEXT NOT NULL,
      avatar_color TEXT NOT NULL,
      initials TEXT NOT NULL,
      rating REAL NOT NULL DEFAULT 4.9,
      reviews_count INTEGER NOT NULL DEFAULT 100,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      duration_min INTEGER NOT NULL,
      price_cents INTEGER NOT NULL,
      popular INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS barber_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barber_id TEXT NOT NULL REFERENCES barbers(id) ON DELETE CASCADE,
      day_of_week INTEGER NOT NULL,
      is_working INTEGER NOT NULL DEFAULT 1,
      start_time TEXT NOT NULL DEFAULT '09:00',
      end_time TEXT NOT NULL DEFAULT '19:00',
      break_start TEXT,
      break_end TEXT,
      UNIQUE(barber_id, day_of_week)
    );

    CREATE TABLE IF NOT EXISTS barber_time_off (
      id TEXT PRIMARY KEY,
      barber_id TEXT NOT NULL REFERENCES barbers(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      start_time TEXT,
      end_time TEXT,
      reason TEXT NOT NULL DEFAULT 'Time Off',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id TEXT PRIMARY KEY,
      booking_code TEXT NOT NULL UNIQUE,
      barber_id TEXT NOT NULL REFERENCES barbers(id),
      service_id TEXT NOT NULL REFERENCES services(id),
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      price_cents INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      source TEXT NOT NULL DEFAULT 'online',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      reservation_id TEXT,
      barber_id TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_reservations_date ON reservations(date);
    CREATE INDEX IF NOT EXISTS idx_reservations_barber_date ON reservations(barber_id, date);
    CREATE INDEX IF NOT EXISTS idx_reservations_phone ON reservations(customer_phone);
    CREATE INDEX IF NOT EXISTS idx_time_off_barber_date ON barber_time_off(barber_id, date);
  `);
}

function seedIfEmpty(db: DatabaseSync): void {
  const countRow = db.prepare("SELECT COUNT(*) as c FROM barbers").get() as {
    c: number;
  };
  if (countRow.c > 0) return;

  const now = new Date().toISOString();

  const barbers = [
    {
      id: "barber_marcus",
      name: "Kerem Yılmaz",
      title: "Master Barber & Founder",
      bio: "12 years behind the chair specializing in tailored executive cuts, razor fades, and traditional straight-razor shaves.",
      specialty: "Skin Fades & Classic Cuts",
      avatar_color: "#C9A25B",
      initials: "KY",
      rating: 4.98,
      reviews_count: 342,
    },
    {
      id: "barber_dante",
      name: "Emre Demir",
      title: "Senior Beard & Fade Artist",
      bio: "Precision taper specialist with an eye for sharp lineups, textured crops, and architectural beard sculpting.",
      specialty: "Tapers & Beard Sculpting",
      avatar_color: "#6B8E78",
      initials: "ED",
      rating: 4.95,
      reviews_count: 218,
    },
    {
      id: "barber_elena",
      name: "Mert Kaya",
      title: "Creative Grooming Stylist",
      bio: "Scissor-work virtuoso blending modern editorial barbering with effortless movement and texture.",
      specialty: "Scissor Cuts & Long Styles",
      avatar_color: "#8E6B7B",
      initials: "MK",
      rating: 4.96,
      reviews_count: 189,
    },
    {
      id: "barber_tariq",
      name: "Burak Şahin",
      title: "Master Shave & Fade Specialist",
      bio: "Known for relaxing hot-towel rituals, razor-sharp fades, and meticulous attention to crown and neckline detail.",
      specialty: "Hot Towel Shaves & Fades",
      avatar_color: "#5B7FA6",
      initials: "BŞ",
      rating: 4.93,
      reviews_count: 164,
    },
  ];

  const insertBarber = db.prepare(`
    INSERT INTO barbers (id, name, title, bio, specialty, avatar_color, initials, rating, reviews_count, active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  for (const b of barbers) {
    insertBarber.run(
      b.id,
      b.name,
      b.title,
      b.bio,
      b.specialty,
      b.avatar_color,
      b.initials,
      b.rating,
      b.reviews_count,
      now
    );
  }

  const services = [
    {
      id: "svc_signature_cut",
      name: "Signature Haircut",
      category: "Hair",
      description:
        "Precision consultation, tailored scissor or fade cut, hot lather neck shave, wash, and matte finish styling.",
      duration_min: 45,
      price_cents: 50000,
      popular: 1,
    },
    {
      id: "svc_skin_fade",
      name: "Zero Skin Fade",
      category: "Hair",
      description:
        "Seamless foil fade blended into custom top styling with crisp razor detailing around the hairline.",
      duration_min: 45,
      price_cents: 55000,
      popular: 1,
    },
    {
      id: "svc_beard_sculpt",
      name: "Royal Beard Sculpt",
      category: "Beard",
      description:
        "Full beard shaping, straight-razor cheek & neck lineups, eucalyptus hot towel, and conditioning oil.",
      duration_min: 30,
      price_cents: 30000,
      popular: 0,
    },
    {
      id: "svc_crown_combo",
      name: "The Crown Combo (Cut + Beard)",
      category: "Combo",
      description:
        "Our flagship session combining the Signature Haircut or Skin Fade with the Royal Beard Sculpt & hot towel ritual.",
      duration_min: 60,
      price_cents: 75000,
      popular: 1,
    },
    {
      id: "svc_hot_shave",
      name: "Traditional Hot Towel Shave",
      category: "Beard",
      description:
        "Three-towel straight razor shave with whipped sandalwood lather, cold stone compress, and soothing balm.",
      duration_min: 30,
      price_cents: 35000,
      popular: 0,
    },
    {
      id: "svc_buzz_lineup",
      name: "Buzz Cut & Lineup",
      category: "Hair",
      description:
        "Single-guard clipper cut with tapered edges, razor lineup, and refreshing tonic finish.",
      duration_min: 30,
      price_cents: 30000,
      popular: 0,
    },
    {
      id: "svc_facial_steam",
      name: "Charcoal Detox & Scalp Ritual",
      category: "Treatment",
      description:
        "Invigorating scalp massage, steam-activated charcoal mask, and cooling eye treatment.",
      duration_min: 30,
      price_cents: 40000,
      popular: 0,
    },
  ];

  const insertService = db.prepare(`
    INSERT INTO services (id, name, category, description, duration_min, price_cents, popular, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);

  for (const s of services) {
    insertService.run(
      s.id,
      s.name,
      s.category,
      s.description,
      s.duration_min,
      s.price_cents,
      s.popular
    );
  }

  // Schedules for each barber (0=Sun ... 6=Sat)
  const insertSchedule = db.prepare(`
    INSERT INTO barber_schedules (barber_id, day_of_week, is_working, start_time, end_time, break_start, break_end)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const b of barbers) {
    for (let day = 0; day <= 6; day++) {
      // Marcus & Dante work Mon-Sat; Elena works Tue-Sun; Tariq works Mon-Fri + Sun
      let isWorking = 1;
      let start = "09:00";
      let end = "19:00";
      let breakStart: string | null = "13:00";
      let breakEnd: string | null = "14:00";

      if (b.id === "barber_marcus") {
        isWorking = day === 0 ? 0 : 1;
        if (day === 6) {
          start = "09:00";
          end = "17:00";
        }
      } else if (b.id === "barber_dante") {
        isWorking = day === 0 ? 0 : 1;
        start = "10:00";
        end = "20:00";
        breakStart = "14:00";
        breakEnd = "15:00";
      } else if (b.id === "barber_elena") {
        isWorking = day === 1 ? 0 : 1;
        start = "09:30";
        end = "18:30";
        breakStart = "13:30";
        breakEnd = "14:15";
      } else if (b.id === "barber_tariq") {
        isWorking = day === 6 ? 0 : 1;
        start = "09:00";
        end = "19:00";
        breakStart = "13:00";
        breakEnd = "13:45";
      }

      insertSchedule.run(
        b.id,
        day,
        isWorking,
        start,
        end,
        breakStart,
        breakEnd
      );
    }
  }

  // Seed sample reservations for today and tomorrow
  const today = getTodayStr(0);
  const tomorrow = getTodayStr(1);

  const sampleReservations = [
    {
      id: "res_seed_1",
      booking_code: "CB-1042",
      barber_id: "barber_marcus",
      service_id: "svc_crown_combo",
      customer_name: "Julian Mercer",
      customer_phone: "+1 (555) 234-8910",
      customer_email: "julian.m@example.com",
      notes: "Mid skin fade, keep 2 inches on top, light beard trim.",
      date: today,
      start_time: "10:00",
      end_time: "11:00",
      price_cents: 75000,
      status: "completed",
      source: "online",
    },
    {
      id: "res_seed_2",
      booking_code: "CB-2188",
      barber_id: "barber_dante",
      service_id: "svc_skin_fade",
      customer_name: "Devon Brooks",
      customer_phone: "+1 (555) 891-4421",
      customer_email: "devon@example.com",
      notes: "Low drop fade with sharp temple lineup.",
      date: today,
      start_time: "11:30",
      end_time: "12:15",
      price_cents: 55000,
      status: "in_chair",
      source: "online",
    },
    {
      id: "res_seed_3",
      booking_code: "CB-3405",
      barber_id: "barber_marcus",
      service_id: "svc_signature_cut",
      customer_name: "Arthur Pendelton",
      customer_phone: "+1 (555) 310-7742",
      customer_email: "arthur.p@example.com",
      notes: "Classic side part, scissors only.",
      date: today,
      start_time: "15:00",
      end_time: "15:45",
      price_cents: 50000,
      status: "confirmed",
      source: "online",
    },
    {
      id: "res_seed_4",
      booking_code: "CB-4912",
      barber_id: "barber_elena",
      service_id: "svc_crown_combo",
      customer_name: "Mateo Silva",
      customer_phone: "+1 (555) 602-1190",
      customer_email: "mateo.s@example.com",
      notes: "First visit — looking for textured medium crop + beard tidy.",
      date: today,
      start_time: "16:30",
      end_time: "17:30",
      price_cents: 75000,
      status: "pending",
      source: "online",
    },
    {
      id: "res_seed_5",
      booking_code: "CB-5530",
      barber_id: "barber_tariq",
      service_id: "svc_hot_shave",
      customer_name: "Liam O'Connor",
      customer_phone: "+1 (555) 774-0932",
      customer_email: "liam@example.com",
      notes: "Sensitive skin, prefers unscented balm.",
      date: today,
      start_time: "17:00",
      end_time: "17:30",
      price_cents: 35000,
      status: "confirmed",
      source: "walk_in",
    },
    {
      id: "res_seed_6",
      booking_code: "CB-6120",
      barber_id: "barber_dante",
      service_id: "svc_beard_sculpt",
      customer_name: "Noah Takahashi",
      customer_phone: "+1 (555) 443-8820",
      customer_email: "noah.t@example.com",
      notes: "Clean jawline fade into short boxed beard.",
      date: tomorrow,
      start_time: "10:30",
      end_time: "11:00",
      price_cents: 30000,
      status: "pending",
      source: "online",
    },
  ];

  const insertRes = db.prepare(`
    INSERT INTO reservations (
      id, booking_code, barber_id, service_id, customer_name, customer_phone,
      customer_email, notes, date, start_time, end_time, price_cents, status,
      source, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const r of sampleReservations) {
    insertRes.run(
      r.id,
      r.booking_code,
      r.barber_id,
      r.service_id,
      r.customer_name,
      r.customer_phone,
      r.customer_email,
      r.notes,
      r.date,
      r.start_time,
      r.end_time,
      r.price_cents,
      r.status,
      r.source,
      now,
      now
    );
  }

  // Seed initial notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (id, type, title, message, reservation_id, barber_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertNotif.run(
    "notif_seed_1",
    "new_reservation",
    "Incoming Reservation • Mateo Silva",
    `The Crown Combo with Mert Kaya today at 16:30 (Code: CB-4912)`,
    "res_seed_4",
    "barber_elena",
    0,
    now
  );

  insertNotif.run(
    "notif_seed_2",
    "new_reservation",
    "Incoming Reservation • Noah Takahashi",
    `Royal Beard Sculpt with Emre Demir tomorrow at 10:30 (Code: CB-6120)`,
    "res_seed_6",
    "barber_dante",
    0,
    now
  );
}

export function getDb(): DatabaseSync {
  if (!globalThis.__barberDb) {
    const dataDir = path.join(process.cwd(), "data");
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    const dbPath = path.join(dataDir, "barbershop.db");
    const db = new DatabaseSync(dbPath);
    initializeSchema(db);
    seedIfEmpty(db);
    globalThis.__barberDb = db;
  }
  return globalThis.__barberDb;
}
