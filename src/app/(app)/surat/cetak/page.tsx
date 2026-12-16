import type { Metadata } from "next";
import { CetakSurat } from "@/components/surat/cetak-surat";
import { env } from "@/lib/config";
import "./print.css";

export const metadata: Metadata = {
	title: "Cetak Surat — Dayamekar",
	robots: { index: false, follow: false },
};

export default async function CetakPage({
	searchParams,
}: {
	searchParams: Promise<{ tiket?: string }>;
}) {
	const { tiket } = await searchParams;
	// QR harus menunjuk ke URL absolut supaya bisa dipindai dari kertas.
	// baseUrl() throw di produksi kalau NEXT_PUBLIC_BASE_URL kosong — lebih
	// baik gagal cetak daripada QR membawa domain lama tanpa terdeteksi.
	const baseUrl = env.baseUrl();

	return <CetakSurat tiket={tiket ?? ""} baseUrl={baseUrl} />;
}
