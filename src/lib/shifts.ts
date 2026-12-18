import { apiFetch, sessionRequest } from "./session.ts";
import { config } from "../config/config.ts";

export type ShiftStatus = "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
export type ShiftOrigin = "SCHEDULED_OCCURRENCE" | "ONE_OFF" | "ONE_OFF_OVERRIDE";

export interface Shift {
    id: string;
    site: { id: string; name: string };
    employee: { id: string; firstName: string; lastName: string };
    scheduleName?: string | null;
    scheduledStart: string;
    scheduledEnd: string;
    actualStart: string | null;
    actualEnd: string | null;
    status: ShiftStatus;
    clockInOpensAt: string;
    clockInDeadline: string;
    clockOutDeadline: string | null;
    canClockIn: boolean;
    canClockOut: boolean;
    requiresManagerCorrection: boolean;
    origin: ShiftOrigin;
    managerEditable: boolean;
    offer?: ShiftOfferState | null;
    attendanceException?: { status: "OPEN" | "RESOLVED"; message: string } | null;
    hourlyRate?: number | null;
    estimatedPay?: number | null;
    provisionalRate?: boolean;
}

/** An unclaimed handover for this individual shift; it never changes its schedule rule. */
export interface ShiftOfferState {
    offeredAt: string;
    offeredBy: { id: string; firstName: string; lastName: string };
}

export interface ShiftOffer {
    shift: Shift;
    offeredAt: string;
    offeredBy: { id: string; firstName: string; lastName: string };
}

export interface ShiftOffersResponse {
    timezone: string;
    offers: ShiftOffer[];
}

export interface ShiftsResponse {
    timezone: string;
    fromDate: string;
    toDate: string;
    shifts: Shift[];
    earliestShiftDate?: string | null;
}

export interface ShiftDateRange {
    fromDate: string;
    toDate: string;
}

export type ShiftFilter =
    | { userId: string; siteId?: never }
    | { siteId: string; userId?: never };

export async function getShifts(signal?: AbortSignal, range?: ShiftDateRange, filter?: ShiftFilter): Promise<ShiftsResponse> {
    const query = new URLSearchParams();
    if (range) {
        query.set("fromDate", range.fromDate);
        query.set("toDate", range.toDate);
    }
    if (filter?.userId) query.set("userId", filter.userId);
    if (filter?.siteId) query.set("siteId", filter.siteId);
    const response = await apiFetch(`${config.apiBaseUrl}/api/shifts?${query}`, { signal, cache: "no-store" });
    if (!response.ok) {
        const fallback = response.status === 404
            ? "The requested employee could not be found."
            : response.status === 400
                ? "The shift request is invalid. Check the selected dates."
                : "We couldn't load your shifts. Please try again.";
        throw new Error(fallback);
    }
    const data = await response.json() as ShiftsResponse;
    if (!Array.isArray(data.shifts) || !/^\d{4}-\d{2}-\d{2}$/.test(data.fromDate)
        || !/^\d{4}-\d{2}-\d{2}$/.test(data.toDate) || data.fromDate > data.toDate) {
        throw new Error("Unexpected shifts response. Please try again.");
    }
    return data;
}

export interface CreateShiftRequest {
    siteId: string;
    userId: string;
    scheduledStart: string;
    scheduledEnd: string;
}

export interface UpdateShiftRequest {
    userId: string;
    scheduledStart: string;
    scheduledEnd: string;
    reason?: string;
}

export interface CorrectShiftRequest {
    userId: string;
    actualStart: string;
    actualEnd: string;
    reason: string;
}

export async function createShift(request: CreateShiftRequest): Promise<Shift> {
    const response = await sessionRequest("/api/shifts", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request),
    }, "Unable to create this shift.");
    return response.json() as Promise<Shift>;
}

export async function updateShift(shiftId: string, request: UpdateShiftRequest): Promise<Shift> {
    const response = await sessionRequest(`/api/shifts/${encodeURIComponent(shiftId)}`, {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request),
    }, "Unable to update this shift.");
    return response.json() as Promise<Shift>;
}

/** Records a manager correction for a shift that has already started or finished. */
export async function correctShift(shiftId: string, request: CorrectShiftRequest): Promise<Shift> {
    const response = await sessionRequest(`/api/shifts/${encodeURIComponent(shiftId)}/correction`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request),
    }, "Unable to record this correction.");
    return response.json() as Promise<Shift>;
}

