import { Badge } from "@/components/ui/badge";

/** Verification-status color tokens, shared by directory + verification views. */
const STATUS_TONE: Record<string, string> = {
	TERVERIFIKASI:
		"bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
	"MENUNGGU VERIFIKASI":
		"bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
	"PERLU DIVERIFIKASI":
		"bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
	"PERLU PERBAIKAN":
		"bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
	DRAFT: "bg-muted text-muted-foreground",
	ARSIP: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status }: { status: string }) {
	return (
		<Badge variant="secondary" className={STATUS_TONE[status] ?? ""}>
			{status}
		</Badge>
	);
}
