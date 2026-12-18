import { apiFetch, sessionRequest } from "./session.ts";
import { config } from "../config/config.ts";
import type { CleanerProfileFields } from "./cleanerProfile.ts";

export const businessFields = [
    { name: "name", label: "Business name", maxLength: 255 },
    { name: "companyNumber", label: "Company number", maxLength: 50, optional: true },
    { name: "contactName", label: "Contact name", maxLength: 255 },
    { name: "contactEmail", label: "Contact email", type: "email", maxLength: 255 },
    { name: "contactPhone", label: "Contact number", type: "tel", maxLength: 50, optional: true },
    { name: "addressLine1", label: "Address line 1", maxLength: 255 },
    { name: "addressLine2", label: "Address line 2", maxLength: 255, optional: true },
    { name: "city", label: "Town or city", maxLength: 100 },
    { name: "postcode", label: "Postcode", maxLength: 20 },
    { name: "country", label: "Country", maxLength: 100 },
] as const;

export type Business = Record<typeof businessFields[number]["name"], string>;

async function profileRequest<T>(path: string, body?: object): Promise<T> {
    const response = await sessionRequest("/api/profile" + path, body && {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    return response.json();
}

export function personalDetails(fields?: CleanerProfileFields) {
    return profileRequest<CleanerProfileFields>("", fields && {
        firstName: fields.firstName.trim(), lastName: fields.lastName.trim(),
        email: fields.email.trim(), phone: fields.phone.trim(), address: fields.address.trim(),
    });
}

export async function businessDetails(fields?: Business): Promise<Business> {
    const body = fields && Object.fromEntries(businessFields.map(({ name }) => [name, fields[name].trim()]));
    const result = await profileRequest<Business>("/business", body);
    return Object.fromEntries(businessFields.map(({ name }) => [name, result[name] ?? ""])) as Business;
}

export async function changePassword(currentPassword: string, newPassword: string, confirmation: string) {
    if (!currentPassword.trim()) throw new Error("Enter your current password.");
    if (!newPassword.trim() || Array.from(newPassword).length < 12) throw new Error("Use at least 12 characters.");
    if (new TextEncoder().encode(newPassword).length > 72) throw new Error("Choose a shorter password (maximum 72 bytes).");
    if (newPassword === currentPassword) throw new Error("Choose a different password.");
    if (newPassword !== confirmation) throw new Error("The new passwords don't match.");
    const response = await apiFetch(config.apiBaseUrl + "/api/profile/password", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
    }).catch(() => null);
    if (response?.status === 403) throw new Error("Check your current password and try again.");
    if (!response?.ok) throw new Error("We couldn't change your password. Please try again.");
}
