# ShiftRest

## URL: https://shiftrest-rho.vercel.app/

Sleep, light and caffeine planning for people who work nights, early starts or rotating shifts.

Enter your shift times, commute and how much sleep you need. ShiftRest builds a 24-hour plan on a dial: when to sleep, when a pre-shift nap helps, when caffeine is still fine, and when to seek or avoid bright light. A second tool shows how to move your bedtime gradually when you switch onto a new schedule.

## Why it exists

Shift workers (nurses, drivers, factory and security staff, pilots, call-centre agents) make up a large share of the workforce worldwide, and most sleep advice is written for people who work 9 to 5. This turns the common guidance into a plan that fits an actual rota.

## How the plan works

- **Shift type** is detected from how much of the shift falls in the biological night (23:00 to 06:00).
- **Night shifts**: core sleep starts soon after you get home, and a short nap fills the gap before you leave if the day is too short for full sleep.
- **Day and early shifts**: sleep is planned backwards from the time you must wake, allowing for commute and getting ready.
- **Late shifts**: sleep starts after you get home.
- **Caffeine** is allowed from an hour after waking until six hours before bed.
- **Light**: bright light early in your "day" to anchor your body clock, dim light in the two hours before sleep, and sunglasses on the way home after a night shift.
- **Switching schedules**: bedtime moves up to 90 minutes a day later, or up to 60 minutes a day earlier, since delaying is easier for the body clock than advancing.

All of the logic lives in `src/plan.ts` and is covered by tests in `src/plan.test.ts`.

## Limits

General wellness guidance, not medical advice. It does not replace advice from a doctor, and it should not be used to decide whether you are safe to drive or operate machinery.

## Stack

React, TypeScript and Vite. No backend, no tracking. Settings are kept in `localStorage`.

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests for the core logic
npm run build      # type-check and production build
```

## Deploy to Vercel

Push this folder to its own GitHub repository, then import it at [vercel.com/new](https://vercel.com/new). Vercel detects Vite automatically (build command `npm run build`, output directory `dist`), so no configuration is needed.

## Licence

MIT
