# BcaFly — Academic Governance & Mentoring Platform

BcaFly is a React prototype for reducing administrative load in Computer Applications departments and making attendance shortages visible earlier. Phase 1 demonstrates faculty sign-in, assigned mentee cohorts, section roll-call, a configured working-day calendar, and attendance-risk indicators.

## Current implementation

- The repository currently contains a Vite/React frontend and mock data. It does **not** contain the REST API server described in earlier drafts of this README.
- The Phase 1 sign-in is a demo credential check in the browser, not production authentication. Role and roster guards improve the demo flow but are not a security boundary.
- Attendance records and the demo working-day calendar are saved in this browser's local storage. Do not enter real student information.
- Demo cohorts contain 42 mentees per faculty member. Generated roster entries are fictional.
- Attendance uses attended classes divided by classes held. Present and late count as attended. Only finalized roll-calls on dates configured as working days add a class to the totals. Red means below 75%; amber means 75% to below 80%.
- No SMS is sent when a roll-call is finalized. Counseling and other existing portal features should not be treated as confidential or production-secure without server-enforced controls.

Production use requires a backend that owns authentication, session handling, assignment authorization, attendance transactions, an authoritative institutional calendar, audit history, and protected storage.

## Technology

- React 19, TypeScript 5.8, Vite 6
- Tailwind CSS 4 and Lucide icons
- Vitest

## Run locally

Prerequisite: Node.js 18 or later.

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Faculty demo accounts

Select **Faculty** on the sign-in screen:

| Login | Demo password |
|---|---|
| `faculty1` | `student123` |
| `faculty2` | `student123` |

These are public demo credentials and must never be reused for real accounts.

## Calendar and roll-call

An administrator can add a date or mark a holiday under **Attendance Policies & Cutoff Controls**. Faculty choose a date from the configured calendar, mark each mentee present, absent, or late, and finalize once. Finalized roll-calls are locked for that section and date. The seeded dates are sample data, not an official institutional calendar.

## Checks

```bash
npm test
npm run lint
npm run build
```
