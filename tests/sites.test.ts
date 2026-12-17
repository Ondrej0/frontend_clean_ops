import assert from "node:assert/strict";
import { test } from "node:test";
import { config } from "../src/config/config.ts";
import { createSite, editSite, getSite, getSites, type EditSiteRequest, type SiteDetails } from "../src/lib/sites.ts";

test("manager requests stay tenant-wide and cleaner requests include the optional user ID", async (context) => {
    const requests: URL[] = [];
    const sites = [{ id: "site-1", name: "Office", addressLine1: "1 High Street", city: "London", postcode: "SW1A 1AA" }];
    context.mock.method(globalThis, "fetch", async (input: string) => {
        requests.push(new URL(input));
        return Response.json({ Sites: sites });
    });

    assert.deepEqual(await getSites(), sites);
    assert.deepEqual(await getSites(config.testUser), sites);
    for (const url of requests) {
        assert.equal(url.origin, new URL(config.apiBaseUrl).origin);
        assert.equal(url.pathname, "/api/sites");
        assert.equal(url.searchParams.get("tenantId"), null);
    }
    assert.equal(requests[0].searchParams.has("userId"), false);
    assert.equal(requests[1].searchParams.get("userId"), config.testUser);
});

test("an empty assignment list is supported", async (context) => {
    context.mock.method(globalThis, "fetch", async () => Response.json({ Sites: [] }));
    assert.deepEqual(await getSites(config.testUser), []);
});

test("failed site requests remain errors rather than empty assignments", async (context) => {
    context.mock.method(globalThis, "fetch", async () => new Response(null, { status: 500 }));
    await assert.rejects(getSites(config.testUser), /Failed to fetch sites/);
});

const details: SiteDetails = {
    siteId: "site /?#", name: "Office", addressLine1: "1 High Street", addressLine2: null,
    city: "London", postcode: "SW1A 1AA", contactName: "Jane Doe", contactPhone: null,
    contactEmail: "jane@example.com", status: "ACTIVE", hourlyRate: 22.5,
    createdAt: "2026-11-01", updatedAt: "2026-11-10",
    assignedSchedules: [{ scheduleId: "schedule", name: "Weekly clean" }],
    assignedCleaners: [{ cleanerId: "cleaner", firstName: "Jane", lastName: "Doe" }],
};
const edit: EditSiteRequest = {
    siteId: details.siteId, name: "New office", addressLine1: "2 High Street",
    city: "London", postcode: "SW1A 1AA", contactName: "", contactPhone: "", contactEmail: "", hourlyRate: 22.5,
};

test("site details encode the ID as one path segment and retain contacts and assignments", async (context) => {
    context.mock.method(globalThis, "fetch", async (url: string) => {
        assert.equal(url, `${config.apiBaseUrl}/api/sites/site%20%2F%3F%23`);
        return Response.json(details);
    });
    assert.deepEqual(await getSite(details.siteId), details);
});

test("missing site details remain an error", async (context) => {
    context.mock.method(globalThis, "fetch", async () => new Response(null, { status: 404 }));
    await assert.rejects(getSite(details.siteId), { message: "Failed to fetch site" });
});

const create = {
    name: "Office", addressLine1: "1 High Street", city: "London", postcode: "SW1A 1AA", hourlyRate: 0.01,
};

test("site creation sends the minimum hourly rate as a number", async (context) => {
    const requests: unknown[] = [];
    context.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
        if (url.endsWith("/csrf")) return Response.json({ token: "token" });
        assert.equal(url, `${config.apiBaseUrl}/api/sites`);
        assert.equal(init.method, "POST");
        requests.push(JSON.parse(init.body as string));
        return new Response(null, { status: 201 });
    });
    await createSite(create);
    assert.deepEqual(requests, [create]);
});

test("invalid hourly rates block both create and edit before any request", async (context) => {
    const fetch = context.mock.method(globalThis, "fetch", async () => new Response(null, { status: 500 }));
    for (const hourlyRate of [Number(""), -1, NaN, Infinity, 0.001, 12.345, 100000000]) {
        await assert.rejects(createSite({ ...create, hourlyRate }), /hourly rate/);
        await assert.rejects(editSite(details.siteId, { ...edit, hourlyRate }), /hourly rate/);
    }
    assert.equal(fetch.mock.callCount(), 0);
});

test("site edits send location changes, cleared contacts, and positive rates", async (context) => {
    const bodies: unknown[] = [];
    context.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
        if (url.endsWith("/csrf")) return Response.json({ token: "token" });
        assert.equal(url, `${config.apiBaseUrl}/api/sites/site%20%2F%3F%23`);
        assert.equal(init.method, "PUT");
        assert.equal(new Headers(init.headers).get("Content-Type"), "application/json");
        assert.equal(new Headers(init.headers).get("X-CSRF-TOKEN"), "token");
        assert.equal(init.credentials, "include");
        bodies.push(JSON.parse(init.body as string));
        return new Response(null, { status: 204 });
    });
    const rates = [0.01, 22.5, 99999999.99];
    for (const hourlyRate of rates) await editSite(details.siteId, { ...edit, hourlyRate });
    assert.deepEqual(bodies, rates.map((hourlyRate) => ({ ...edit, hourlyRate })));
});

test("site save errors preserve server messages and fall back for unusable response bodies", async (context) => {
    const fetch = context.mock.method(globalThis, "fetch");
    for (const [body, message] of [
        ['{"message":"Site name already exists"}', "Site name already exists"],
        ["", "Failed to save site changes."],
        ["<html>Unavailable</html>", "Failed to save site changes."],
        ["null", "Failed to save site changes."],
        ['{"message":{"name":"Invalid"}}', "Failed to save site changes."],
    ]) {
        fetch.mock.mockImplementation(async (url: string) => url.endsWith("/csrf") ? Response.json({ token: "token" }) : new Response(body, { status: 400 }));
        const before = fetch.mock.callCount();
        await assert.rejects(editSite(details.siteId, edit), { message });
        assert.equal(fetch.mock.callCount(), before + 2);
    }
});

test("site writes do not retry after connection loss", async (context) => {
    const failure = new TypeError("Failed to fetch");
    const fetch = context.mock.method(globalThis, "fetch", async () => { throw failure; });
    await assert.rejects(editSite(details.siteId, edit), (error) => error === failure);
    assert.equal(fetch.mock.callCount(), 1);
});
