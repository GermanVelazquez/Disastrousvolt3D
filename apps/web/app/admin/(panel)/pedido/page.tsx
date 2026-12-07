import { Suspense } from "react";
import { PedidoDetalle } from "@/components/admin/PedidoDetalle";

export default function Page() {
  return (
    <Suspense fallback={<p role="status" className="py-10 text-center text-texto-2">Cargando…</p>}>
      <PedidoDetalle />
    </Suspense>
  );
}
