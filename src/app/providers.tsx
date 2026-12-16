"use client";

import {
	isServer,
	QueryClient,
	QueryClientProvider,
} from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { type ReactNode, useEffect, useRef } from "react";
import { onRtChange } from "@/lib/tenant/rt-bus";

function makeQueryClient() {
	return new QueryClient({
		defaultOptions: {
			queries: {
				// Matched to server 60s Sheets snapshot cache (§5.3.3).
				staleTime: 60_000,
				gcTime: 30 * 60_000,
				// `retry: 2` dulu mengubah SATU kegagalan jadi TIGA permintaan.
				// Justru saat kuota baca Sheets (60/menit) sedang mepet — yaitu
				// satu-satunya saat permintaan gagal berombongan — percobaan
				// ulangnya menambah beban ke sumber yang sedang kewalahan dan
				// bikin makin gagal.
				//
				// Sekarang: galat 4xx TIDAK pernah diulang (401/403/404/422 tidak
				// akan sembuh dengan diulang, cuma bikin bising), dan sisanya
				// diulang sekali saja dengan jeda naik + acak supaya beberapa tab
				// yang gagal bersamaan tidak kembali serentak.
				retry: (gagalKe, galat) => {
					const status = (galat as { status?: number })?.status ?? 0;
					if (status >= 400 && status < 500) return false;
					return gagalKe < 1;
				},
				retryDelay: (gagalKe) =>
					Math.min(8_000, 1_000 * 2 ** gagalKe) + Math.random() * 500,
				// A pengurus keeping the panel open must see KK yang baru
				// didaftarkan warga (antrian verifikasi) tanpa reload manual.
				// Aman: refetch hanya jika data sudah stale (>60s) dan diserap
				// cache server 60s, jadi tak menambah baca Sheets tiap fokus.
				refetchOnWindowFocus: true,
				throwOnError: false,
			},
		},
	});
}

let browserQueryClient: QueryClient | undefined;

function getQueryClient() {
	if (isServer) return makeQueryClient();
	if (!browserQueryClient) browserQueryClient = makeQueryClient();
	return browserQueryClient;
}

export function Providers({ children }: { children: ReactNode }) {
	const queryClient = getQueryClient();
	const ref = useRef(queryClient);

	// Invalidate all queries when the RT switcher changes — in this tab and
	// in any other tab (superadmin with 2 tabs). Without the cross-tab leg,
	// the other tab keeps serving stale cached rows from the previous RT
	// because queryKeys like ["dashboard","ringkasan"] don't include the RT.
	useEffect(() => {
		const off = onRtChange(() => {
			ref.current.invalidateQueries();
		});
		return off;
	}, []);

	return (
		<QueryClientProvider client={queryClient}>
			<NuqsAdapter>{children}</NuqsAdapter>
			{process.env.NODE_ENV === "development" && (
				<ReactQueryDevtools initialIsOpen={false} />
			)}
		</QueryClientProvider>
	);
}
