# Pet Care

**Live:** https://afonsobranco.github.io/pet-care/

Each pet's vaccines, deworming, vet visits, medication, weight and food stock in one place, with reminders before anything is due. Everything is stored on your device; Google Drive sync is optional.

- **Pets:** as many as you like. Name, species (dog, cat, rabbit, bird, other), breed, sex, neutered, birth date (age shown), microchip number, photo, insurer and policy, vet clinic with tap-to-call and a map link, notes.
- **Health records:** vaccines (name, date, next due, batch, vet), deworming (internal, external or both; product, date, interval → next due), vet visits (reason, diagnosis, cost, photos of reports or prescriptions) and medication courses (dose, schedule, end date).
- **Presets:** common vaccines and deworming per species with typical intervals (rabies, DHPPi + leptospirosis, kennel cough and leishmaniasis for dogs; feline trivalent and FeLV for cats; myxomatosis + RHD for rabbits; quarterly or monthly deworming). They only pre-fill the form and are labelled "confirm with your vet": general information, not veterinary advice.
- **Due (home):** Overdue, This week (Monday to Sunday) and Next 30 days across all pets, filterable by pet, with labels like "Due in 5 days". Tick an item to log it done: the app adds a new record and works out the next due date. Snooze by 3 days, a week or two weeks. Active medication courses are listed too.
- **Weight:** log entries and see a chart (plain SVG) with kg in Portuguese format (14,6 kg) and the change since the previous entry.
- **Food stock:** bag size, opened date and grams a day per pet → days left, run-out date and a "buy by" date (configurable lead time). "Opened a new bag" is one tap; the food also shows in the due list.
- **Reminders:** `.ics` export (all pets or one) with one event per due date and two alerts each (09:00 three days before and on the day). Overdue items are placed today. Stable UIDs, so re-importing replaces events. Optional notification when you open the app and something is overdue (at most once a day; works without it if notifications are denied).
- **Info sheet:** in Portugal, rabies vaccination is mandatory for dogs over 3 months and dogs must be microchipped and registered in SIAC (sources and date checked are in the app).
- **Backup:** JSON export with photos included, and import with a preview and a choice to merge or replace. Every delete can be undone.
- **Sync:** [Tuna Sync](https://afonsobranco.github.io/sync/) to the user's own Google Drive (`appDataFolder`), with photos stored as separate content-hashed files. The chip sits next to "All tools" in the header.
- Light and dark mode (follows the system, with a toggle), installable PWA that works offline, phone first.

## How the dates work

- Next due = date done + the interval. Month and year intervals keep the day of the month, or the month's last day when it's shorter (31 Jan + 1 month → 28/29 Feb; 29 Feb + 1 year → 28 Feb).
- A vaccine or deworming stays "open" until a later record with the same name (and kind, for deworming) is logged for that pet; older ones are history.
- Snoozing moves the due date from today, or from the due date if it hasn't arrived yet. Logging the item done clears the snooze.
- Food: days of food = bag grams ÷ grams per day (all pets on that food); runs out on opened date + that many days; buy by = run-out minus the lead time.
- Dates are the device's calendar day, so daylight-saving changes never shift a due date.

## Storage

The origin (afonsobranco.github.io) is shared with the other tools, so names are prefixed:

- `localStorage`: `pet-care-data` (pets, records, weights, food), `pet-care-theme`, `pet-care-ui` (notification setting, pet filter, last backup).
- IndexedDB database `pet-care`, store `photos` (`{ id, blob }`). Photos are compressed to JPEG, at most 1600 px (pet photos 900 px).
- When installed, the app asks for persistent storage (`navigator.storage.persist()`).

## Files

- `index.html`: markup and styles
- `core.js`: dates, due maths, food, weight chart, `.ics`, backup (no DOM, tested in Node)
- `db.js`: IndexedDB photos · `img.js`: photo compression
- `app.js`: the interface and Tuna Sync wiring
- `sw.js`, `manifest.webmanifest`, `icons/`: PWA (network first with cache fallback, scoped to `/pet-care/`, precaches `/sync/v1/tuna-sync.js` and `/sync/v1/config.js`)

## Tests

```bash
npm test                                            # core logic (Node)
cd test/e2e && node run.mjs ./cfg-pet-care.mjs      # sync data safety in headless Chrome against a fake Google Drive (Node 22)
cd test/e2e && node ui.mjs ./cfg-pet-care.mjs       # header layout sweep 320–1280 px
```

The e2e scripts expect Chrome at the default macOS path and the hub repo next to this one (`../afonsobranco.github.io/sync`, or set `SYNC_DIR`).

Part of [Tuna's Utility Tools](https://afonsobranco.github.io/).
