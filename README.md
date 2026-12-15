# StaffHub HRMS

StaffHub is a server-rendered human-resources workspace for employee records, attendance, leave, recruitment, payroll, company assets, onboarding, and offboarding.

## Features by role

- **Admin:** workforce administration, user management, assets, offboarding, search, and audit log.
- **HR manager:** employee and recruitment workflows, leave oversight, offer approval, payroll approval, onboarding, and offboarding.
- **Recruiter:** vacancies, candidate pipeline, interviews, and offers they created.
- **Line manager:** direct reports, team attendance and leave approvals, department candidates, team assets, and assigned clearance.
- **Payroll officer:** payroll preparation, adjustments, payslips, and payroll clearance.
- **Asset officer:** asset register, assignments/returns, and asset clearance.
- **Employee:** own profile, attendance, leave, assets, payslips, resignation request, and assigned onboarding.
- **Applicant:** public careers, application submission, and application status lookup.

Salary and bank/NSSF details are restricted to HR, payroll, and the employee themself. Managers, recruiters, and asset officers do not receive another employee's compensation data.

## Stack

Node.js, Express, Mongoose, EJS, MongoDB, Day.js, and plain CSS/JavaScript. No external UI libraries or CDNs are used.

## Setup

Install dependencies with `npm install`. Configure these variables in your local environment; do not commit their values.

| Variable | Purpose |
| --- | --- |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret used to sign browser and API tokens |
| `PORT` | Optional HTTP port; defaults to `5000` |
| `NODE_ENV` | Set to `production` to enable secure cookies |

Start with `npm start` or `npm run dev`.

## Scripts

- `npm test` — Node's built-in test runner.
- `npm run seed` — create missing local demo users and sample records without changing existing users; newly generated passwords are printed only to the console.
- `npm start` — start the application.
- `npm run dev` — start with Nodemon.

Demo emails are `demo.admin@staffhub.local`, `demo.hr@staffhub.local`, `demo.recruiter@staffhub.local`, `demo.manager@staffhub.local`, `demo.payroll@staffhub.local`, `demo.assets@staffhub.local`, and `demo.employee@staffhub.local`. There are no committed default passwords. Run the seed script and use the one-time console output for newly created accounts.

## Folder map

- `models/` — Mongoose records and indexes.
- `routes/` — JSON APIs and server-rendered page routes.
- `views/` — EJS pages and shared shell.
- `middleware/` — API and page authentication/authorization.
- `config/` and `utils/` — policy and date/payroll calculations.
- `tests/` — automated tests.
- `docs/` — workflow and data-flow notes.

Uganda tax and contribution values in `config/payroll.js` are defaults and must be checked against current URA and NSSF rules before real payroll use. Review `NOTES.md` and `MANUAL_TEST_CHECKLIST.md` before rollout.

## Local demo accounts

The seed script uses these login emails and roles:

| Role | Login email |
| --- | --- |
| Admin | `demo.admin@staffhub.local` |
| HR manager | `demo.hr@staffhub.local` |
| Recruiter | `demo.recruiter@staffhub.local` |
| Line manager | `demo.manager@staffhub.local` |
| Payroll officer | `demo.payroll@staffhub.local` |
| Asset officer | `demo.assets@staffhub.local` |
| Employee | `demo.employee@staffhub.local` |

New demo passwords are generated only when an account is first created and printed by the seed command. Existing accounts are preserved, so the seed script cannot recover passwords for accounts that already exist.

`npm test` uses mocked model reads for role and salary privacy checks, so it does not connect to or modify MongoDB. Run live workflow checks with separate local demo accounts after `npm run seed`.
