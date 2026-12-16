import { redirect } from "next/navigation";

/** Verification now lives as a tab inside the KK register (§7.4 UX rework). */
export default function VerifikasiPage() {
	redirect("/keluarga?tab=verifikasi");
}
