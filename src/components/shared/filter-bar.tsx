"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** One filter dimension. `none` is the value that means "not filtering". */
export type FilterGroup = {
	id: string;
	label: string;
	options: readonly { value: string; label: string }[];
	value: string;
	onChange: (v: string) => void;
	none?: string;
};

const NONE = "semua";

/**
 * Collapsed filter bar: one "Filter" button (with an active count) opens a
 * popover holding every dimension; only the filters actually in use stay
 * visible, as removable pills. Keeps the list page clean — three permanent chip
 * rows pushed the data below the fold on a phone.
 */
export function FilterBar({
	groups,
	count,
	unit,
	children,
}: {
	groups: FilterGroup[];
	count: number;
	unit: string;
	/** Search input, rendered inline to the left of the Filter button. */
	children?: React.ReactNode;
}) {
	const [open, setOpen] = useState(false);
	const active = groups.filter((g) => g.value !== (g.none ?? NONE));

	function resetAll() {
		for (const g of groups) g.onChange(g.none ?? NONE);
	}

	return (
		<div className="space-y-2">
			<div className="flex items-center gap-2">
				{children}
				<Popover open={open} onOpenChange={setOpen}>
					<PopoverTrigger asChild>
						<Button
							variant="outline"
							className="h-9 shrink-0"
							aria-label="Filter"
						>
							<SlidersHorizontal className="size-4" />
							Filter
							{active.length > 0 ? (
								<span className="grid size-5 place-items-center rounded-full bg-primary font-semibold text-[11px] text-primary-foreground">
									{active.length}
								</span>
							) : null}
						</Button>
					</PopoverTrigger>
					<PopoverContent align="end" className="w-72 p-3">
						<div className="space-y-3">
							{groups.map((g) => (
								<div key={g.id} className="space-y-1.5">
									<p className="font-medium text-muted-foreground text-xs">
										{g.label}
									</p>
									<div className="flex flex-wrap gap-1.5">
										{g.options.map((o) => {
											const on = o.value === g.value;
											return (
												<button
													key={o.value}
													type="button"
													onClick={() => g.onChange(o.value)}
													aria-pressed={on}
													className={cn(
														"rounded-full border px-2.5 py-1 font-medium text-xs transition-colors",
														on
															? "border-primary bg-primary text-primary-foreground"
															: "border-border text-muted-foreground hover:bg-accent",
													)}
												>
													{o.label}
												</button>
											);
										})}
									</div>
								</div>
							))}

							<div className="flex items-center justify-between border-t pt-2">
								<span className="text-muted-foreground text-xs">
									{count} {unit}
								</span>
								<Button
									size="sm"
									variant="ghost"
									className="h-7 px-2"
									disabled={active.length === 0}
									onClick={resetAll}
								>
									Reset
								</Button>
							</div>
						</div>
					</PopoverContent>
				</Popover>
			</div>

			{/* Active filters stay visible outside the popover so the current view is
			    never a mystery; each pill removes just its own dimension. */}
			{active.length > 0 ? (
				<div className="flex flex-wrap items-center gap-1.5">
					{active.map((g) => (
						<button
							key={g.id}
							type="button"
							onClick={() => g.onChange(g.none ?? NONE)}
							className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 font-medium text-secondary-foreground text-xs hover:bg-secondary/70"
						>
							{g.options.find((o) => o.value === g.value)?.label ?? g.value}
							<X className="size-3" />
						</button>
					))}
					<span className="ml-auto text-muted-foreground text-xs">
						{count} {unit}
					</span>
				</div>
			) : (
				<p className="text-muted-foreground text-xs">
					{count} {unit}
				</p>
			)}
		</div>
	);
}
