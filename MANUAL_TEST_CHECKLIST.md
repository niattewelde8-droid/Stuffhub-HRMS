# Manual test checklist

Use separate demo accounts created by `npm run seed`; the script prints generated passwords only when it creates an account.

## Public and applicant

- Open `/careers`, inspect published and expired roles, submit an application, and confirm the reference code.
- Try the same email twice for one vacancy; verify the duplicate notice.
- Look up status with correct and incorrect email/reference combinations.

## Attendance and leave

- As an employee, check in and out on a working day, then confirm duplicate check-in, non-working day, and public holiday rules.
- Submit annual, sick, unpaid, and other configured leave requests; verify the live working-day count excludes weekends and configured holidays.
- Verify overlapping requests, zero-day requests, and requests over the available balance are rejected.
- As a line manager, approve or reject only direct reports' requests; rejection requires a comment and self-approval is blocked.
- Verify long leave requests require the separate HR approval and approved leave appears as on leave in attendance and dashboard views.
- As HR, review the leave overview and balances without salary data.

## Recruiter and HR

- Create, publish, and close a vacancy; progress a candidate through shortlist, interview, offer, and hire.
- Record an interview time and score. Confirm offer salary is visible only to HR and its creator.
- Have a different HR account approve the offer; verify self-approval is rejected.
- Verify the temporary password appears once, then first login redirects to change password.
- Complete onboarding tasks under HR, asset, manager, and payroll roles; employee becomes active only after all tasks.

## Payroll officer and HR

- Run `npm test`; verify all PAYE examples.
- Prepare a monthly run, submit it, approve as a different HR user, and lock it.
- Verify pre-lock payslips are hidden from employees and locked snapshots cannot be edited.
- Add a documented adjustment and verify it applies to a later run.

## Asset officer, employees, and managers

- Register an asset, assign it, acknowledge it as the employee, and return it as good/damaged/lost.
- Confirm the partial active-assignment rule prevents assigning one item twice.
- Confirm a line manager sees only direct-report assets and has no write controls.

## Offboarding and audit

- Submit resignation and accept as HR; complete each clearance item using its owner role.
- Verify active assets block asset clearance, and incomplete clearance/final pay blocks closeout.
- Confirm due-date account deactivation is idempotent and exited staff are excluded from active lists but searchable in the exited archive.
- Review `/admin/audit` and confirm bank/account identifiers are masked to their last four digits.

## Privacy and responsive checks

- Use line manager, recruiter, asset officer, and applicant accounts to probe employee and payroll pages and `/api/employees/:id/salary` for another person; salary, bank, and NSSF values must not be returned.
- Check the 360px mobile width and desktop width for login, dashboard, employee list/profile, careers, payroll, assets, and offboarding.

Automated checks use mocked model reads and do not seed or alter the database. Complete this live checklist with isolated demo accounts before rollout.

- Open the dashboard as admin, hr_manager, line_manager, and employee; verify team and company totals match each role's scope.
- Verify a linked applicant account cannot access compensation even if it has an employee record; only HR, payroll, and the employee role can see compensation.
- On the asset register, combine text search with each status chip and verify rows update together.
- As admin, change a user's role, link one user to one employee, and activate/deactivate an account at `/admin/users`.
- Confirm CSP/security headers from Helmet and the login limit after repeated failed attempts.
