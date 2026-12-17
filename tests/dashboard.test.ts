import assert from "node:assert/strict";
import { test } from "node:test";
import { dashboardRange, dashboardRows, totals } from "../src/lib/dashboard.ts";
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
