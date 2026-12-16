"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Memuat } from "@/components/shared/state";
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

type Branding = { name: string; tagline: string; logoUrl: string };

/** Superadmin form: app name + tagline + logo URL (global branding). */
export function BrandingForm() {
	const qc = useQueryClient();
	const { data, isLoading } = useQuery<Branding>({
		queryKey: ["branding"],
		queryFn: async () => {
			const res = await fetch("/api/v1/settings/branding");
			if (!res.ok) throw new Error("Gagal memuat branding");
			const j = await res.json();
			return j.data as Branding;
		},
	});

	const [name, setName] = useState("");
	const [tagline, setTagline] = useState("");
	const [logoUrl, setLogoUrl] = useState("");

	useEffect(() => {
		if (data) {
			setName(data.name);
			setTagline(data.tagline);
			setLogoUrl(data.logoUrl);
		}
	}, [data]);

	const save = useMutation({
		mutationFn: async () => {
			const res = await fetch("/api/v1/settings/branding", {
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					name: name.trim(),
					tagline: tagline.trim(),
					logoUrl: logoUrl.trim(),
				}),
			});
			const j = await res.json();
			if (!res.ok) throw new Error(j?.error?.message ?? "Gagal menyimpan");
			return j.data as Branding;
		},
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ["branding"] });
			toast.success("Branding tersimpan. Refresh halaman untuk melihat.");
		},
		onError: (e) => toast.error(e.message),
	});

	if (isLoading) {
		return (
			<Card>
				<CardContent className="p-6">
					<Memuat />
				</CardContent>
			</Card>
		);
	}

	return (
		<Card>
			<CardHeader>
				<CardTitle>Nama &amp; Logo Aplikasi</CardTitle>
				<CardDescription>
					Nama tampil di navbar, splash, dan judul tab browser. Logo kosong =
					bawaan (/logo.png). URL logo harus path internal /uploads/.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="space-y-2">
					<Label htmlFor="branding-name">Nama aplikasi</Label>
					<Input
						id="branding-name"
						placeholder="Dayamekar"
						value={name}
						onChange={(e) => setName(e.target.value)}
						maxLength={40}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="branding-tagline">Subjudul</Label>
					<Input
						id="branding-tagline"
						placeholder="Layanan Wargi Daya Mekar"
						value={tagline}
						onChange={(e) => setTagline(e.target.value)}
						maxLength={80}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="branding-logo">URL logo (opsional)</Label>
					<Input
						id="branding-logo"
						value={logoUrl}
						onChange={(e) => setLogoUrl(e.target.value)}
						placeholder="/uploads/logo.png"
					/>
				</div>
				<Button
					onClick={() => save.mutate()}
					disabled={save.isPending || !name.trim()}
				>
					<Save className="size-4" />
					{save.isPending ? "Menyimpan…" : "Simpan"}
				</Button>
			</CardContent>
		</Card>
	);
}
