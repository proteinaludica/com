import { Suspense } from "react";
import { ProjectView } from "@/components/ProjectView";

export default function ProjetoPage() {
  return (
    <Suspense fallback={<p className="p-6 text-mut">A carregar…</p>}>
      <>
        <ProjectView />
      </>
    </Suspense>
  );
}
