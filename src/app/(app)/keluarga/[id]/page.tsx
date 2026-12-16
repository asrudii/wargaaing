import { redirect } from "next/navigation";
import { KeluargaDetail } from "@/components/keluarga/keluarga-detail";
import { auth } from "@/lib/auth";
import { pengurusEfektif } from "@/lib/auth/roles";

export default async function KeluargaDetailPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const session = await auth();
	if (!session?.user) redirect("/masuk");
	const { id } = await params;

	return (
		<div className="space-y-6">
			<KeluargaDetail
				id={id}
				canManage={pengurusEfektif(session.user.role, session.user.status)}
			/>
		</div>
	);
}
