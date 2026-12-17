# Payroll exports

Open **Payroll** as a manager. The page starts with the previous complete month in London time. Pick the employee hours, weekly site breakdown or shift details preset. Choose employees and sites to narrow the report. Empty selections include everyone and every site in the company, including historical records for inactive employees.

**Customise columns** lets you change headers, select fields, drag columns or move them with the arrow buttons. The preview refreshes after a change. It shows up to 50 rows and the first 50 affected shifts. Downloads contain every matching report row. Excel uses editable number, date and text cells. CSV uses UTF-8, commas and ISO dates. Potential formulas in CSV text receive a leading apostrophe that also appears in the preview. Use Excel to preserve the original literal text.

**Save as template** shares the settings with other managers in the same tenant. Dates stay separate. Load a template to rename or update it, save a copy or delete it. Reset reloads the selected preset or saved template. Review unavailable filters before exporting.

## Reading a report

- Dates are inclusive. A shift belongs to its scheduled start date in Europe/London. Weeks run Monday to Sunday. Period bounds are clipped to your selected dates.
- Scheduled hours reflect saved shift occurrences. CleanOps currently generates five weeks of occurrences per schedule rule on assignment or edit. Check schedule coverage before relying on expected hours. The report cannot reconstruct missing shifts or a payroll provider's contractual baseline.
- Removed and cancelled shifts are excluded. Schedule-linked overrides, including handovers and corrections, count as recurring. Standalone shifts count as one-off. Choose Shift origin in a per-shift report to see the original distinction.
- Reports use the current corrected worker and times, with employee and site names from their current records. IDs are CleanOps UUIDs. Distinct IDs stay separate even if names match.
- Total worked hours include recurring and one-off attendance once. Only completed shifts with valid clock times and no open attendance exception count towards confirmed hours and completed counts. No-shows, pending reviews and incomplete records appear in warnings. A shift without confirmed attendance has no worked duration. In a mixed group, totals include the confirmed portion only. Differences and estimates for affected groups stay blank when attendance is incomplete. Select the exception count columns or use Shift details to identify gaps.
- Durations use elapsed seconds, rounded to two decimal hours after summing. Rounded displayed components can differ from the rounded total by 0.01 hours. Ambiguous or nonexistent clock times around a UK clock change are flagged. The older shift detail estimate uses local wall-clock differences, so it may differ over a clock change.
- Hours difference is confirmed worked time minus scheduled time across the filtered shifts. Recurring hours difference uses only shifts linked to a schedule. One-off hours are not an overtime calculation.
- The optional estimated pay field multiplies confirmed time by the recorded site rate at clock-in and sums estimates rounded to pennies per shift. A missing snapshot leaves the affected estimate blank. No fallback to a current site or employee rate is applied. Verify that the recorded site rate is appropriate before using estimates.

## Running and checking the feature

Deploy both projects. Spring Boot runs Flyway V11 on startup to create the template table and the shift date index. The frontend uses the existing cookie session and CSRF transport. All payroll routes under `/api/payroll` require a manager. A changed report requires a fresh preview before download. No payroll file is stored by the application.

Requests are bounded to 366 dates, 500 selected IDs per filter, 50,000 shifts and 200,000 output data cells. Reduce the range or filter by employee or site if a report exceeds these limits. The preview and export use the same synchronous report service. Check memory and execution time with representative tenant data before increasing these bounds.

Run `npm test` and `npm run build` in the frontend. In the sibling backend run `.\gradlew.bat test`. The payroll tests exercise Spring Security, H2 queries, grouping, templates, and both file formats. Verify the import layout and matching employee identifiers with the intended payroll provider before using the file for an import.
