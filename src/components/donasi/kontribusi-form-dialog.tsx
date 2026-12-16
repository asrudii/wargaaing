"use client";

import {
	Check,
	CircleCheck,
	Clock,
	Copy,
	History,
	Loader2,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { GalatForm, Peringatan } from "@/components/shared/state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
	useKontribusiBuat,
	useKontribusiPublikBuat,
} from "@/lib/queries/donasi";
import {
	LABEL_METODE,
	METODE_PEMBAYARAN,
	type MetodePembayaran,
} from "@/lib/schemas/donasi";
import { cn } from "@/lib/utils";

/** Tanggal hari ini dalam WIB, format YYYY-MM-DD (patokan default form). */
function hariIniWib(): string {
	const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
	return wib.toISOString().slice(0, 10);
}

/**
 * Pilihan nominal cepat. Rentangnya sengaja dimulai dari Rp10 ribu: donasi RT
 * bukan penggalangan nasional, dan angka yang terlalu besar membuat warga
 * merasa sumbangan kecilnya tidak pantas.
 */
const NOMINAL_CEPAT = [10_000, 20_000, 50_000, 100_000, 200_000, 500_000];

/** "Rp50rb", "Rp1jt" — chip harus terbaca sekali lihat, bukan dieja penuh. */
function rupiahRingkas(n: number): string {
	if (n >= 1_000_000) return `Rp${n / 1_000_000}jt`;
	return `Rp${n / 1_000}rb`;
}

/**
 * Form "Saya mau berdonasi" (§6.4) — jalur tulis warga.
 *
 * Donasi yang dikirim TIDAK langsung masuk hitungan: statusnya MENUNGGU sampai
 * pengurus memverifikasi mutasi rekening. Teks di dialog menyatakan itu terus
 * terang supaya warga tidak mengira uangnya sudah tercatat.
 */
