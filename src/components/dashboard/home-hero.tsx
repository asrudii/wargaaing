import { labelWilayah, type WilayahAktif } from "@/lib/tenant/wilayah";

function initials(name: string): string {
	return (
		name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((w) => w[0]?.toUpperCase())
			.join("") || "?"
	);
}

function greeting(h: number): string {
	if (h < 11) return "Selamat pagi";
	if (h < 15) return "Selamat siang";
	if (h < 19) return "Selamat sore";
	return "Selamat malam";
}

/**
 * Nama peran untuk label hero. `rw` tampil sebagai "RW" (huruf besar) supaya
 * sejajar dengan "Superadmin"/"Ketua", dan supaya label wilayahnya tidak
 * berbunyi "rw · RW 03" — huruf kecil + "RW" dua kali, tanpa info RT.
 */
const LABEL_PERAN: Record<string, string> = {
	rw: "RW",
	superadmin: "Superadmin",
	ketua: "Ketua",
	sekretaris: "Sekretaris",
	warga: "Warga",
};

/**
 * Label lokasi hero.
 *
 * `labelWilayah` untuk akun `rw` mengembalikan `nama` = "RW 03" (wilayah, bukan
 * RT — `rw` tidak terikat satu RT). Digabung buta dengan label peran jadi
 * "RW · RW 03": "RW" dua kali, tanpa info berguna. Jadi untuk `rw` pakai label
 * wilayahnya saja.
 */
function labelLokasi(role: string, wilayah: WilayahAktif): string {
	const w = labelWilayah(wilayah);
	if (role === "rw") return w;
	return `${LABEL_PERAN[role] ?? role} · ${w}`;
}

/**
 * Home hero: greeting + avatar + date in a tinted card. Server component —
 * date is computed in WIB (the RT's timezone) so it's stable per request.
 */
export function HomeHero({
	name,
	role,
	wilayah,
}: {
	name: string;
	role: string;
	/** Wilayah RT aktif — dari registry, BUKAN env build-time (bug label 12 Sep). */
	wilayah: WilayahAktif;
}) {
	const now = new Date();
	const wib = new Date(now.getTime() + 7 * 3600_000); // UTC+7
	const hour = wib.getUTCHours();
	const tanggal = new Intl.DateTimeFormat("id-ID", {
		weekday: "long",
		day: "numeric",
		month: "long",
		year: "numeric",
		timeZone: "Asia/Jakarta",
	}).format(now);
	const first = name.split(" ")[0];

	return (
		<div className="overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/10 via-card to-card p-5">
			<div className="flex items-center gap-4">
				<div className="grid size-12 shrink-0 place-items-center rounded-full bg-primary font-semibold text-lg text-primary-foreground">
					{initials(name)}
				</div>
				<div className="min-w-0">
					<p className="text-muted-foreground text-sm">{greeting(hour)},</p>
					<h1 className="truncate font-semibold text-xl">{first}</h1>
					<p className="mt-0.5 text-muted-foreground text-xs capitalize">
						{labelLokasi(role, wilayah)}
					</p>
				</div>
			</div>
			<p className="mt-4 text-muted-foreground text-xs">{tanggal}</p>
		</div>
	);
}
