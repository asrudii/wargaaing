"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { KeluargaForm } from "@/components/forms/keluarga-form";
import { Memuat, Peringatan } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { KeluargaCreateForm } from "@/lib/schemas/keluarga";
import type { PerbaikanData } from "@/lib/services/perbaikan";

/**
 * Halaman perbaikan KK untuk warga tanpa akun (alur #5, laporan 12 Sep).
 *
 * Warga membuka tautan dari pengurus, membaca catatan perbaikan, memperbaiki
 * datanya, lalu mengirim. Setelah terkirim KK kembali ke antrean verifikasi dan
 * tautannya mati sendiri (lihat perbaikan-token.ts).
 */
export function PerbaikanKk({ token }: { token: string }) {
	const url = `/api/v1/publik/perbaikan/${encodeURIComponent(token)}`;

	const { data, isLoading, error } = useQuery<PerbaikanData>({
		queryKey: ["perbaikan", token],
		queryFn: async () => {
			const res = await fetch(url);
			const body = await res.json().catch(() => null);
			if (!res.ok) {
				throw new Error(body?.error?.message ?? "Tautan tidak bisa dibuka.");
			}
			return body.data as PerbaikanData;
		},
		retry: false,
	});

	const kirim = useMutation({
		mutationFn: async (payload: unknown) => {
			const res = await fetch(url, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			});
			const body = await res.json().catch(() => null);
			if (!res.ok) {
				throw new Error(body?.error?.message ?? "Gagal mengirim perbaikan.");
			}
			return body.data;
		},
	});

	if (isLoading) {
		return <Memuat label="Memuat data…" className="py-16" />;
	}

	if (error || !data) {
		return (
			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<AlertTriangle className="size-5 text-destructive" />
						Tautan tidak bisa dibuka
					</CardTitle>
				</CardHeader>
				<CardContent className="space-y-3 text-sm">
					<p>
						{error instanceof Error ? error.message : "Tautan tidak dikenal."}
					</p>
					<Button asChild size="sm" variant="outline">
						<Link href="/cek-kk">Cek status KK</Link>
					</Button>
				</CardContent>
			</Card>
		);
	}

	if (kirim.isSuccess) {
		return (
			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<CheckCircle2 className="size-5 text-emerald-600" />
						Perbaikan terkirim
					</CardTitle>
				</CardHeader>
				<CardContent className="space-y-3 text-sm">
					<p>
						Data KK {data.no_kk} sudah dikirim ulang dan sekarang menunggu
						verifikasi pengurus RT.
					</p>
					<p className="text-muted-foreground">
						Tautan ini sudah tidak berlaku. Kalau pengurus meminta perbaikan
						lagi, kamu akan menerima tautan baru.
					</p>
					<Button asChild variant="outline" size="sm">
						<Link href="/cek-kk">Cek status KK</Link>
					</Button>
				</CardContent>
			</Card>
		);
	}

	// Pra-isi dengan data yang sekarang supaya warga hanya mengubah bagian yang
	// diminta, bukan mengetik ulang seluruh KK.
	const awal: Partial<KeluargaCreateForm> = {
		no_kk: data.no_kk,
		alamat: data.alamat,
		blok_gang: data.blok_gang,
		status_kepemilikan_rumah:
			data.status_kepemilikan_rumah as KeluargaCreateForm["status_kepemilikan_rumah"],
		no_telepon_kk: data.no_telepon_kk,
		email_kk: data.email_kk,
		anggota: data.anggota as KeluargaCreateForm["anggota"],
	};

	return (
		<div className="space-y-4">
			<Peringatan className="space-y-1">
				<p className="font-medium">Perbaikan data KK {data.no_kk}</p>
				<p>Catatan dari pengurus RT:</p>
				<p>
					{data.catatan_verifikasi ||
						"Pengurus RT meminta data keluarga ini diperbaiki."}
				</p>
			</Peringatan>
			<KeluargaForm
				publicMode
				hideRt
				noAi
				draftKey={`erte:draft:perbaikan:${token.slice(0, 12)}`}
				defaultValues={awal}
				onSubmitOverride={(payload) => kirim.mutate(payload)}
				submitPending={kirim.isPending}
				submitError={kirim.error instanceof Error ? kirim.error.message : null}
			/>
		</div>
	);
}
