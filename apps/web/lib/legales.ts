export type Legal = { slug: string; titulo: string; parrafos: { h?: string; t: string }[] };

export const BORRADOR = "Borrador: revisá este texto antes de publicar";

export const LEGALES: Legal[] = [
  {
    slug: "como-comprar",
    titulo: "Cómo comprar",
    parrafos: [
      { h: "1. Elegí tus productos", t: "Navegá las categorías, elegí el color y, si el producto lo permite, escribí el texto a personalizar. Agregalo al carrito o pedilo directamente desde la página del producto." },
      { h: "2. Armá el pedido", t: "En el carrito elegí cómo querés recibirlo y completá tu nombre (y localidad y código postal si es con envío). Vas a ver el mensaje antes de enviarlo." },
      { h: "3. Confirmá por WhatsApp", t: "Te abrimos WhatsApp con el pedido ya escrito. Nosotros te confirmamos el costo de envío, la fecha estimada y las formas de pago." },
      { h: "4. Preparación", t: "Cada producto se imprime a pedido, por eso puede haber un tiempo de producción. Los productos con retiro inmediato están disponibles para retirar." },
    ],
  },
  {
    slug: "privacidad",
    titulo: "Política de privacidad",
    parrafos: [
      { h: "Qué datos usamos", t: "Solo los que escribís al hacer un pedido: nombre, localidad, código postal y tu consulta opcional. No pedimos teléfono ni dirección en el sitio." },
      { h: "Para qué los usamos", t: "Únicamente para preparar, cotizar y coordinar la entrega de tu pedido por WhatsApp." },
      { h: "Dónde se guardan", t: "Tu carrito se guarda en tu propio navegador. Los datos del pedido viajan en el mensaje de WhatsApp y, si la tienda lo tiene activado, se registran en una planilla privada de la tienda." },
      { h: "Tus derechos", t: "Podés pedirnos por WhatsApp que consultemos, corrijamos o eliminemos tus datos en cualquier momento." },
    ],
  },
  {
    slug: "terminos",
    titulo: "Términos y condiciones",
    parrafos: [
      { h: "Precios", t: "Los precios están en pesos argentinos y pueden cambiar sin aviso. El precio final del pedido se confirma por WhatsApp." },
      { h: "Envíos", t: "El costo y el plazo de envío se informan según la forma de entrega elegida y tu código postal. Ver la sección Envíos." },
      { h: "Productos personalizados", t: "Los productos con texto personalizado se fabrican a pedido. Revisá bien el texto antes de confirmar: no se aceptan cambios una vez iniciada la impresión." },
      { h: "Colores y medidas", t: "Los colores pueden variar levemente respecto de las fotos y las medidas pueden tener pequeñas diferencias propias de la impresión 3D." },
      { h: "Garantía y cambios", t: "Si el producto llega con un defecto de fabricación, escribinos por WhatsApp y lo resolvemos." },
    ],
  },
  {
    slug: "arrepentimiento",
    titulo: "Derecho de arrepentimiento",
    parrafos: [
      { h: "Tu derecho", t: "Si compraste a distancia podés revocar la compra dentro de los 10 días corridos desde que recibiste el producto, sin costo y sin explicar el motivo." },
      { h: "Cómo hacerlo", t: "Tocá el botón de arrepentimiento (acá abajo o en el pie de cualquier página). Se abre WhatsApp con la solicitud ya escrita: completá tu nombre y el número de pedido, y te respondemos con los pasos para la devolución." },
      { h: "Excepciones", t: "Los productos personalizados a pedido pueden quedar excluidos del derecho de revocación según la normativa vigente. Revisá este punto con un profesional." },
    ],
  },
];

export const legalPorSlug = (slug: string): Legal | undefined => LEGALES.find((l) => l.slug === slug);
