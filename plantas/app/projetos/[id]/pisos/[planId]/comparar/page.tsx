import { Suspense } from "react";
import { ComparePage } from "@/components/compare/ComparePage";

export default function CompararPage() {
  return (
    <Suspense fallback={<p className="p-6 text-mut">A carregar…</p>}>
      <>
        <ComparePage />
      </>
    </Suspense>
  );
}
