import { Suspense } from "react";
import { View3DPage } from "@/components/view3d/View3DPage";

export default function Vista3DPage() {
  return (
    <Suspense fallback={<p className="p-6 text-mut">A carregar…</p>}>
      <View3DPage />
    </Suspense>
  );
}
