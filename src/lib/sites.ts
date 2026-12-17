import { apiFetch, sessionRequest } from "./session.ts";
import { config } from "../config/config.ts";

export interface Site {
    id: string;
    name: string;
    addressLine1: string;
    city: string;
    postcode: string;
    state?: string;
}

export interface SiteSchedule {
    scheduleId: string;
    name: string;
}

export interface SiteCleaner {
    cleanerId: string;
    firstName: string;
    lastName: string;
}

/** The complete site record returned by GET /api/sites/{siteId}. */
export interface SiteDetails {
    siteId: string;
    name: string;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    postcode: string | null;
    contactName: string | null;
    contactPhone: string | null;
    contactEmail: string | null;
    status: string | null;
    hourlyRate: number;
    createdAt: string;
    updatedAt: string;
    assignedSchedules: SiteSchedule[];
    assignedCleaners: SiteCleaner[];
}

export interface CreateSiteRequest {
    name: string;
    addressLine1: string;
    city: string;
    postcode: string;
    hourlyRate: number;
}

export interface EditSiteRequest extends CreateSiteRequest {
    siteId: string;
    contactName: string;
    contactPhone: string;
    contactEmail: string;
}

interface GetSitesResponse {
    Sites: Site[];
}

/** Retrieves tenant sites, optionally restricted to the given user. */
export async function getSites(userId?: string): Promise<Site[]> {
    const query = new URLSearchParams();
    if (userId !== undefined) query.set("userId", userId);

    const response = await apiFetch(
        `${config.apiBaseUrl}/api/sites?${query}`
    );

    if (!response.ok) {
        throw new Error("Failed to fetch sites");
    }

    const data: GetSitesResponse = await response.json();
    return data.Sites ?? [];
}

/** Retrieves all available details and assignments for one site. */
export async function getSite(siteId: string): Promise<SiteDetails> {
    const response = await apiFetch(`${config.apiBaseUrl}/api/sites/${encodeURIComponent(siteId)}`);

    if (!response.ok) {
        throw new Error("Failed to fetch site");
    }

    return response.json() as Promise<SiteDetails>;
}

async function saveSite(path: string, method: "POST" | "PUT", request: CreateSiteRequest): Promise<void> {
    const { hourlyRate } = request;
    if (!Number.isFinite(hourlyRate) || hourlyRate < 0.01 || hourlyRate > 99999999.99
        || Number(hourlyRate.toFixed(2)) !== hourlyRate) {
        throw new Error("Enter an hourly rate from £0.01 to £99,999,999.99 with up to two decimal places.");
    }

    await sessionRequest(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
    }, method === "POST" ? "Failed to create site." : "Failed to save site changes.");
}

export function createSite(request: CreateSiteRequest): Promise<void> {
    return saveSite("/api/sites", "POST", request);
}

export function editSite(siteId: string, request: EditSiteRequest): Promise<void> {
    return saveSite(`/api/sites/${encodeURIComponent(siteId)}`, "PUT", request);
}
