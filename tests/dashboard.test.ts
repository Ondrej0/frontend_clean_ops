import assert from "node:assert/strict";
import { test } from "node:test";
import { comparisonRange, continuingShifts, dashboardRange, dashboardRows, dashboardSelection, employeeAttendancePath, employeeGroups, loadPeriod, rowsForSite, siteAttendancePath, totals } from "../src/lib/dashboard.ts";
import { matchesFlagSite, type EmployeeFlag } from "../src/lib/employeeFlags.ts";
import type { Shift } from "../src/lib/shifts.ts";

test("Monday weeks and leap months use inclusive dates across boundaries", () => {
    assert.deepEqual(dashboardRange("2025-01-05", "week", 0), { fromDate: "2024-12-30", toDate: "2025-01-05" });
    assert.deepEqual(dashboardRange("2024-03-31", "month", -1), { fromDate: "2024-02-01", toDate: "2024-02-29" });
    assert.equal(dashboardRange("2026-03-29", "day", 1).fromDate, "2026-03-30");
});

const shift = {
    scheduledStart: "2026-06-01T23:00:00Z", scheduledEnd: "2026-06-02T02:00:00Z",
    actualStart: "2026-06-01T23:30:00Z", actualEnd: "2026-06-02T02:00:00Z",
    status: "COMPLETED", hourlyRate: 12, estimatedPay: 30,
} as Shift;
const rows = (...shifts: Shift[]) => dashboardRows(shifts, "2026-06-02", "2026-06-02", Date.parse("2026-06-03"));

test("only overdue clock-outs are missing, and the server deadline is inclusive", () => {
    const active: Shift = { ...shift, status: "IN_PROGRESS", actualEnd: null, clockOutDeadline: "2026-06-02T04:30:00Z" };
    const at = (delta: number) => dashboardRows([active], "2026-06-02", "2026-06-02", Date.parse(active.clockOutDeadline!) + delta);
    assert.equal(totals(at(0)).missingClockOuts, 0);
    assert.equal(totals(at(0)).problems, 0);
    assert.equal(totals(at(1)).missingClockOuts, 1);
    assert.equal(at(1)[0].problem, "Missing clock-out");
    const review = totals(rows({ ...active, requiresManagerCorrection: true }));
    assert.equal(review.missingClockOuts, 1);
    assert.equal(review.corrections, 1);
    assert.equal(review.problems, 1);
});

test("overnight work stays visible without double counting shifts after midnight in London", () => {
    const prior: Shift = { ...shift, scheduledStart: "2026-06-01T22:00:00Z", status: "IN_PROGRESS", actualEnd: null };
    const data = [prior, { ...prior, status: "COMPLETED" as const }, shift];
    assert.deepEqual(continuingShifts(data, "2026-06-02", Date.parse("2026-06-02")).map(r => r.shift), [prior]);
    assert.equal(rows(...data).length, 1);
});

test("expired clock-in windows are distinct from confirmed absences", () => {
    const waiting = rows({ ...shift, status: "SCHEDULED", actualStart: null, actualEnd: null, clockInDeadline: "2026-06-02T04:00:00Z" });
    assert.equal(waiting[0].problem, "Clock-in window closed");
    assert.equal(totals(waiting).missed, 0);
    assert.equal(totals(waiting).attendance, null);
});

test("an open flag can match a site by either shift, with an explicit site taking precedence", () => {
    const flag = { firstShiftId: "a", secondShiftId: "b", siteId: null } as EmployeeFlag;
    for (const id of ["a", "b"]) assert.equal(matchesFlagSite(flag, "office", new Set([id])), true);
    assert.equal(matchesFlagSite(flag, "office", new Set(["c"])), false);
    assert.equal(matchesFlagSite({ ...flag, siteId: "other" }, "office", new Set(["b"])), false);
    assert.equal(matchesFlagSite(flag, ""), true);
});

test("invalid attendance and provisional rates cannot inflate confirmed pay", () => {
    const result = totals(rows({ ...shift, provisionalRate: true }, { ...shift, actualEnd: shift.actualStart },
        { ...shift, actualEnd: shift.scheduledStart }, { ...shift, actualStart: null }));
    assert.equal(result.missing, 1);
    assert.equal(result.pending, 3);
    assert.equal(result.problems, 3);
    assert.equal(result.worked, 2.5);
    assert.equal(result.pay, 0);
});

