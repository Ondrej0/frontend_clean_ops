import { sessionRequest } from "./session.ts";

export type Grouping = "EMPLOYEE" | "SITE" | "EMPLOYEE_SITE" | "SHIFT";
export type Column = { field: string; header: string };
type ValueType = "TEXT" | "DATE" | "DATETIME" | "INTEGER" | "DECIMAL";
export type Field = { field: string; defaultHeader: string; type: ValueType; supportedGroupings: Grouping[] };
export type Choice = { id: string; name: string };
export interface Options { fields: Field[]; employees: Choice[]; sites: Choice[] }
export interface Configuration {
    employeeIds: string[];
    siteIds: string[];
    grouping: Grouping;
    period: "DAILY" | "WEEKLY" | "MONTHLY" | "RANGE";
    shiftType: "RECURRING" | "ONE_OFF" | "BOTH";
    columns: Column[];
    format: "XLSX" | "CSV";
}
export interface ReportRequest { fromDate: string; toDate: string; configuration: Configuration }
export type Entry = Choice & { version: number };
export type Template = Entry & { configuration: Configuration };
export interface Preview {
    columns: (Column & { type: ValueType })[];
    rows: (string | number | null)[][];
    totalRows: number;
    fingerprint: string;
    warnings: string[];
    issues: { shiftId: string; employeeId: string; employee: string; site: string; date: string; reason: string }[];
    issueCount: number;
    summary: {
        matchedShifts: number; completedShifts: number; incompleteShifts: number; pendingReview: number;
        noShows: number; missingRates: number; invalidSchedules: number;
    };
}

const base = "/api/payroll";
const templates = base + "/templates";
function json(body: unknown, method = "POST"): RequestInit {
    return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}
async function read<T>(path: string, init: RequestInit, fallback: string): Promise<T> {
    return (await sessionRequest(path, init, fallback)).json() as Promise<T>;
}
export const getPayrollOptions = (signal?: AbortSignal) =>
    read<Options>(base + "/exports/options", { signal }, "Unable to load payroll settings.");
export const getTemplates = (signal?: AbortSignal) =>
    read<Entry[]>(templates, { signal }, "Unable to load templates.");
export const loadTemplate = (id: string) =>
    read<Template>(templates + "/" + encodeURIComponent(id), {}, "This template is unavailable.");
export const saveTemplate = (name: string, configuration: Configuration, target?: Entry) =>
    read<Template>(templates + (target ? "/" + encodeURIComponent(target.id) : ""),
        json({ name, configuration, version: target?.version }, target ? "PUT" : "POST"), "Unable to save this template.");
export const deleteTemplate = (id: string) =>
    sessionRequest(templates + "/" + encodeURIComponent(id), { method: "DELETE" }, "Unable to delete this template.");
export const previewPayroll = (request: ReportRequest, signal?: AbortSignal) =>
    read<Preview>(base + "/exports/preview", { ...json(request), signal }, "Check your dates, filters and column headers.");
export async function downloadPayroll(request: ReportRequest, fingerprint: string, acknowledgeWarnings: boolean) {
    const response = await sessionRequest(base + "/exports/download",
        json({ ...request, fingerprint, acknowledgeWarnings }), "Unable to download payroll. Refresh the preview and try again.");
    return response.blob();
}
