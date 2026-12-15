# StaffHub data flow

```mermaid
flowchart LR
  A[Vacancy] --> B[Application]
  B --> C[Interview]
  B --> D[Offer]
  D -->|HR approves, candidate acceptance recorded| E[Employee + User + Salary]
  E --> F[Onboarding checklist]
  F --> G[Attendance]
  G --> H[Leave requests and balances]
  G --> I[Payroll snapshot]
  H --> I
  I --> J[Locked payslip]
  E --> K[Exit case and clearance]
  K --> L[Archived exited employee]
  B -. audit events .-> M[Append-only AuditLog]
  D -. audit events .-> M
  I -. audit events .-> M
  K -. audit events .-> M
```

An accepted offer creates one employee account and an onboarding checklist keyed to the originating application. Onboarding owners complete their own tasks. Attendance and approved leave feed monthly payroll snapshots. HR and payroll approve and lock runs; only then can an employee view a payslip. Exit cases retain employee history and deactivate accounts after the Kampala last-working date.
