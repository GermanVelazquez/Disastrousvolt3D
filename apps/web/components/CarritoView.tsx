"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import type { Categoria, Config, Entrega, Producto } from "@dv/schema";
import { resolverLineas } from "@/lib/cart-core";
import { formatPrecio } from "@/lib/format";
import { cpParaCotizar, textoCotizacion, totalConEnvio } from "@/lib/envio";
import { CONSULTAS, linkWhatsApp, mensajePedido, validarDatos, type ConsultaId } from "@/lib/whatsapp";
import { armarCrearPedido, registrarPedido } from "@/lib/pedido-api";
import { bloqueoPedido } from "@/lib/tienda";
import { useCart } from "./cart-context";
import { ProductImage } from "./ProductImage";
import { CotizacionEnvio } from "./CotizacionEnvio";
import { useCotizacion } from "./useCotizacion";
import type { OpcionEnvio } from "@dv/schema";

type Props = { productos: Producto[]; categorias: Categoria[]; entregas: Entrega[]; config: Config };

const campo = "h-11 w-full rounded-[10px] border bg-crema-suave px-3 text-[15px] font-normal";

/** Sin entregas cargadas no se puede armar ningún pedido: se explica en vez de mostrar el formulario. */
export function CarritoView(props: Props) {
  if (props.entregas.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center">
        <h1 className="m-0 font-titulo text-[28px] font-extrabold">Tu carrito</h1>
        <p role="status" className="m-0 max-w-md text-texto-2">{bloqueoPedido(props.config.whatsappNumero, props.entregas)}</p>
        <Link href="/" className="flex min-h-[46px] items-center rounded-pill bg-dorado px-6 font-extrabold text-texto hover:bg-dorado-hover">Volver al inicio</Link>
      </div>
    );
  }
  return <CarritoConEntregas {...props} />;
}

