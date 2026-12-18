import assert from "node:assert/strict";
import test from "node:test";
import { columnError, incompatible, initialPayrollRequest, preset, previousMonth, reorder, requestError } from "../src/lib/payrollConfiguration.ts";
import { deleteTemplate, downloadPayroll, loadTemplate, previewPayroll, saveTemplate, type Options } from "../src/lib/payroll.ts";

const options: Options = {
    fields: ["EMPLOYEE_FULL_NAME", "SCHEDULED_HOURS", "RECURRING_WORKED_HOURS", "ONE_OFF_WORKED_HOURS", "TOTAL_WORKED_HOURS",
        "SITE_NAME", "PERIOD_START", "SHIFT_DATE", "SHIFT_TYPE", "ACTUAL_START", "ACTUAL_END"].map(field => ({
        field, type: "TEXT", defaultHeader: field, supportedGroupings: field === "EMPLOYEE_FULL_NAME"
            ? ["EMPLOYEE", "SHIFT", "EMPLOYEE_SITE"] : ["EMPLOYEE", "SITE", "EMPLOYEE_SITE", "SHIFT"],
    })),
    employees: [], sites: [],
};
const configuration = preset(options, "Employee hours");
const request = { fromDate: "2026-01-01", toDate: "2026-01-31", configuration };

test("dashboard payroll links retain filters, dates and pay while direct visits keep defaults", () => {
    const link = new URLSearchParams("fromDate=2026-01-01&toDate=2026-01-31&siteId=s&employeeId=e");
    const report = initialPayrollRequest({ ...options, fields: [...options.fields, {
        field: "ESTIMATED_PAY", defaultHeader: "Estimated pay", type: "DECIMAL", supportedGroupings: ["EMPLOYEE"],
    }] }, link);
    assert.equal(report.fromDate, request.fromDate);
    assert.equal(report.toDate, request.toDate);
    assert.deepEqual(report.configuration.siteIds, ["s"]);
    assert.deepEqual(report.configuration.employeeIds, ["e"]);
    assert.equal(report.configuration.columns.at(-1)?.field, "ESTIMATED_PAY");
    assert.deepEqual(initialPayrollRequest(options, new URLSearchParams()), { ...previousMonth(), configuration });
});

test("previous complete London month handles leap day, year boundaries and BST", () => {
    assert.deepEqual(previousMonth(new Date("2024-03-02T00:00:00Z")), { fromDate: "2024-02-01", toDate: "2024-02-29" });
    assert.deepEqual(previousMonth(new Date("2026-01-01T00:00:00Z")), { fromDate: "2025-12-01", toDate: "2025-12-31" });
    assert.deepEqual(previousMonth(new Date("2026-06-30T23:30:00Z")), { fromDate: "2026-06-01", toDate: "2026-06-30" });
});
test("grouping compatibility and presets", () => {
    assert.equal(configuration.format, "XLSX");
    assert.equal(preset(options, "Weekly site breakdown").period, "WEEKLY");
    assert.equal(preset(options, "Shift details").grouping, "SHIFT");
    assert.deepEqual(incompatible(options, configuration.columns, "SITE"), [configuration.columns[0]]);
    assert.equal(requestError(request, options), "");
    assert.ok(requestError({ ...request, toDate: "2027-01-31" }, options));
    assert.ok(requestError({ ...request, configuration: { ...configuration, employeeIds: ["deleted"] } }, options));
});
test("reordering preserves custom headers without mutating the source", () => {
    const original = [{ field: "A", header: "First" }, { field: "B", header: "Second" }];
    assert.deepEqual(reorder(original, 1, 0), [original[1], original[0]]);
    assert.equal(original[0].header, "First");
    assert.equal(reorder(original, 0, -1), original);
    assert.ok(columnError([]));
    for (const header of ["", " ", "first", "=cmd", "  @cmd", "＋1", "a\nb"])
        assert.ok(columnError([original[0], { field: "B", header }]));
});
test("preview and file requests share settings, cookies and CSRF protection", async context => {
    const calls: string[] = [];
    context.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
        if (url.endsWith("/csrf")) return Response.json({ token: "test" });
        assert.equal(init.credentials, "include");
        assert.equal(new Headers(init.headers).get("X-CSRF-TOKEN"), "test");
        const body = JSON.parse(String(init.body));
        assert.deepEqual(body.configuration, configuration);
        assert.equal(body.tenantId, undefined);
        calls.push(url.split("/").at(-1)!);
        if (url.endsWith("/preview")) return Response.json({ fingerprint: "abc" });
        assert.equal(body.fingerprint, "abc");
        assert.equal(body.acknowledgeWarnings, true);
        return new Response("file");
    });
    const result = await previewPayroll(request);
    assert.equal(await (await downloadPayroll(request, result.fingerprint, true)).text(), "file");
    assert.deepEqual(calls, ["preview", "download"]);
});
test("templates use versioned updates without persisting report dates", async context => {
    const calls: string[] = [];
    context.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
        if (url.endsWith("/csrf")) return Response.json({ token: "test" });
        calls.push(init.method ?? "GET");
        if (init.body) {
            const body = JSON.parse(String(init.body));
            assert.deepEqual(body.configuration, configuration);
            assert.equal(body.fromDate, undefined);
            if (init.method === "PUT") assert.equal(body.version, 2);
        }
        return Response.json({ id: "example", name: "Monthly", version: 2, configuration });
    });
    const saved = await saveTemplate("Monthly", configuration);
    const loaded = await loadTemplate(saved.id);
    await saveTemplate("Renamed", loaded.configuration, loaded);
    await deleteTemplate(saved.id);
    assert.deepEqual(calls, ["POST", "GET", "PUT", "DELETE"]);
});
