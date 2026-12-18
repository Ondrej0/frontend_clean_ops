import assert from "node:assert/strict";
import { test } from "node:test";
import { businessDetails, changePassword, personalDetails } from "../src/lib/profile.ts";

test("profile updates send only editable fields with CSRF protection", async (context) => {
    const calls: { path: string; body: Record<string, string> }[] = [];
    context.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
        if (url.endsWith("/csrf")) return Response.json({ token: "test-token" });
        assert.equal(init.method, "PUT");
        assert.equal(init.credentials, "include");
        assert.equal(new Headers(init.headers).get("X-CSRF-TOKEN"), "test-token");
        const body = JSON.parse(String(init.body));
        calls.push({ path: new URL(url).pathname, body });
        return Response.json(body);
    });
    const extra = { id: "ignore", tenantId: "ignore", role: "ignore", subscriptionPlan: "ignore" };
    const personal = { firstName: "Sam", lastName: "Smith", email: "sam@example.com", phone: "", address: "" };
    const business = { name: "ABC", companyNumber: "", contactEmail: personal.email, contactName: "Sam",
        contactPhone: "", addressLine1: "High Street", addressLine2: "", city: "York", postcode: "YO1", country: "UK" };
    await personalDetails({ ...personal, ...extra });
    await businessDetails({ ...business, ...extra });
    await changePassword("old", "new password ", "new password ");
    assert.deepEqual(calls, [
        { path: "/api/profile", body: personal },
        { path: "/api/profile/business", body: business },
        { path: "/api/profile/password", body: { currentPassword: "old", newPassword: "new password " } },
    ]);
});

test("password validation stops invalid requests before fetching", async (context) => {
    const fetch = context.mock.method(globalThis, "fetch", async () => { throw new Error(); });
    const valid = "long enough password";
    await assert.rejects(changePassword("old", valid, "different"), /match/);
    await assert.rejects(changePassword("old", "short", "short"), /12/);
    await assert.rejects(changePassword(valid, valid, valid), /different/);
    await assert.rejects(changePassword("old", "é".repeat(37), "é".repeat(37)), /72/);
    assert.equal(fetch.mock.callCount(), 0);
});

test("password rejection does not expose backend messages", async (context) => {
    context.mock.method(globalThis, "fetch", async (url: string) => url.endsWith("/csrf")
        ? Response.json({ token: "token" }) : Response.json({ message: "internal details" }, { status: 403 }));
    await assert.rejects(changePassword("wrong", "new password", "new password"), /Check your current password/);
});
