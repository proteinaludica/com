import { Suspense } from "react";
import { PlanEditor } from "@/components/editor/PlanEditor";

export default function PisoPage() {
  return (
    <Suspense fallback={<p className="p-6 text-mut">A carregar…</p>}>
      <>
        <PlanEditor />
      </>
    </Suspense>
  );
}
