import assert from "node:assert/strict";
import test from "node:test";
import { monthRange, monthsSince, summarizeShifts } from "../src/lib/workSummary.ts";
import type { Shift } from "../src/lib/shifts.ts";

const base = {
    id: "one", site: { id: "site", name: "Office" }, employee: { id: "person", firstName: "A", lastName: "B" },
    scheduledStart: "2026-11-04T09:00:00Z", scheduledEnd: "2026-11-04T12:00:00Z",
    actualStart: "2026-11-04T09:05:00Z", actualEnd: "2026-11-04T11:30:00Z",
    status: "COMPLETED", clockInOpensAt: "", clockInDeadline: "", clockOutDeadline: null,
    canClockIn: false, canClockOut: false, requiresManagerCorrection: false,
    origin: "ONE_OFF", managerEditable: false, hourlyRate: 20, estimatedPay: 48.33,
} satisfies Shift;

test("monthly breakdown keeps overlapping attendance counts separate from chart slices", () => {
    const result = summarizeShifts([
        base,
        { ...base, id: "missed", status: "NO_SHOW", actualStart: null, actualEnd: null, estimatedPay: null },
        { ...base, id: "pending", attendanceException: { status: "OPEN", message: "Review" } },
        { ...base, id: "missing", hourlyRate: null, estimatedPay: null },
        { ...base, id: "other-month", scheduledStart: "2026-10-31T23:00:00Z" },
    ] as Shift[], "2026-11");
    assert.equal(result.included.length, 4);
    assert.equal(result.groups.completed.length, 3);
    assert.equal(result.groups.missed.length, 1);
    assert.equal(result.late.length, 3);
    assert.equal(result.early.length, 3);
    assert.equal(result.pending.length, 1);
    assert.equal(result.missingRate.length, 1);
    assert.equal(result.pennies, 4833);
    assert.equal(result.seconds, 2 * (2 * 3600 + 25 * 60));
});

test("month ranges and menu include previous month and first shift month", () => {
    assert.deepEqual(monthRange("2024-02"), { fromDate: "2024-02-01", toDate: "2024-02-29" });
    assert.deepEqual(monthsSince("2025-11-04", "2026-01"), ["2026-01", "2025-12", "2025-11"]);
    assert.deepEqual(monthsSince(null, "2026-01"), ["2026-01", "2025-12"]);
});
