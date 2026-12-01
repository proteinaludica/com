import { Suspense } from "react";
import { OrcamentosPage } from "@/components/renovacao/OrcamentosPage";

export default function RenovacaoPage() {
  return (
    <Suspense fallback={<p className="p-6 text-mut">A carregar…</p>}>
      <>
        <OrcamentosPage />
      </>
    </Suspense>
  );
}
