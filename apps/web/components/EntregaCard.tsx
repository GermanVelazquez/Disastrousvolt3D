import type { Entrega } from "@dv/schema";

export function EntregaCard({ entrega: e }: { entrega: Entrega }) {
  return (
    <article className="flex flex-col gap-1.5 rounded-2xl border border-borde bg-superficie p-5">
      <h2 className="m-0 font-titulo text-lg font-extrabold">{e.nombre}</h2>
      <p className="m-0 text-[15px] text-texto-2">{e.descripcion}</p>
      <p className="m-0 text-[15px] font-extrabold text-link">{e.costoTexto}</p>
    </article>
  );
}