function CarritoConEntregas({ productos, categorias, entregas, config }: Props) {
  const bloqueo = bloqueoPedido(config.whatsappNumero, entregas);
  const { lineas, listo, cambiarCantidad, quitar, vaciar } = useCart();
  const [entregaId, setEntregaId] = useState(entregas[0]?.id ?? "");
  const [nombre, setNombre] = useState("");
  const [localidad, setLocalidad] = useState("");
  const [cp, setCp] = useState("");
  // Por defecto, lo que casi todos preguntan.
  const [consultas, setConsultas] = useState<ConsultaId[]>(["envio", "plazo", "pago"]);
  const [consulta, setConsulta] = useState("");
  const [errores, setErrores] = useState<string[]>([]);
  const [preview, setPreview] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  /** Número del pedido ya registrado: si el cliente vuelve a tocar el botón no se duplica. */
  const [numeroPedido, setNumeroPedido] = useState<number | null>(null);
  /** Trampa para bots: un campo oculto que una persona nunca llena. */
  const [sitio, setSitio] = useState("");

  const items = resolverLineas(lineas, productos);
  const entrega = entregas.find((e) => e.id === entregaId) ?? entregas[0];
  const total = items.reduce((n, i) => n + i.subtotal, 0);
  const cpCotizar = entrega.cotizador === "andreani" ? cpParaCotizar(cp) : null;
  const cotizacion = useCotizacion(cpCotizar, items.map((i) => ({ productoId: i.producto.id, cantidad: i.cantidad })));
  const [tipoEnvio, setTipoEnvio] = useState<OpcionEnvio["tipo"] | null>(null);
  const respuesta = cpCotizar ? cotizacion.respuesta : null;
  const opciones = respuesta?.estado === "ok" ? respuesta.opciones : [];
  const envio = opciones.find((o) => o.tipo === tipoEnvio) ?? opciones.find((o) => o.tipo === "domicilio") ?? opciones[0] ?? null;
  const sinCobertura = respuesta?.estado === "sin-cobertura";
  const totalEnvio = totalConEnvio(total, envio);
  const datos = { nombre, entrega, localidad, cp, consultas, consulta, envio };
  const alternar = (id: ConsultaId) =>
    setConsultas((cs) => (cs.includes(id) ? cs.filter((c) => c !== id) : [...cs, id]));
  const mensaje = mensajePedido(items, datos);

  // Cualquier cambio de datos o de carrito invalida la vista previa ya mostrada.
  useEffect(() => {
    setPreview(false);
    setNumeroPedido(null);
  }, [lineas, entregaId, nombre, localidad, cp, consultas, consulta, envio]);

  if (!listo) return <p className="py-16 text-center text-texto-2" role="status">Cargando tu carrito…</p>;

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-20 text-center">
        <h1 className="m-0 font-titulo text-[28px] font-extrabold">Tu carrito está vacío</h1>
        <p className="m-0 text-texto-2">Sumá productos y armamos el pedido por WhatsApp.</p>
        <Link href="/" className="flex min-h-[46px] items-center rounded-pill bg-dorado px-6 font-extrabold text-texto hover:bg-dorado-hover">Ver productos</Link>
      </div>
    );
  }

  const onEnviar = () => {
    if (bloqueo) return;
    const e = validarDatos(datos);
    if (sinCobertura && respuesta) e.push(textoCotizacion(respuesta, cpCotizar ?? cp));
    setErrores(e);
    setPreview(e.length === 0);
  };

  const onConfirmar = async () => {
    if (enviando || bloqueo) return;
    setEnviando(true);
    // Se abre la ventana ya, dentro del clic (así el navegador no la bloquea), y recién cuando
    // vuelve el pedido registrado se le pone la dirección de WhatsApp con el número.
    const ventana = window.open("", "_blank");
    if (ventana) {
      ventana.opener = null;
      try {
        ventana.document.title = "Abriendo WhatsApp…";
        ventana.document.body.textContent = "Abriendo WhatsApp…";
      } catch {
        /* sin permiso para escribir: no importa */
      }
    }
    const numero = numeroPedido ?? (await registrarPedido({ ...armarCrearPedido(items, datos), sitio }));
    setNumeroPedido(numero);
    const url = linkWhatsApp(config.whatsappNumero, mensajePedido(items, { ...datos, numero: numero ?? undefined }));
    if (ventana && !ventana.closed) ventana.location.href = url;
    else window.location.assign(url); // ventana bloqueada o cerrada: se usa esta misma pestaña
    setEnviando(false);
    setEnviado(true);
  };

  const errDe = (clave: string) => errores.find((e) => e.toLowerCase().includes(clave));
  const eNombre = errDe("nombre");
  const eLoc = errDe("localidad");
  const eCp = errDe("postal");
  const borde = (e?: string) => (e ? "border-error" : "border-borde-campo");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="m-0 font-titulo text-[28px] font-extrabold">Tu carrito</h1>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-6">
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {items.map((i) => {
              const cat = categorias.find((c) => c.id === i.producto.categoria)!;
              return (
                <li key={i.indice} className="flex flex-wrap items-center gap-4 rounded-2xl border border-borde bg-superficie p-3">
                  <Link href={`/producto/${i.producto.id}`} className="flex-none">
                    <ProductImage producto={{ ...i.producto, colores: [i.color] }} categoria={cat} className="h-[84px] w-[84px] rounded-[10px]" cubeSize={52} />
                  </Link>
                  <div className="flex min-w-[180px] flex-1 flex-col gap-1">
                    <Link href={`/producto/${i.producto.id}`} className="flex font-extrabold text-texto max-md:min-h-[44px] max-md:items-center">{i.producto.titulo}</Link>
                    <span className="text-[13px] text-texto-2">
                      {i.color.nombre}{i.texto ? ` · "${i.texto}"` : ""}
                    </span>
                    <div className="flex items-center rounded-[10px] border border-borde-campo self-start">
                      <button type="button" aria-label={`Restar ${i.producto.titulo}`} onClick={() => cambiarCantidad(i.indice, i.cantidad - 1)} className="h-11 w-11 bg-transparent text-lg">−</button>
                      <span className="min-w-8 text-center font-extrabold" aria-live="polite">{i.cantidad}</span>
                      <button type="button" aria-label={`Sumar ${i.producto.titulo}`} onClick={() => cambiarCantidad(i.indice, i.cantidad + 1)} className="h-11 w-11 bg-transparent text-lg">+</button>
                    </div>
                  </div>
                  <span className="font-titulo text-lg font-extrabold">{formatPrecio(i.subtotal)}</span>
                  <button type="button" aria-label={`Quitar ${i.producto.titulo}`} onClick={() => quitar(i.indice)} className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-borde-campo bg-transparent text-texto-2 hover:text-error">
                    <Trash2 size={20} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>

          <section aria-labelledby="como" className="flex flex-col gap-3">
            <h2 id="como" className="m-0 font-titulo text-[22px] font-extrabold">¿Cómo lo recibís?</h2>
            <div role="radiogroup" aria-labelledby="como" className="grid gap-3 sm:grid-cols-2">
              {entregas.map((e) => {
                const sel = e.id === entrega.id;
                return (
                  <button
                    key={e.id}
                    type="button"
                    role="radio"
                    aria-checked={sel}
                    onClick={() => setEntregaId(e.id)}
                    className={"flex min-h-[44px] flex-col gap-1 rounded-2xl border-2 p-4 text-left text-texto " + (sel ? "border-texto bg-crema-suave-sel" : "border-borde bg-superficie")}
                  >
                    <span className="font-extrabold">{e.nombre}</span>
                    <span className="text-[13px] text-texto-2">{e.descripcion}</span>
                    <span className="text-sm font-extrabold text-link">{e.costoTexto}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section aria-label="Tus datos" className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5 text-sm font-extrabold">
              Nombre
              <input value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" aria-invalid={!!eNombre} aria-describedby={eNombre ? "err-nombre" : undefined} className={campo + " " + borde(eNombre)} />
              {eNombre ? <span id="err-nombre" className="text-[13px] font-semibold text-error">{eNombre}</span> : null}
            </label>
            {entrega.pideDireccion ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-sm font-extrabold">
                  Localidad
                  <input value={localidad} onChange={(e) => setLocalidad(e.target.value)} autoComplete="address-level2" aria-invalid={!!eLoc} aria-describedby={eLoc ? "err-loc" : undefined} className={campo + " " + borde(eLoc)} />
                  {eLoc ? <span id="err-loc" className="text-[13px] font-semibold text-error">{eLoc}</span> : null}
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-extrabold">
                  Código postal
                  <input value={cp} onChange={(e) => setCp(e.target.value)} autoComplete="postal-code" aria-invalid={!!eCp} aria-describedby={eCp ? "err-cp" : undefined} className={campo + " " + borde(eCp)} />
                  {eCp ? <span id="err-cp" className="text-[13px] font-semibold text-error">{eCp}</span> : null}
                </label>
              </div>
            ) : null}
            {entrega.pideDireccion && cpCotizar ? (
              <CotizacionEnvio estado={cotizacion} cp={cpCotizar} tipo={envio?.tipo ?? null} onTipo={setTipoEnvio} />
            ) : null}
          </section>

          <section aria-labelledby="consultas" className="flex flex-col gap-3">
            <h2 id="consultas" className="m-0 font-titulo text-[22px] font-extrabold">¿Qué nos querés consultar?</h2>
            <p className="m-0 text-sm text-texto-2">Tildá lo que quieras saber y te respondemos todo junto por WhatsApp.</p>
            <div className="flex flex-wrap gap-2">
              {CONSULTAS.filter((c) => !(c.id === "envio" && entrega.gratis)).map((c) => {
                const on = consultas.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => alternar(c.id)}
                    className={
                      "flex min-h-[44px] items-center gap-2 rounded-pill border px-4 text-sm font-bold " +
                      (on ? "border-texto bg-crema-suave-sel text-texto" : "border-borde-campo bg-superficie text-texto-2")
                    }
                  >
                    <span aria-hidden="true" className={"flex h-5 w-5 items-center justify-center rounded border text-xs " + (on ? "border-texto bg-texto text-dorado-claro" : "border-borde-campo")}>
                      {on ? "✓" : ""}
                    </span>
                    {c.etiqueta}
                  </button>
                );
              })}
            </div>
            <label className="flex flex-col gap-1.5 text-sm font-extrabold">
              Otra consulta (opcional)
              <textarea
                value={consulta}
                onChange={(e) => setConsulta(e.target.value)}
                rows={3}
                placeholder="Ej.: ¿lo pueden envolver para regalo? ¿puede ser con otro nombre?"
                className="min-h-[88px] w-full rounded-[10px] border border-borde-campo bg-crema-suave p-3 text-[15px] font-normal"
              />
            </label>
          </section>
        </div>

        <aside className="flex flex-col gap-3 rounded-2xl border border-borde bg-superficie p-5 lg:sticky lg:top-4" aria-label="Resumen del pedido">
          <h2 className="m-0 font-titulo text-xl font-extrabold">Resumen</h2>
          <div className="flex justify-between text-[15px]"><span>Productos</span><span>{formatPrecio(total)}</span></div>
          <div className="flex justify-between text-[15px]"><span>Envío</span><span>{entrega.gratis ? "Gratis" : envio ? formatPrecio(envio.precio) : "A confirmar por WhatsApp"}</span></div>
          <div className="flex justify-between border-t border-borde pt-3 font-titulo text-lg font-extrabold">
            <span>{totalEnvio !== null ? "Total" : "Total de productos"}</span>
            <span>{formatPrecio(totalEnvio ?? total)}</span>
          </div>

          <div aria-live="polite" role="alert" className={errores.length ? "rounded-[10px] bg-[#FBEAE8] p-3 text-sm text-error" : "sr-only"}>
            {errores.length > 0 ? (
              <>
                <b>Revisá estos datos:</b>
                <ul className="m-0 mt-1 pl-5">{errores.map((e) => <li key={e}>{e}</li>)}</ul>
              </>
            ) : null}
          </div>

          <button type="button" onClick={onEnviar} aria-disabled={sinCobertura || !!bloqueo} className={"min-h-[50px] rounded-xl border-0 px-4 text-base font-extrabold text-texto " + (sinCobertura || bloqueo ? "cursor-not-allowed bg-borde" : "bg-dorado hover:bg-dorado-hover")}>
            Enviar pedido por WhatsApp
          </button>
          {bloqueo ? <p role="note" className="m-0 text-sm text-texto-2">{bloqueo}</p> : null}

          {preview ? (
            <div className="flex flex-col gap-2 rounded-xl border border-borde-punteado bg-crema-suave p-3">
              <h3 className="m-0 text-sm font-extrabold">Así va a llegar tu mensaje</h3>
              <pre className="m-0 whitespace-pre-wrap font-cuerpo text-[13px] leading-snug">{numeroPedido !== null ? mensajePedido(items, { ...datos, numero: numeroPedido }) : mensaje}</pre>
              <p className="m-0 text-[13px] text-texto-2">Registramos tu pedido y le sumamos el número al mensaje.</p>
              <input
                type="text"
                name="sitio"
                value={sitio}
                onChange={(e) => setSitio(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="absolute -left-[9999px] h-px w-px opacity-0"
              />
              <button
                type="button"
                onClick={() => void onConfirmar()}
                disabled={enviando}
                className="flex min-h-[50px] items-center justify-center rounded-xl border-0 bg-dorado px-4 text-center font-extrabold text-texto hover:bg-dorado-hover disabled:opacity-70"
              >
                {enviando ? "Registrando tu pedido…" : "Confirmar y abrir WhatsApp"}
              </button>
            </div>
          ) : null}

          {enviado ? (
            <div className="flex flex-col gap-2 text-sm text-texto-2" role="status">
              <p className="m-0">Abrimos WhatsApp con tu pedido. Tu carrito sigue guardado por si querés volver.</p>
              <button type="button" onClick={() => { vaciar(); setEnviado(false); setPreview(false); }} className="min-h-[44px] rounded-[10px] border border-borde-campo bg-transparent px-3 font-extrabold text-texto">
                Vaciar carrito
              </button>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
