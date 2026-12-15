# Project notes

## Packages added for Steps 1 and 2

- `ejs` for server-rendered views.
- `cookie-parser` for the browser JWT cookie and CSRF token cookie.
- `express-validator` for browser form validation.
- `helmet` for common HTTP security headers.
- `express-rate-limit` for the five-attempt-per-minute login limits.
- `dayjs` with the UTC and timezone plugins for Kampala attendance day keys and time displays.
- Attendance defaults to Monday–Friday, 09:00 start, and a 10-minute grace period. Populate `config/attendance.js` holiday and days-off date lists for the company's calendar.

## Implementation assumptions

- Browser forms use server-rendered POST/redirect/GET flows. The existing JSON API remains mounted under `/api`.
- CSRF uses a same-site double-submit token cookie and hidden form field. Page responses are rendered with EJS's escaped interpolation by default.
- Registration remains self-service: the first account is an admin and subsequent accounts are applicants, matching the existing API behavior.
- Employee profile salary data is visible only to HR, payroll and the linked account when its role is `employee`. Admin role alone does not grant salary access.
## Steps 5 through 9 decisions

- No packages were added; automated tests use Node's built-in test runner.
- Leave defaults in config/leave.js are annual 21, sick 14, maternity 60, paternity 4, compassionate 5, and unpaid uncapped. Employers must confirm these defaults against their own approved policy.
- Recruitment CVs are URLs; there are no file uploads. Email normalization and a unique vacancy/email index prevent duplicate applications.
- Offer salary is visible to HR and to the recruiter who created the offer. Offer approval requires a different HR account.
- Offer hiring uses a unique application reference and idempotent database operations rather than requiring MongoDB transactions. Temporary passwords are generated per hire, rendered once to HR, and never written to logs.
- Payroll rates are illustrative defaults in config/payroll.js and must be verified against current URA and NSSF guidance. Absence deductions default off. Payslips are snapshots; corrections use signed adjustments in a later run.
- Assets use a partial unique index to permit one active assignment per item. Returns and exits are retained.
- Exit dates and payroll periods use Kampala calendar dates. Due-date account deactivation runs during requests and once daily while MongoDB is connected.
- Role-aware search returns only data the current role can access. Audit events have no edit/delete route; account and NSSF values are masked in the audit view.
- No new third-party packages were added for steps 5 through 9.

## Verification and reference files

- npm test runs the built-in unit and privacy/role tests.
- npm run seed creates only missing demo accounts and sample records; existing users are never modified. Generated credentials appear only in the local console at seed time.
- README.md, MANUAL_TEST_CHECKLIST.md, and docs/DATA_FLOW.md document setup, role workflows, and data flow.

- Uganda public holidays stay in the existing `config/attendance.js` calendar; there is no separate holiday collection to seed. Payroll and leave use the shared configuration.
- Interview `datetime-local` values are interpreted in `Africa/Kampala` and stored as UTC instants.
- Compensation access requires an `hr_manager` or `payroll_officer` account, or the linked account with the `employee` role. Linked admin, recruiter, manager, asset officer, or applicant accounts do not receive compensation values.
- Audit view masks long numeric identifiers in reason and metadata text to their last four digits. Audit routes expose no edit or delete action.
- `npm test` covers PAYE examples, audit masking, salary API privacy by role, profile HTML privacy, and dashboard rendering for admin, HR, line manager, and employee using mocked model reads. These checks do not exercise a live MongoDB workflow.
