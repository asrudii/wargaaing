"use client";

import { Skeleton } from "@/components/ui/skeleton";

// Stable keys for fixed-length placeholder arrays (no reordering, so positional
// ids are fine — biome's noArrayIndexKey doesn't apply to static skeletons).
const keys = (n: number, p: string) =>
	Array.from({ length: n }, (_, i) => `${p}-${i}`);

/**
 * List placeholder. Mirrors the real layout at both sizes: card rows on phones
 * (where lists render as cards) and a header strip + rows from md up (where the
 * table takes over). A table-shaped skeleton on a phone promises a table that
 * never arrives.
 */
export function TableSkeleton({
	rows = 6,
	cols = 4,
}: {
	rows?: number;
	cols?: number;
}) {
	return (
		<div role="status" aria-label="Memuat data">
			{/* Phones: card rows matching MobileListCard's padding and line stack. */}
			<div className="space-y-2 md:hidden">
				{keys(rows, "m").map((k) => (
					<div key={k} className="space-y-2 rounded-xl border bg-card p-3.5">
						<Skeleton className="h-4 w-2/5" />
						<Skeleton className="h-3 w-3/4" />
						<Skeleton className="h-3 w-1/3" />
					</div>
				))}
			</div>
			{/* md+: header strip + flat rows matching the table. */}
			<div className="hidden space-y-2 md:block">
				<div className="flex gap-3 border-b pb-2">
					{keys(cols, "h").map((k) => (
						<Skeleton key={k} className="h-4 flex-1" />
					))}
				</div>
				{keys(rows, "r").map((rk) => (
					<div key={rk} className="flex gap-3 py-1.5">
						{keys(cols, `${rk}c`).map((ck) => (
							<Skeleton key={ck} className="h-5 flex-1" />
						))}
					</div>
				))}
			</div>
		</div>
	);
}

/** Detail/card placeholder: title + rows of label/value lines. */
export function DetailSkeleton({ rows = 6 }: { rows?: number }) {
	return (
		<div className="space-y-4" role="status" aria-label="Memuat data">
			<Skeleton className="h-7 w-48" />
			<div className="space-y-3 rounded-xl border p-4">
				{keys(rows, "d").map((k) => (
					<div key={k} className="space-y-1.5">
						<Skeleton className="h-3 w-24" />
						<Skeleton className="h-5 w-2/3" />
					</div>
				))}
			</div>
		</div>
	);
}

/** Form placeholder: stacked field blocks + a submit bar. */
export function FormSkeleton({ fields = 5 }: { fields?: number }) {
	return (
		<div className="space-y-4" role="status" aria-label="Memuat formulir">
			{keys(fields, "f").map((k) => (
				<div key={k} className="space-y-1.5">
					<Skeleton className="h-3 w-28" />
					<Skeleton className="h-10 w-full" />
				</div>
			))}
			<Skeleton className="h-10 w-32" />
		</div>
	);
}
