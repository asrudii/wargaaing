"use client";

import { useQuery } from "@tanstack/react-query";
import { api, useRt, withRtParam } from "@/lib/api/client";
import type { Ringkasan } from "@/lib/services/dashboard";
import { qk } from "./keys";

/** Dashboard summary tiles (§7.6). Aggregates all RTs if no specific RT selected. */
export function useRingkasan() {
	const rt = useRt();
	return useQuery({
		queryKey: qk.dashboard(rt),
		queryFn: async () =>
			(await api.get(
				withRtParam("/dashboard/ringkasan", rt),
			)) as unknown as Ringkasan,
	});
}
