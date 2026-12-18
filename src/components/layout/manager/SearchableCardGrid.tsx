import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

interface SearchableCardGridProps<T> {
    items: T[];
    label: string;
    placeholder: string;
    searchText: (item: T) => string;
    renderCard: (item: T) => ReactNode;
}

export function SearchableCardGrid<T>({ items, label, placeholder, searchText, renderCard }: SearchableCardGridProps<T>) {
    const [search, setSearch] = useState("");
    const query = search.trim().toLowerCase();
    const matches = query ? items.filter(item => searchText(item).toLowerCase().includes(query)) : items;

    return (
        <>
            <div className="relative mb-5 max-w-md">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 size-4 text-slate-400" />
                <Input
                    type="search"
                    aria-label={`Search ${label}`}
                    placeholder={placeholder}
                    className="h-10 border-slate-200 bg-white pl-9"
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                />
            </div>
            {matches.length === 0 ? (
                <p role="status" className="text-sm text-slate-500">No {label} match your search.</p>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {matches.map(renderCard)}
                </div>
            )}
        </>
    );
}
