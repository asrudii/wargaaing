import { redirect } from "next/navigation";
import { Suspense } from "react";
import { WargaDetail } from "@/components/warga/warga-detail";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";

export default async function WargaDetailPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	const { id } = await params;
	return (
		<Suspense>
			<WargaDetail
				id={id}
				canManage={pengurusEfektif(session.user.role, session.user.status)}
			/>
		</Suspense>
	);
}
