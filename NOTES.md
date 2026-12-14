# Project notes

## Packages added for Steps 1 and 2

- `ejs` for server-rendered views.
- `cookie-parser` for the browser JWT cookie and CSRF token cookie.
- `express-validator` for browser form validation.
- `helmet` for common HTTP security headers.
- `express-rate-limit` for the five-attempt-per-minute login limits.

## Implementation assumptions

- Browser forms use server-rendered POST/redirect/GET flows. The existing JSON API remains mounted under `/api`.
- CSRF uses a same-site double-submit token cookie and hidden form field. Page responses are rendered with EJS's escaped interpolation by default.
- Registration remains self-service: the first account is an admin and subsequent accounts are applicants, matching the existing API behavior.
- Employee profile salary data is visible only to HR, payroll and the employee record's linked user. Admin role alone does not grant salary access.
- Steps 3 through 9 are not included in this change.
