import assert from "node:assert/strict";
import { test } from "node:test";
import { dashboardRange, dashboardRows, employeeAttendancePath, employeeGroups, loadPeriod, rowsForSite, totals } from "../src/lib/dashboard.ts";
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