test("payroll uses elapsed seconds over clock changes and flags ambiguous attendance", () => {
    function summary(start: string, end: string) {
        return totals(dashboardRows([{ ...shift, scheduledStart: start, actualStart: start, actualEnd: end, scheduledEnd: end,
            estimatedPay: 36 }], "2026-01-01", "2026-12-31", 0));
    }
    assert.equal(summary("2026-03-29T00:00:00Z", "2026-03-29T03:00:00+01:00").pay, 24);
    assert.equal(summary("2026-10-25T00:00:00+01:00", "2026-10-25T03:00:00Z").pay, 48);
    assert.equal(summary("2026-10-25T01:00:00+01:00", "2026-10-25T03:00:00Z").pending, 1);
});

test("period comparisons clip to the previous month and future dates have no baseline", () => {
    const range = dashboardRange("2024-03-31", "month", 0);
    assert.deepEqual(comparisonRange(range, "month", "2024-03-31"), { fromDate: "2024-02-01", toDate: "2024-02-29" });
    assert.equal(comparisonRange(range, "month", "2024-03-05")?.toDate, "2024-02-05");
    assert.equal(comparisonRange(range, "month", "2024-02-01"), undefined);
    assert.equal(comparisonRange(range, "month", "2024-04-01")?.toDate, "2024-02-29");
});

test("restored selections keep dates across years and ignore invalid query dates", () => {
    const params = new URLSearchParams("period=week&date=2026-01-01");
    assert.equal(dashboardSelection(params, "2026-06-01").range.fromDate, "2025-12-29");
    params.set("date", "2026-02-30");
    assert.equal(dashboardSelection(params, "2026-06-01").anchor, "2026-06-01");
    const path = siteAttendancePath("site/a", "user & one", "week", "2025-12-29");
    const url = new URL(path, "https://example.org");
    assert.equal(url.pathname, "/manager/sites/site%2Fa/attendance");
    assert.equal(url.searchParams.get("employeeId"), "user & one");
    assert.equal(url.searchParams.get("date"), "2025-12-29");
});

test("site breakdown keeps same-name employees separate and groups their shifts by ID", () => {
    const employee = { id: "one", firstName: "Alex", lastName: "Smith" };
    const groups = employeeGroups(rows(
        { ...shift, employee },
        { ...shift, employee, actualStart: null, actualEnd: null, status: "NO_SHOW" },
        { ...shift, employee: { ...employee, id: "two" }, actualStart: shift.scheduledStart },
        { ...shift, employee, status: "CANCELLED" },
    ));
    assert.equal(groups.size, 2);
    const first = totals(groups.get("one")!);
    assert.equal(first.attendance, 50);
    assert.equal(first.late, 1);
    assert.equal(first.missed, 1);
    assert.equal(first.variance, -3.5);
    assert.equal(totals(groups.get("two")!).variance, 0);
});

test("employee drill-down preserves the site and exact period even across a year boundary", () => {
    const link = new URL(employeeAttendancePath("a/b", "site & office", "week", "2025-12-29"), "https://example.org");
    assert.equal(link.pathname, "/manager/employees/a%2Fb/attendance");
    assert.deepEqual(Object.fromEntries(link.searchParams), { siteId: "site & office", period: "week", date: "2025-12-29" });
});

test("London start date determines inclusion and cancelled shifts are excluded", () => {
    const summary = totals(rows(shift, { ...shift, status: "CANCELLED" },
        { ...shift, scheduledStart: "2026-06-01T22:00:00Z" }));
    assert.equal(summary.planned, 3);
    assert.equal(summary.worked, 2.5);
    assert.equal(summary.pay, 30);
    assert.equal(summary.late, 1);
});

test("attendance excludes unstarted shifts and identifies overdue clock-ins", () => {
    const absent = { ...shift, actualStart: null, actualEnd: null };
    const summary = totals(rows(shift, { ...absent, status: "NO_SHOW" }, { ...absent, status: "SCHEDULED" }));
    assert.equal(summary.attendance, 50);
    assert.equal(summary.problems, 2);
    assert.equal(totals([]).attendance, null);
});

