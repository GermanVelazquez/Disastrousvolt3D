import Link from "next/link";
import { TiendaShell } from "@/components/TiendaShell";

export default function NotFound() {
  return (
    <TiendaShell>
    <div className="flex flex-col items-center gap-4 py-20 text-center">
      <h1 className="m-0 font-titulo text-[32px] font-extrabold">No encontramos esta página</h1>
      <p className="m-0 text-texto-2">Puede que el producto ya no esté disponible o que el link sea incorrecto.</p>
      <Link href="/" className="flex min-h-[46px] items-center rounded-pill bg-dorado px-6 font-extrabold text-texto hover:bg-dorado-hover">Volver al inicio</Link>
    </div>
    </TiendaShell>
  );
}