export async function managerClock(shiftId: string, action: "in" | "out", reason: string): Promise<Shift> {
    const response = await sessionRequest(`/api/shifts/${encodeURIComponent(shiftId)}/manager-clock-${action}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }),
    }, "Unable to record manager attendance.");
    return response.json() as Promise<Shift>;
}

export async function removeShift(shiftId: string): Promise<void> {
    await sessionRequest(`/api/shifts/${encodeURIComponent(shiftId)}`, { method: "DELETE" }, "Unable to remove this shift.");
}

export async function offerShift(shiftId: string): Promise<Shift> {
    const response = await sessionRequest(`/api/shifts/${encodeURIComponent(shiftId)}/offer`, {
        method: "POST",
    }, "Unable to offer this shift.");
    return response.json() as Promise<Shift>;
}

export async function withdrawShiftOffer(shiftId: string): Promise<Shift> {
    const response = await sessionRequest(`/api/shifts/${encodeURIComponent(shiftId)}/offer`, {
        method: "DELETE",
    }, "Unable to withdraw this shift offer.");
    return response.json() as Promise<Shift>;
}

export async function getShiftOffers(signal?: AbortSignal): Promise<ShiftOffersResponse> {
    const response = await apiFetch(`${config.apiBaseUrl}/api/shift-offers`, { signal, cache: "no-store" });
    if (!response.ok) throw new Error("We couldn't load available shifts. Please try again.");
    const data = await response.json() as ShiftOffersResponse;
    if (!Array.isArray(data.offers) || typeof data.timezone !== "string") {
        throw new Error("Unexpected shift offers response. Please try again.");
    }
    return data;
}

export async function claimShiftOffer(shiftId: string): Promise<Shift> {
    const response = await sessionRequest(`/api/shift-offers/${encodeURIComponent(shiftId)}/claim`, {
        method: "POST",
    }, "This shift is no longer available. Refresh opportunities and try again.");
    return response.json() as Promise<Shift>;
}

/** A cleaner can only hand over an unstarted, scheduled occurrence more than an hour ahead. */
export function canOfferShift(shift: Shift, now: number): boolean {
    return shift.status === "SCHEDULED" && !shift.actualStart && !shift.actualEnd
        && Date.parse(shift.scheduledStart) - now > 60 * 60 * 1000;
}

const timezone = "Europe/London";
const londonDay = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
});
const londonTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, hour: "2-digit", minute: "2-digit", hour12: false,
});
export function londonDate(value: string | number): string {
    const parts = londonDay.formatToParts(new Date(value));
    const part = (type: string) => parts.find((item) => item.type === type)!.value;
    return `${part("year")}-${part("month")}-${part("day")}`;
}

export function formatShiftTime(value: string): string {
    return londonTime.format(new Date(value));
}

export function formatShiftDate(value: string): string {
    return new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone, weekday: "short", day: "numeric", month: "short", year: "numeric",
    }).format(new Date(value.length === 10 ? `${value}T12:00:00Z` : value));
}

export function formatShiftDateTime(value: string): string {
    return `${formatShiftDate(value)}, ${formatShiftTime(value)}`;
}

function conciseDuration(milliseconds: number): string {
    const minutes = Math.round(Math.abs(milliseconds) / 60_000);
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return [hours ? `${hours}h` : "", remainder ? `${remainder}m` : ""].filter(Boolean).join(" ") || "0m";
}

/** Factual attendance variance for completed shifts; the server remains the review authority. */
export function attendanceVariance(shift: Shift): string[] {
    if (!shift.actualStart || !shift.actualEnd) return [];
    const scheduledStart = Date.parse(shift.scheduledStart);
    const scheduledEnd = Date.parse(shift.scheduledEnd);
    const actualStart = Date.parse(shift.actualStart);
    const actualEnd = Date.parse(shift.actualEnd);
    const variance: string[] = [];
    if (actualStart > scheduledStart) variance.push(`Late by ${conciseDuration(actualStart - scheduledStart)}`);
    if (actualEnd < scheduledEnd) variance.push(`Left early by ${conciseDuration(scheduledEnd - actualEnd)}`);
    const scheduledDuration = scheduledEnd - scheduledStart;
    const workedDuration = actualEnd - actualStart;
    if (workedDuration < scheduledDuration) variance.push(`Worked ${conciseDuration(workedDuration)} of ${conciseDuration(scheduledDuration)}`);
    return variance;
}

export function groupShiftsByDay(data: ShiftsResponse) {
    const days: { date: string; shifts: Shift[] }[] = [];
    for (let date = data.fromDate; date <= data.toDate;) {
        days.push({ date, shifts: [] });
        const next = new Date(`${date}T12:00:00Z`);
        next.setUTCDate(next.getUTCDate() + 1);
        date = next.toISOString().slice(0, 10);
    }
    for (const shift of data.shifts) {
        // Carry an overlapping overnight shift into the first day, exactly once.
        const date = londonDate(shift.scheduledStart);
        const day = days.find((item) => item.date === (date < data.fromDate ? data.fromDate : date));
        day?.shifts.push(shift);
    }
    for (const day of days) day.shifts.sort((a, b) => Date.parse(a.scheduledStart) - Date.parse(b.scheduledStart));
    return days;
}

export function clockingInformation(shift: Shift, now: number): string[] {
    if (shift.requiresManagerCorrection) return [
        "Manager correction required",
        "You cannot resolve this missing clock-out yourself. Please contact your manager.",
    ];
    if (["COMPLETED", "CANCELLED", "NO_SHOW"].includes(shift.status)) return [];
    const information: string[] = [];
    if (shift.canClockIn) information.push(`Clock-in available — until ${formatShiftDateTime(shift.clockInDeadline)}`);
    if (shift.canClockOut && shift.clockOutDeadline) information.push(`Clock-out available — until ${formatShiftDateTime(shift.clockOutDeadline)}`);
    if (!shift.canClockIn && !shift.canClockOut && shift.status === "SCHEDULED" && !shift.actualStart) {
        if (now < Date.parse(shift.clockInOpensAt)) information.push(`Clock-in opens at ${formatShiftDateTime(shift.clockInOpensAt)}`);
        else if (now > Date.parse(shift.clockInDeadline)) information.push("Clock-in window closed");
    }
    return information;
}

/** Find UK midnight by calendar date, including the 23/25-hour DST days. */
export function nextLondonMidnight(now: number): number {
    const today = londonDate(now);
    let low = Math.floor(now);
    let high = low + 26 * 60 * 60 * 1000;
    while (high - low > 1) {
        const middle = Math.floor((low + high) / 2);
        if (londonDate(middle) === today) low = middle;
        else high = middle;
    }
    return high;
}

export function nextShiftRefresh(data: ShiftsResponse, now: number): number {
    const boundaries = data.shifts.flatMap((shift) => [shift.clockInOpensAt, shift.clockInDeadline, shift.clockOutDeadline])
        .filter((value): value is string => value !== null)
        .map((value) => Date.parse(value) + 1000)
        .filter((value) => value > now);
    return Math.min(nextLondonMidnight(now) + 1000, ...boundaries);
}