test("pending corrections are excluded and missing pay is reported", () => {
    const summary = totals(rows({ ...shift, requiresManagerCorrection: true }, { ...shift, estimatedPay: null }));
    assert.equal(summary.worked, 2.5);
    assert.equal(summary.pending, 1);
    assert.equal(summary.missing, 1);
    assert.equal(summary.pay, 0);
});

test("mid-month variance compares 78 worked hours with 80 due, keeping the full 160h schedule", () => {
    const shifts = Array.from({ length: 20 }, (_, index): Shift => {
        const date = "2026-06-" + String(index + 1).padStart(2, "0");
        const scheduledStart = date + "T08:00:00Z";
        const scheduledEnd = date + "T16:00:00Z";
        return {
            ...shift, scheduledStart, scheduledEnd, status: index < 10 ? "COMPLETED" : "SCHEDULED",
            actualStart: index < 10 ? scheduledStart : null,
            actualEnd: index === 0 ? date + "T14:00:00Z" : index < 10 ? scheduledEnd : null,
        };
    });
    const summary = totals(dashboardRows(shifts, "2026-06-01", "2026-06-30", Date.parse("2026-06-11T05:00:00Z")));
    assert.equal(summary.planned, 160);
    assert.equal(summary.scheduledToDate, 80);
    assert.equal(summary.worked, 78);
    assert.equal(summary.variance, -2);
});

test("only settled shifts affect variance, with zero worked hours for a confirmed no-show", () => {
    const absent = { ...shift, actualStart: null, actualEnd: null };
    const unsettled = rows(
        { ...shift, status: "IN_PROGRESS", actualEnd: null },
        { ...absent, status: "SCHEDULED" },
        { ...shift, requiresManagerCorrection: true },
        { ...shift, attendanceException: { status: "OPEN", message: "Check times" } },
        { ...shift, actualEnd: null },
        { ...shift, status: "CANCELLED" },
    );
    const summary = totals(unsettled);
    assert.equal(summary.planned, 15);
    assert.equal(summary.scheduledToDate, 0);
    assert.equal(summary.worked, 0);
    assert.equal(summary.variance, null);
    const missed = totals([...unsettled, ...rows({ ...absent, status: "NO_SHOW" })]);
    assert.equal(missed.scheduledToDate, 3);
    assert.equal(missed.variance, -3);
    assert.equal(totals(rows({ ...shift, actualStart: shift.scheduledStart })).variance, 0);
    assert.equal(totals(rows({ ...shift, actualEnd: "2026-06-02T03:00:00Z" })).variance, 0.5);
});

test("an employee period loads once across sites and filtering back to all restores the totals", async context => {
    const sites = [{ id: "a" }, { id: "b" }];
    const range = dashboardRange("2026-06-02", "month", 0);
    const shifts = sites.map((site, index) => ({ ...shift, site, actualStart: index ? shift.scheduledStart : shift.actualStart }));
    const requests: URLSearchParams[] = [];
    context.mock.method(globalThis, "fetch", async (input: string) => {
        const query = new URL(input).searchParams;
        requests.push(query);
        if (query.has("siteId") && query.has("userId")) return new Response(null, { status: 400 });
        return Response.json({ ...range, shifts: shifts.filter(s => !query.has("siteId") || query.get("siteId") === s.site.id) });
    });
    const signal = new AbortController().signal;
    const all = rows(...await loadPeriod(sites, range, signal, "employee"));
    assert.equal(totals(rowsForSite(all, "a")).variance, -0.5);
    assert.equal(totals(rowsForSite(all, "b")).variance, 0);
    assert.deepEqual(rowsForSite(all, "other"), []);
    assert.equal(totals(rowsForSite(all, "")).worked, 5.5);
    assert.equal(requests.length, 1);
    assert.deepEqual(Object.fromEntries(requests[0]), { ...range, userId: "employee" });
    assert.equal((await loadPeriod(sites, range, signal, "")).length, 2);
    assert.deepEqual(requests.slice(1).map(query => Object.fromEntries(query)), sites.map(site => ({ ...range, siteId: site.id })));
});
