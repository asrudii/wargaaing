import { renderSVG } from "uqr";

/**
 * QR sebagai SVG inline. Dipilih daripada <img> data-URL PNG karena SVG tetap
 * tajam saat dicetak di resolusi printer apa pun, dan tidak butuh canvas.
 * uqr = 88 KB terpasang, tanpa dependency (bundle Hobby sudah 209 MB terpakai
 * googleapis — PRD §3.8).
 */
export function QrSvg({ value, size = 96 }: { value: string; size?: number }) {
	const svg = renderSVG(value, { border: 1 });
	return (
		<span
			// SVG dari uqr, isinya hanya path dari string yang kita sendiri bangun.
			// biome-ignore lint/security/noDangerouslySetInnerHtml: generated locally, no user HTML
			dangerouslySetInnerHTML={{ __html: svg }}
			style={{ width: size, height: size, display: "inline-block" }}
			aria-hidden="true"
		/>
	);
}
