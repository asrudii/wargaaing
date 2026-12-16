"use client";

import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { KeluargaForm } from "@/components/forms/keluarga-form";
import { Button } from "@/components/ui/button";

export function DaftarKkPublik({ aiEnabled = false }: { aiEnabled?: boolean }) {
	// Wilayah dikirim form (RT yang benar-benar dipilih warga). Sebelumnya layar
	// ini membaca NEXT_PUBLIC_RT/RW, jadi warga RT 01 diberi tahu datanya masuk
	// ke RT 02 hanya karena env produksi menyebut 02.
	const [done, setDone] = useState<false | { rt: string; rw: string }>(false);

	if (done) {
		return (
			<div className="mx-auto max-w-md space-y-4 py-16 text-center">
				<div className="mx-auto grid size-14 place-items-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
					<CheckCircle2 className="size-8" />
				</div>
				<h1 className="font-semibold text-2xl">Terima kasih!</h1>
				<p className="text-muted-foreground text-sm">
					Data keluarga kamu sudah terkirim dan akan ditinjau pengurus
					{done.rt ? ` RT ${done.rt}${done.rw ? `/RW ${done.rw}` : ""}` : ""}.
					Setelah diverifikasi, datanya masuk ke sistem. Kamu tidak perlu
					melakukan apa-apa lagi.
				</p>
				<Button onClick={() => setDone(false)} variant="outline">
					Kirim data keluarga lain
				</Button>
			</div>
		);
	}

	// RT dipilih DI DALAM form (step pertama, dalam card) — disamakan dengan
	// dashboard. Endpoint tanpa ?rt= di sini; form yang menempelkan pilihan.
	return (
		<div className="space-y-4">
			<KeluargaForm
				aiEnabled={aiEnabled}
				endpoint="/api/v1/publik/keluarga"
				publicMode
				onDone={(w) => setDone(w ?? { rt: "", rw: "" })}
			/>
		</div>
	);
}
