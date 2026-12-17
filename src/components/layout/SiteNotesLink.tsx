import { NotebookText } from "lucide-react";
import { Link } from "react-router-dom";

export function SiteNotesLink({ sitePath, name }: { sitePath: string; name: string }) {
    return <Link to={`${sitePath}/notes`} aria-label={`Notes for ${name}`}
        className="relative inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100 focus:outline-none focus:ring-4 focus:ring-blue-100">
        <NotebookText className="size-4" aria-hidden="true" />Notes
    </Link>;
}
