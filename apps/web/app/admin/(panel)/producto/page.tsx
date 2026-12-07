import { Suspense } from "react";
import { ProductoEditor } from "@/components/admin/ProductoEditor";

export default function Page() {
  return (
    <Suspense fallback={<p role="status" className="py-10 text-center text-texto-2">Cargando…</p>}>
      <ProductoEditor />
    </Suspense>
  );
}
