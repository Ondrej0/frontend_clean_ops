import { Building2, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { SiteNotesLink } from "@/components/layout/SiteNotesLink";
import type { Site } from "@/lib/sites";

interface SiteCardProps {
    site: Site;
    to?: string;
}

export function SiteCard({ site, to = `/manager/sites/${site.id}` }: SiteCardProps) {
    const location = [site.addressLine1, site.city, site.postcode]
        .filter(Boolean)
        .join(", ");

    return (
        <article className="relative rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-900/5">
            <div className="mb-5 flex items-start justify-between gap-4">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Building2 size={22} />
                </div>
                <div className="relative z-10"><SiteNotesLink sitePath={to} name={site.name} /></div>
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">
                <Link to={to} className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none focus-visible:after:ring-4 focus-visible:after:ring-blue-200">{site.name || "Unnamed site"}</Link>
            </h2>
            <div className="mt-3 flex gap-2 text-sm leading-6 text-slate-500">
                <MapPin className="mt-1 size-4 shrink-0 text-blue-500" aria-hidden="true" />
                <p>{location || "Address not yet provided"}</p>
            </div>
        </article>
    );
}