export function KontribusiFormDialog({
	idDonasi,
	open,
	onOpenChange,
	bankTujuan,
	nomorTujuan,
	slugRtPublik = null,
}: {
	idDonasi: string;
	open: boolean;
	onOpenChange: (v: boolean) => void;
	bankTujuan?: string;
	nomorTujuan?: string;
	/**
	 * Diisi HANYA oleh jalur TAMU (`/donasi-publik`): slug RT yang dipilih tamu.
	 *
	 * Kenapa lewat prop, bukan dibaca dari cookie/`useRt()`: tamu tidak punya
	 * RT terpilih, dan RT-nya harus datang dari pilihan yang ia lihat sendiri.
	 * Membaca cookie di sini akan mengambil RT pengurus yang kebetulan login di
	 * peramban yang sama — donasi tamu tercatat di RT yang tak pernah ia pilih.
	 *
	 * `null` = jalur warga biasa (sesi menentukan RT, seperti sebelumnya).
	 */
	slugRtPublik?: string | null;
}) {
	// Dua hook, satu yang aktif. Keduanya wajib dipanggil tanpa syarat (aturan
	// hook), jadi yang tidak dipakai dinonaktifkan lewat `enabled`/argumen —
	// bukan dengan `if` yang mengubah urutan hook antar-render.
	const simpanWarga = useKontribusiBuat();
	const simpanTamu = useKontribusiPublikBuat(slugRtPublik);
	const publik = slugRtPublik !== null;
	const simpan = publik ? simpanTamu : simpanWarga;
	const [nominal, setNominal] = useState("");
	const [tanggal, setTanggal] = useState(hariIniWib());
	// Default TRANSFER_BANK: itu jalur yang paling umum, dan sengaja TIDAK
	// dikosongkan — pilihan kosong memaksa warga memilih dan bikin gagal kirim.
	const [metode, setMetode] = useState<MetodePembayaran>("TRANSFER_BANK");
	const [nama, setNama] = useState("");
	const [tampil, setTampil] = useState(true);
	const [catatan, setCatatan] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	/**
	 * Baris yang BARU SAJA tersimpan. Selama ini terisi, dialog menampilkan
	 * nominal persis yang harus ditransfer (nominal + kode unik) — kode unik
	 * hanya berguna kalau warga melihatnya SEBELUM menutup dialog.
	 */
	const [tersimpan, setTersimpan] = useState<{
		kode_unik?: string;
		nominal_transfer?: string;
	} | null>(null);
	/**
	 * Penanda "baru saja disalin" per bidang. Dipisah supaya menyalin nominal
	 * tidak ikut mengubah label tombol rekening — dua tombol yang berubah
	 * bersamaan terbaca seperti keduanya baru diklik.
	 */
	const [disalin, setDisalin] = useState<"nominal" | "rekening" | null>(null);

	function tutup(v: boolean) {
		onOpenChange(v);
		if (!v) {
			setTersimpan(null);
			setDisalin(null);
		}
	}

	async function kirim() {
		setError(null);
		const n = Number(nominal);
		if (!Number.isInteger(n) || n <= 0) {
			setError("Nominal harus angka rupiah bulat lebih dari 0.");
			return;
		}
		setPending(true);
		try {
			const row = (await simpan.mutateAsync({
				idDonasi,
				nama_pemberi: nama,
				nominal: n,
				tanggal,
				metode_pembayaran: metode,
				tampilkan_nama: tampil,
				catatan_pemberi: catatan,
			})) as { kode_unik?: string; nominal_transfer?: string };
			setNominal("");
			setCatatan("");
			setTersimpan(row);
		} catch (e) {
			const pesan =
				(e as { response?: { data?: { error?: { message?: string } } } })
					?.response?.data?.error?.message ?? "Gagal menyimpan donasi.";
			setError(pesan);
		} finally {
			setPending(false);
		}
	}

	// Konfirmasi SELALU muncul setelah tersimpan, bukan hanya saat ada kode unik:
	// TUNAI tidak dapat kode unik, dan tanpa layar ini warga yang menyerahkan
	// uang tunai tidak melihat bukti apa pun bahwa donasinya tercatat.
	if (tersimpan) {
		const transfer = Number(tersimpan.nominal_transfer || 0);
		// `metode` sengaja tidak direset setelah simpan, jadi label di sini
		// mengikuti jalur yang benar-benar dipilih warga tadi.
		const bank = bankTujuan?.trim() ?? "";
		const nomor = nomorTujuan?.trim() ?? "";
		const adaTujuan = bank !== "" || nomor !== "";
		const labelTujuan =
			metode === "EWALLET"
				? "Kirim ke e-wallet"
				: metode === "QRIS_STATIS"
					? "Pindai QRIS RT"
					: "Transfer ke";
		return (
			<Dialog open={open} onOpenChange={tutup}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						{/* Ikon SEBARIS dengan judul — sebelumnya bertumpuk di atasnya
						    dan memakan tinggi dialog tanpa menambah informasi. */}
						<DialogTitle className="flex items-center gap-2">
							<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
								<CircleCheck className="size-5 text-primary" />
							</span>
							Terima kasih
						</DialogTitle>
						<DialogDescription>
							{transfer > 0
								? "Donasimu tercatat dan menunggu dicek pengurus. Transfer persis jumlah di bawah supaya pengurus bisa mencocokkannya dengan mutasi rekening."
								: "Donasimu tercatat dan menunggu dicek pengurus."}
						</DialogDescription>
						{/* Status ditulis sebagai badge, bukan cuma diselipkan di
						    kalimat: warga perlu tahu donasinya BELUM masuk hitungan
						    tanpa harus membaca ulang paragrafnya. */}
						<div className="flex">
							<Badge variant="secondary" className="gap-1.5 font-normal">
								<Clock className="size-3" />
								Menunggu dicek pengurus
							</Badge>
						</div>
					</DialogHeader>
					{transfer > 0 ? (
						<>
							<div className="space-y-3 rounded-lg bg-muted px-3 py-3">
								{/* Nominal DAN tujuan dalam satu kotak: warga menutup dialog ini
								    lalu langsung membuka aplikasi banknya, jadi keduanya harus
								    terbaca sekali lihat. Sebelumnya tujuan tidak ditampilkan
								    sama sekali di layar ini (Udi 2026-09-24). */}
								<div>
									<p className="text-center text-muted-foreground text-xs">
										Nominal yang harus ditransfer
									</p>
									<p className="text-center font-bold text-3xl tabular-nums tracking-tight">
										Rp{transfer.toLocaleString("id-ID")}
									</p>
									{/* Tombol salin: mengetik 6 digit nominal + kode unik di
									    m-banking itu rawan salah. Sekali salin, tak ada
									    nominal yang "hampir benar" lalu gagal dicocokkan
									    pengurus. */}
									<div className="mt-1 flex justify-center">
										<Button
											variant="ghost"
											size="sm"
											className="h-7 gap-1.5 px-2 text-xs"
											onClick={() => {
												navigator.clipboard?.writeText(String(transfer)).then(
													() => setDisalin("nominal"),
													() => setDisalin(null),
												);
											}}
										>
											<Copy className="size-3.5" />
											{disalin === "nominal" ? "Tersalin" : "Salin nominal"}
										</Button>
									</div>
								</div>
								{adaTujuan ? (
									<div className="border-t pt-2">
										<p className="text-center text-muted-foreground text-xs">
											{labelTujuan}
										</p>
										{/* Bank dan nomor sudah terpisah di sumbernya (form
										    pengurus), jadi di sini tinggal ditampilkan — tidak
										    ada lagi tebak-tebakan memisahkan string. */}
										{bank ? (
											<p className="text-center font-medium text-sm">{bank}</p>
										) : null}
										{nomor ? (
											<div className="mt-0.5 flex items-center justify-center gap-1">
												<p className="font-bold font-mono text-lg tabular-nums tracking-wide">
													{nomor}
												</p>
												<Button
													variant="ghost"
													size="icon"
													className="size-7 shrink-0"
													aria-label="Salin nomor rekening"
													onClick={() => {
														navigator.clipboard?.writeText(nomor).then(
															() => setDisalin("rekening"),
															() => setDisalin(null),
														);
													}}
												>
													{disalin === "rekening" ? (
														<Check className="size-3.5 text-primary" />
													) : (
														<Copy className="size-3.5" />
													)}
												</Button>
											</div>
										) : null}
									</div>
								) : null}
							</div>
							{adaTujuan ? null : (
								<Peringatan>
									Pengurus belum mencantumkan tujuan transfer untuk kegiatan
									ini. Hubungi pengurus RT sebelum mengirim uang.
								</Peringatan>
							)}
							{transfer > 0 && tersimpan.kode_unik ? (
								<>
									{/* Sisa kode unik dihitung dari nominal bulat yang
									    diminta, bukan dari nominal transfer — kalau tidak,
									    angkanya tidak cocok dengan yang tertulis di mutasi
									    dan justru bikin bingung. */}
									<p className="text-muted-foreground text-xs">
										Angka di belakang (Rp{tersimpan.kode_unik}) adalah penanda
										donasimu, bukan biaya tambahan. Transfer persis Rp
										{transfer.toLocaleString("id-ID")} — kalau nominalnya
										berubah, hubungi pengurus RT.
									</p>
								</>
							) : null}
						</>
					) : null}
					{/* "Mengerti" saja membuat alur ini buntu: warga menutup dialog dan
					    tidak punya petunjuk ke mana melihat apakah donasinya sudah
					    dicek (Udi 2026-09-24). Tombol utama sekarang mengantar ke
					    riwayat + statusnya. */}
					<DialogFooter className="gap-2 sm:gap-2">
						<Button variant="ghost" onClick={() => tutup(false)}>
							Tutup
						</Button>
						{/**
						 * TAMU TIDAK PUNYA RIWAYAT — tautan ke `/donasi-saya` akan
						 * membuangnya ke halaman masuk, dan itu terbaca seperti
						 * donasinya gagal. Gantinya: nomor kontak pengurus, supaya
						 * ia tetap punya cara menanyakan status donasinya.
						 */}
						{publik ? null : (
							<Button asChild>
								<Link href="/donasi-saya">
									<History className="size-4" />
									Lihat status donasi
								</Link>
							</Button>
						)}
					</DialogFooter>
				</DialogContent>
			</Dialog>
		);
	}

	return (
		<Dialog open={open} onOpenChange={tutup}>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Saya mau berdonasi</DialogTitle>
					<DialogDescription>
						{metode === "TUNAI"
							? "Serahkan uangnya ke pengurus RT, lalu catat di sini."
							: metode === "EWALLET"
								? "Kirim ke e-wallet RT, lalu catat di sini."
								: metode === "QRIS_STATIS"
									? "Pindai QRIS RT yang dibagikan pengurus, lalu catat di sini."
									: bankTujuan || nomorTujuan
										? `Transfer ke ${[bankTujuan, nomorTujuan].filter(Boolean).join(" ")}, lalu catat di sini.`
										: "Transfer ke rekening RT, lalu catat di sini."}{" "}
						Pengurus akan memeriksa dan mengonfirmasi.
					</DialogDescription>
				</DialogHeader>

				<div className="space-y-3">
					<div className="space-y-1.5">
						<Label htmlFor="k-nominal">Nominal (Rp)</Label>
						{/* Pilihan cepat + isian bebas, pola yang sama dipakai platform
						    donasi umum: mengetik "100000" di HP itu enam ketukan dan
						    gampang salah nol. Chip hanya MENGISI input di bawahnya —
						    satu sumber nilai, jadi tak ada keadaan "chip terpilih tapi
						    angkanya lain". */}
						<div className="flex flex-wrap gap-1.5">
							{NOMINAL_CEPAT.map((n) => (
								<button
									key={n}
									type="button"
									onClick={() => setNominal(String(n))}
									aria-pressed={nominal === String(n)}
									className={cn(
										"rounded-full border px-3 py-1 font-medium text-xs transition-colors",
										nominal === String(n)
											? "border-primary bg-primary text-primary-foreground"
											: "border-border text-muted-foreground hover:bg-accent",
									)}
								>
									{rupiahRingkas(n)}
								</button>
							))}
						</div>
						<Input
							id="k-nominal"
							inputMode="numeric"
							value={nominal}
							onChange={(e) => setNominal(e.target.value.replace(/[^\d]/g, ""))}
							placeholder="Atau ketik nominal lain"
						/>
						{nominal ? (
							<p className="text-muted-foreground text-xs tabular-nums">
								Rp{Number(nominal).toLocaleString("id-ID")}
							</p>
						) : null}
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="k-tanggal">Tanggal transfer</Label>
						<Input
							id="k-tanggal"
							type="date"
							value={tanggal}
							onChange={(e) => setTanggal(e.target.value)}
						/>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="k-metode">Metode pembayaran</Label>
						<Select
							value={metode}
							onValueChange={(v) => setMetode(v as MetodePembayaran)}
						>
							<SelectTrigger id="k-metode" className="h-11 w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent position="popper">
								{METODE_PEMBAYARAN.map((m) => (
									<SelectItem key={m} value={m}>
										{LABEL_METODE[m]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<p className="text-muted-foreground text-xs">
							Pengurus memakai ini untuk mencocokkan uang masuk.
						</p>
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="k-nama">Nama (opsional)</Label>
						<Input
							id="k-nama"
							value={nama}
							onChange={(e) => setNama(e.target.value)}
							placeholder="Nama sesuai rekening pengirim"
							maxLength={100}
						/>
					</div>
					<label className="flex items-start gap-2 text-sm">
						<input
							type="checkbox"
							className="mt-0.5"
							checked={!tampil}
							onChange={(e) => setTampil(!e.target.checked)}
						/>
						<span>
							Sembunyikan nama saya di daftar pemberi
							<span className="block text-muted-foreground text-xs">
								Nama tetap tercatat oleh pengurus untuk pemeriksaan.
							</span>
						</span>
					</label>
					<div className="space-y-1.5">
						<Label htmlFor="k-catatan">Catatan (opsional)</Label>
						<Textarea
							id="k-catatan"
							value={catatan}
							onChange={(e) => setCatatan(e.target.value)}
							placeholder="mis. transfer dari rekening istri"
							maxLength={200}
							rows={2}
						/>
					</div>

					<GalatForm pesan={error} />
				</div>

				<DialogFooter>
					<Button
						variant="ghost"
						onClick={() => onOpenChange(false)}
						disabled={pending}
					>
						Batal
					</Button>
					<Button onClick={kirim} disabled={pending}>
						{pending ? <Loader2 className="size-4 animate-spin" /> : null}
						Kirim
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
