"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Save, XCircle, Zap } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Peringatan } from "@/components/shared/state";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Config = { baseUrl: string; model: string; hasApiKey: boolean };
type TestResult = {
	ok: boolean;
	error?: string;
	model?: string;
	latencyMs?: number;
};

/**
 * AI provider config form. scope="default" edits the org-wide default
 * (superadmin); scope="user" edits the caller's own provider override.
 */
export function AiSettingsForm({
	scope = "default",
}: {
	scope?: "default" | "user";
}) {
	const qc = useQueryClient();
	const qs = `?scope=${scope}`;
	const { data, isLoading } = useQuery<Config>({
		queryKey: ["ai-settings", scope],
		queryFn: async () => {
			const res = await fetch(`/api/v1/settings/ai${qs}`);
			if (!res.ok) throw new Error("Gagal memuat pengaturan");
			return res.json();
		},
	});

	const [baseUrl, setBaseUrl] = useState("");
	const [model, setModel] = useState("");
	const [apiKey, setApiKey] = useState("");
	const [result, setResult] = useState<TestResult | null>(null);

	// Seed local fields from server config once it loads.
	useEffect(() => {
		if (data) {
			setBaseUrl(data.baseUrl);
			setModel(data.model);
		}
	}, [data]);

	const save = useMutation({
		mutationFn: async () => {
			const res = await fetch(`/api/v1/settings/ai${qs}`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ baseUrl, model, apiKey: apiKey || undefined }),
			});
			const body = await res.json();
			if (!res.ok) throw new Error(body?.error ?? "Gagal menyimpan");
		},
		onSuccess: async () => {
			setApiKey("");
			await qc.invalidateQueries({ queryKey: ["ai-settings", scope] });
			toast.success("Pengaturan AI disimpan");
		},
		onError: (e: Error) => toast.error(e.message),
	});

	const test = useMutation({
		mutationFn: async () => {
			setResult(null);
			const res = await fetch("/api/v1/settings/ai/test", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ baseUrl, model, apiKey: apiKey || undefined }),
			});
			return (await res.json()) as TestResult;
		},
		onSuccess: (r) => {
			setResult(r);
			if (r.ok) toast.success("Koneksi AI berhasil");
			else toast.error("Koneksi gagal — cek detail.");
		},
		onError: (e: Error) => {
			setResult({ ok: false, error: e.message });
			toast.error(e.message);
		},
	});

	const canTest = apiKey.length > 0 || (data?.hasApiKey ?? false);

	return (
		// Isinya URL, nama model, dan key — pendek semua.
		<Card className="max-w-2xl">
			<CardHeader>
				<CardTitle>
					{scope === "default" ? "Provider AI Default" : "Provider AI Saya"}
				</CardTitle>
				<CardDescription>
					{scope === "default"
						? "Endpoint OpenAI-compatible (9router, OpenAI, Gemini, dll) yang dipakai semua user — termasuk form warga publik — kecuali user set sendiri. Disimpan di server, tak pernah dikirim ke browser."
						: "Provider AI pribadi kamu untuk scan KK. Kalau diisi lengkap, ini dipakai menggantikan default. Kosongkan untuk ikut default pengurus."}
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="space-y-1.5">
					<Label htmlFor="baseUrl">Base URL</Label>
					<Input
						id="baseUrl"
						value={baseUrl}
						disabled={isLoading}
						onChange={(e) => {
							setResult(null);
							setBaseUrl(e.target.value);
						}}
						placeholder="https://router.contoh.id/v1"
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="model">Model (vision)</Label>
					<Input
						id="model"
						value={model}
						disabled={isLoading}
						onChange={(e) => {
							setResult(null);
							setModel(e.target.value);
						}}
						placeholder="tabi"
					/>
					<p className="text-xs text-muted-foreground">
						Model wajib mendukung input gambar.
					</p>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor="apiKey">API Key</Label>
					<Input
						id="apiKey"
						type="password"
						value={apiKey}
						onChange={(e) => {
							setResult(null);
							setApiKey(e.target.value);
						}}
						placeholder={
							data?.hasApiKey
								? "•••••••• (tersimpan — isi untuk ganti)"
								: "sk-..."
						}
					/>
					{data?.hasApiKey ? (
						<p className="text-xs text-muted-foreground">
							Key tersimpan. Kosongkan bila tak ingin mengganti.
						</p>
					) : null}
				</div>

				{result ? (
					<div
						className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${
							result.ok
								? "border-green-300 bg-green-50 text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-200"
								: "border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
						}`}
					>
						{result.ok ? (
							<CheckCircle2 className="mt-0.5 size-4 shrink-0" />
						) : (
							<XCircle className="mt-0.5 size-4 shrink-0" />
						)}
						<div>
							{result.ok ? (
								<p className="font-medium">
									Terhubung ✓ · {result.model} · {result.latencyMs} ms
								</p>
							) : (
								<>
									<p className="font-medium">Gagal terhubung</p>
									<p className="break-words text-xs">{result.error}</p>
								</>
							)}
						</div>
					</div>
				) : null}

				<div className="flex flex-wrap gap-2 pt-1">
					<Button onClick={() => save.mutate()} disabled={save.isPending}>
						<Save className="size-4" />
						{save.isPending ? "Menyimpan…" : "Simpan"}
					</Button>
					<Button
						variant="secondary"
						onClick={() => test.mutate()}
						disabled={test.isPending || !canTest}
					>
						{test.isPending ? (
							<>
								<Loader2 className="size-4 animate-spin" /> Menguji…
							</>
						) : (
							<>
								<Zap className="size-4" /> Test Koneksi
							</>
						)}
					</Button>
				</div>

				<Peringatan className="text-xs">
					Foto KK berisi data pribadi (NIK, nama, alamat) dikirim ke provider AI
					yang dipilih. Pastikan provider tepercaya; untuk uji coba gunakan KK
					contoh.
				</Peringatan>
			</CardContent>
		</Card>
	);
}
