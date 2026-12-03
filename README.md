# Crown & Blade Atelier — Barbershop Booking & Studio Management

A full-stack barbershop reservation and studio management web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **SQLite (`node:sqlite`)**, featuring the **Atelier Travertine & Bronze** editorial design system.

## Features

- **Customer Booking (`/`)**: Browse services and master barbers, inspect live available time slots, and book appointments with instant confirmation codes (`CB-XXXX`).
- **Barber Portal (`/barber`)**: Manage daily appointments, update weekly working schedules, and configure time-off blocks.
- **Owner Dashboard (`/owner`)**: Revenue and booking analytics, service & barber management, and studio overview.
- **Real-Time Reservation Pings**: Server-Sent Events (`/api/events`) with audio notifications and live toast alerts when new bookings arrive.
- **Bilingual UI (TR / EN)**: Instant Turkish and English language switching across all views.
- **Zero-Config Local Database**: Uses Node.js built-in `node:sqlite` (`DatabaseSync`) with automatic schema creation and seed data on first run.

## Tech Stack

- **Framework**: Next.js 16 (App Router) + React 19
- **Language**: TypeScript
- **Styling**: Tailwind CSS 4 + Lucide Icons
- **Typography**: Bodoni Moda, Hanken Grotesk, JetBrains Mono
- **Database**: SQLite via `node:sqlite`

## Local Development

> Requires Node.js 22+ (for built-in `node:sqlite`).

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. The SQLite database is automatically created in `data/barbershop.db` on first request.
