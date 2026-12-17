import { NotebookText, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";

export function SiteNotesLink({ sitePath, name }: { sitePath: string; name: string }) {
    return <div className="flex flex-wrap gap-2">
    <Link to={`${sitePath}/notes`} aria-label={`Notes for ${name}`}
        className="relative inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 focus:outline-none focus:ring-4 focus:ring-blue-100">
        <NotebookText className="size-4" aria-hidden="true" />Notes
    </Link>
    <Link to={`${sitePath}/issues`} aria-label={`Issues for ${name}`}
        className="relative inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-100 focus:outline-none focus:ring-4 focus:ring-red-100">
        <TriangleAlert className="size-4" aria-hidden="true" />Issues
    </Link>
    </div>;
}
