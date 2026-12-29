# YardCheck

Mobile-first plant maintenance, pre-start checks, LOLER/PUWER compliance and job costing for UK and Scottish plant hire yards.

Seeded with the KPH Plant Hire Fife fleet: plant machines KPH-01 to KPH-08, vans KPH-V01 and KPH-V02, lorries KPH-L01 and KPH-L02, four driver profiles, UK plant check items, and Van / DVSA lorry walkaround sheets.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The SQLite database is created at `data/yardcheck.db` on first boot and seeded automatically. Uploaded defect photos are stored in `data/uploads`.

Local development generates a session secret and login credentials when the production env vars are unset, and prints those local-only values to the server console. Do not reuse them in production.

Production:

```bash
npm run build
npm start
```

`npm start` binds to `0.0.0.0` and `process.env.PORT`, defaulting to `3000`.

## Render Web Service

- Runtime: Node
- Build command: `npm ci && npm run build`
- Start command: `npm start`
- Environment: Render sets `PORT` automatically. Production also requires `SESSION_SECRET`, `YARDCHECK_OFFICE_PASSWORD`, and `YARDCHECK_DRIVER_PINS`. If any of those are missing, logins and sessions fail closed.

## Core routes

- `/` owner dashboard
- `/operator` Operator Mode for phone / home-screen testing
- `/check` pre-start check sheet
- `/check/KPH-01` QR deep link for a cab sticker
- `/drivers` driver profiles and machine assignments
- `/fleet` fleet register and printable QR stickers
- `/defects` open red defects and orange watchlist
- `/compliance` LOLER, PUWER, MOT, PMI and service alerts
- `/costing` job hours and repair costs
- `/pricing` £79 a month per company, flat, with a 30-day free trial

## Add to Home Screen

YardCheck is a PWA. On iPhone Safari use Share → Add to Home Screen. On Android Chrome use Install app / Add to Home screen. The home-screen icon opens Operator Mode in standalone display.

## Persistence

Every submitted check, uploaded photo, machine edit, driver assignment, resolved defect and job cost is stored in SQLite and survives reloads.
