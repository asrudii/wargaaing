import { QrSvg } from "@/components/surat/qr-svg";
import { rtConfig } from "@/lib/config";
import { JENIS_SURAT } from "@/lib/schemas/surat";
import { tanggalBerlaku } from "@/lib/services/surat-nomor";

type Row = Record<string, string>;

const BULAN = [
	"Januari",
	"Februari",
	"Maret",
	"April",
	"Mei",
	"Juni",
	"Juli",
	"Agustus",
	"September",
	"Oktober",
	"November",
	"Desember",
];

function tanggalPanjang(iso: string): string {
	if (!iso) return "—";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return "—";
	return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

/** Paragraf pembuka & isi per jenis surat. */
function isiSurat(r: Row): { judul: string; isi: string } {
	const nama = r.nama_pemohon;
	switch (r.jenis_surat) {
		case JENIS_SURAT.DOMISILI:
			return {
				judul: "SURAT KETERANGAN DOMISILI",
				isi: `Bahwa yang bersangkutan benar-benar warga yang berdomisili di wilayah RT ${r.rt} RW ${r.rw} ${r.kelurahan_desa}, Kecamatan ${r.kecamatan}, dan tercatat dalam data kependudukan setempat.`,
			};
		case JENIS_SURAT.SKTM:
			return {
				judul: "SURAT KETERANGAN TIDAK MAMPU",
				isi: `Bahwa berdasarkan pengamatan dan data yang ada pada kami, ${nama} termasuk warga yang kurang mampu secara ekonomi. Surat keterangan ini diberikan sebagai pengantar untuk diproses lebih lanjut oleh pihak yang berwenang.`,
			};
		case JENIS_SURAT.SKCK:
			return {
				judul: "SURAT PENGANTAR SKCK",
				isi: `Bahwa yang bersangkutan adalah warga RT ${r.rt} RW ${r.rw} yang berkelakuan baik dan tidak pernah tersangkut perkara yang kami ketahui. Surat ini dibuat sebagai pengantar permohonan Surat Keterangan Catatan Kepolisian (SKCK).`,
			};
		default:
			return {
				judul: "SURAT PENGANTAR",
				isi: `Bahwa yang bersangkutan adalah warga RT ${r.rt} RW ${r.rw} ${r.kelurahan_desa}. Surat pengantar ini dibuat untuk dipergunakan sebagaimana keperluan yang tercantum di bawah.`,
			};
	}
}

function Baris({ label, nilai }: { label: string; nilai: string }) {
	return (
		<tr>
			<td style={{ verticalAlign: "top", paddingRight: 8, width: "35%" }}>
				{label}
			</td>
			<td style={{ verticalAlign: "top", width: "3%" }}>:</td>
			<td style={{ verticalAlign: "top", fontWeight: 600 }}>{nilai || "—"}</td>
		</tr>
	);
}

/**
 * Badan surat siap cetak (PRD §4.6).
 *
 * Blok tanda tangan basah + ruang cap WAJIB ada dan tidak boleh dihilangkan:
 * approval di aplikasi ini bukan tanda tangan elektronik tersertifikasi
 * (PP 71/2019 Pasal 60), jadi keabsahan tetap datang dari ttd + cap RT.
 */
export function SuratPaper({ r, baseUrl }: { r: Row; baseUrl: string }) {
	const { judul, isi } = isiSurat(r);
	const terbit = r.tanggal_terbit || "";
	const berlaku = terbit ? tanggalBerlaku(new Date(terbit)).toISOString() : "";
	const urlVerif = `${baseUrl}/verifikasi-surat/${r.kode_verifikasi}`;
	const alamatLengkap = [r.alamat, r.blok_gang].filter(Boolean).join(", ");

	return (
		<article className="surat-paper">
			{/* Kop teks tanpa logo — RT belum menyediakan berkas kop resmi. */}
			<header style={{ textAlign: "center", lineHeight: 1.35 }}>
				<div style={{ fontSize: "13pt", fontWeight: 700 }}>
					PENGURUS RUKUN TETANGGA {r.rt} RUKUN WARGA {r.rw}
				</div>
				<div style={{ fontSize: "12pt" }}>
					{r.kelurahan_desa.toUpperCase()} — KECAMATAN{" "}
					{r.kecamatan.toUpperCase()}
				</div>
				<div style={{ fontSize: "10pt" }}>
					{(() => {
						// Kota/provinsi dari record lebih diutamakan; registry belum
						// menyimpan kolomnya, jadi env masih dipakai sebagai bawaan.
						const kota = r.kabupaten_kota || rtConfig.kabupaten_kota;
						const prov = r.provinsi || rtConfig.provinsi || "";
						return kota ? `${kota.toUpperCase()}, ${prov.toUpperCase()}` : null;
					})()}
				</div>
				<hr
					style={{
						border: 0,
						borderTop: "3px double #000",
						margin: "8px 0 4px",
					}}
				/>
			</header>

			<div style={{ textAlign: "center", margin: "18px 0 4px" }}>
				<div
					style={{
						fontSize: "13pt",
						fontWeight: 700,
						textDecoration: "underline",
						letterSpacing: "0.5px",
					}}
				>
					{judul}
				</div>
				<div style={{ fontSize: "11pt" }}>Nomor: {r.nomor_surat || "—"}</div>
			</div>

			<p style={{ marginTop: 18 }}>
				Yang bertanda tangan di bawah ini, Ketua RT {r.rt} RW {r.rw}{" "}
				{r.kelurahan_desa}, Kecamatan {r.kecamatan}, dengan ini menerangkan
				bahwa:
			</p>

			<table
				style={{
					width: "100%",
					borderCollapse: "collapse",
					margin: "12px 0 12px 24px",
				}}
			>
				<tbody>
					<Baris label="Nama Lengkap" nilai={r.nama_pemohon} />
					<Baris label="NIK" nilai={r.nik_pemohon} />
					<Baris
						label="Tempat/Tanggal Lahir"
						nilai={[r.tempat_lahir, tanggalPanjang(r.tanggal_lahir)]
							.filter((x) => x && x !== "—")
							.join(", ")}
					/>
					<Baris label="Jenis Kelamin" nilai={r.jenis_kelamin} />
					<Baris label="Agama" nilai={r.agama} />
					<Baris label="Status Perkawinan" nilai={r.status_perkawinan} />
					<Baris label="Pekerjaan" nilai={r.pekerjaan} />
					<Baris label="Kewarganegaraan" nilai={r.kewarganegaraan} />
					<Baris label="Alamat" nilai={alamatLengkap} />
					<Baris label="No. Kartu Keluarga" nilai={r.no_kk} />
				</tbody>
			</table>

			<p>{isi}</p>

			<p style={{ marginTop: 12 }}>
				Surat ini dipergunakan untuk keperluan: <strong>{r.keperluan}</strong>
			</p>

			<p style={{ marginTop: 12 }}>
				Demikian surat keterangan ini dibuat dengan sebenarnya untuk dapat
				dipergunakan sebagaimana mestinya.
			</p>

			<SuratTtd terbit={terbit} berlaku={berlaku} r={r} urlVerif={urlVerif} />
		</article>
	);
}

function SuratTtd({
	terbit,
	berlaku,
	r,
	urlVerif,
}: {
	terbit: string;
	berlaku: string;
	r: Row;
	urlVerif: string;
}) {
	return (
		<>
			<div
				className="surat-ttd"
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "flex-end",
					marginTop: 28,
					gap: 16,
				}}
			>
				<div style={{ fontSize: "9pt", lineHeight: 1.4 }}>
					<QrSvg value={urlVerif} size={84} />
					<div style={{ marginTop: 2 }}>
						Kode: <strong>{r.kode_verifikasi}</strong>
					</div>
					<div>Periksa keaslian di:</div>
					<div>{urlVerif.replace(/^https?:\/\//, "")}</div>
				</div>

				<div style={{ textAlign: "center", minWidth: "6.5cm" }}>
					<div>
						{r.kelurahan_desa}, {tanggalPanjang(terbit)}
					</div>
					<div>
						Ketua RT {r.rt} RW {r.rw}
					</div>
					{/* Ruang tanda tangan basah + cap. Tidak boleh dihilangkan. */}
					<div style={{ height: "2.6cm" }} />
					<div
						style={{
							borderTop: "1px solid #000",
							paddingTop: 2,
							fontWeight: 600,
						}}
					>
						(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)
					</div>
					<div style={{ fontSize: "9pt" }}>Tanda tangan dan cap RT</div>
				</div>
			</div>

			<footer
				style={{
					marginTop: 20,
					borderTop: "1px solid #999",
					paddingTop: 6,
					fontSize: "8.5pt",
					lineHeight: 1.45,
				}}
			>
				<p style={{ margin: 0 }}>
					Surat ini <strong>baru sah setelah ditandatangani dan dicap</strong>{" "}
					oleh Ketua RT. Lembar tanpa tanda tangan basah tidak berlaku.
				</p>
				{berlaku ? (
					<p style={{ margin: 0 }}>
						Berlaku sampai <strong>{tanggalPanjang(berlaku)}</strong> (30 hari
						sejak diterbitkan).
					</p>
				) : null}
			</footer>
		</>
	);
}
