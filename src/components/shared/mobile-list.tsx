import { ChevronRight } from "lucide-react";
import Link from "next/link";

/**
 * Mobile list row: the text block is one large tap target leading to `href`,
 * with an optional `trailing` slot (kept outside the link so a menu button
 * inside it stays clickable and valid HTML). Used instead of a table on phones
 * — tables force either hidden columns or horizontal scrolling.
 */
export function MobileListCard({
	href,
	title,
	subtitle,
	meta,
	trailing,
}: {
	href: string;
	title: React.ReactNode;
	subtitle?: React.ReactNode;
	meta?: React.ReactNode;
	trailing?: React.ReactNode;
}) {
	return (
		<div className="flex items-center gap-1 rounded-xl border bg-card pr-1.5">
			<Link
				href={href}
				className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-3.5 transition-colors active:bg-accent/60"
			>
				<div className="min-w-0 flex-1 space-y-1">
					<p className="truncate font-medium leading-snug">{title}</p>
					{subtitle ? (
						<p className="truncate text-muted-foreground text-xs">{subtitle}</p>
					) : null}
					{meta ? (
						<div className="flex flex-wrap items-center gap-1.5 pt-0.5">
							{meta}
						</div>
					) : null}
				</div>
				{trailing ? null : (
					<ChevronRight className="size-4 shrink-0 text-muted-foreground" />
				)}
			</Link>
			{trailing}
		</div>
	);
}

/** Container: vertical stack on mobile, hidden from md up (table takes over). */
export function MobileList({ children }: { children: React.ReactNode }) {
	return <div className="space-y-2 md:hidden">{children}</div>;
}
