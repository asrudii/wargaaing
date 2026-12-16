"use client";

import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import {
	batasTanggalLahir,
	formatTanggalId,
	keIso,
	keTanggal,
} from "@/lib/services/tanggal";
import { cn } from "@/lib/utils";

/**
 * Pemilih tanggal lahir: tombol + kalender (react-day-picker lewat Calendar
 * shadcn). Dipilih ketimbang `<input type="date">` karena tampilan tanggal
 * native berbeda-beda antar browser/HP dan tidak bisa memberi batas bawah
 * 1900 yang seragam; kalender ini sama di mobile maupun desktop dan masa
 * depan langsung diblokir (laporan 12 Sep).
 *
 * Nilai yang dikeluarkan selalu YYYY-MM-DD, sama seperti input sebelumnya,
 * jadi skema dan API tidak berubah.
 */
export function TanggalPicker({
	id,
	value,
	onChange,
	onBlur,
	batasBawah,
	batasAtas,
	invalid,
	describedBy,
	className,
}: {
	id?: string;
	value: string;
	onChange: (iso: string) => void;
	onBlur?: () => void;
	batasBawah?: Date;
	batasAtas?: Date;
	invalid?: boolean;
	describedBy?: string;
	className?: string;
}) {
	const [open, setOpen] = useState(false);
	const batas = batasTanggalLahir();
	const dipilih = keTanggal(value);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					id={id}
					type="button"
					variant="outline"
					aria-describedby={describedBy}
					aria-invalid={invalid || undefined}
					onBlur={onBlur}
					className={cn(
						"h-9 w-full justify-start font-normal",
						!value && "text-muted-foreground",
						invalid && "border-destructive",
						className,
					)}
				>
					<CalendarDays className="size-4" />
					{value ? formatTanggalId(value) : "Pilih tanggal"}
				</Button>
			</PopoverTrigger>
			<PopoverContent className="w-auto p-0" align="start">
				<Calendar
					mode="single"
					autoFocus
					defaultMonth={dipilih ?? batas.batasAtas}
					selected={dipilih ?? undefined}
					onSelect={(d) => {
						if (!d) return;
						onChange(keIso(d));
						setOpen(false);
					}}
					disabled={[
						{ before: batasBawah ?? batas.batasBawah },
						{ after: batasAtas ?? batas.batasAtas },
					]}
				/>
			</PopoverContent>
		</Popover>
	);
}
