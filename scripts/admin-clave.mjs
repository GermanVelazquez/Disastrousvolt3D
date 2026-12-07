// Genera ADMIN_CLAVE_HASH (PBKDF2-SHA256) y un SESION_SECRETO nuevo para el login del panel.
//
//   pnpm admin:clave                 → pide la contraseña con la entrada oculta (dos veces)
//   echo "mi-clave" | pnpm admin:clave → la lee de stdin (útil para automatizar)
//   pnpm admin:clave --iteraciones N → costo del hash (por defecto el de ITERACIONES_PBKDF2; máx. 100000 en Workers)
//
// No escribe nada en disco: imprime los valores y cómo cargarlos como secretos de Cloudflare.
// Requiere Node 22.6+ (importa el TypeScript de packages/api con "type stripping").
import { randomBytes } from "node:crypto";
import { hashearClave, ITERACIONES_PBKDF2, MAX_ITERACIONES_PBKDF2 } from "../packages/api/src/clave.ts";

const MIN_CARACTERES = 12;
const MAX_CARACTERES = 200; // el login rechaza claves más largas

function fallar(mensaje) {
  process.stderr.write(`Error: ${mensaje}\n`);
  process.exit(1);
}

function leerIteraciones(argv) {
  const i = argv.indexOf("--iteraciones");
  if (i === -1) return ITERACIONES_PBKDF2;
  const n = Number(argv[i + 1]);
  if (!Number.isInteger(n) || n < 1 || n > MAX_ITERACIONES_PBKDF2) fallar(`--iteraciones debe ser un entero entre 1 y ${MAX_ITERACIONES_PBKDF2}.`);
  return n;
}

async function leerStdin() {
  const partes = [];
  for await (const p of process.stdin) partes.push(p);
  return Buffer.concat(partes).toString("utf8").replace(/[\r\n]+$/, "");
}

/** Pide un texto sin mostrarlo (modo raw). Enter confirma, Ctrl+C cancela, Backspace borra. */
function pedirOculto(pregunta) {
  return new Promise((resolver) => {
    process.stderr.write(pregunta);
    let texto = "";
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding("utf8");
    const alDato = (chunk) => {
      for (const c of chunk) {
        if (c === "\r" || c === "\n") {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off("data", alDato);
          process.stderr.write("\n");
          return resolver(texto);
        }
        if (c === "\u0003") {
          process.stdin.setRawMode(false);
          process.stderr.write("\nCancelado.\n");
          process.exit(130);
        }
        if (c === "\u007f" || c === "\b") texto = [...texto].slice(0, -1).join("");
        else texto += c;
      }
    };
    process.stdin.on("data", alDato);
  });
}

async function main() {
  const iteraciones = leerIteraciones(process.argv.slice(2));
  let clave;
  if (process.stdin.isTTY) {
    clave = await pedirOculto("Contraseña del panel (no se muestra): ");
    if ([...clave].length >= MIN_CARACTERES) {
      const otra = await pedirOculto("Repetila para confirmar: ");
      if (otra !== clave) fallar("las contraseñas no coinciden.");
    }
  } else {
    clave = await leerStdin();
  }

  const largo = [...clave].length;
  if (largo < MIN_CARACTERES) fallar(`la contraseña debe tener al menos ${MIN_CARACTERES} caracteres (tiene ${largo}).`);
  if (largo > MAX_CARACTERES) fallar(`la contraseña no puede pasar de ${MAX_CARACTERES} caracteres.`);

  const hash = await hashearClave(clave, { iteraciones });
  const secreto = randomBytes(32).toString("base64");

  process.stdout.write(
    [
      "",
      "Valores generados (copialos ahora: no se guardaron en ningún lado):",
      "IMPORTANTE: son secretos. No los pegues en chats, mails ni capturas: con SESION_SECRETO se puede entrar al panel sin contraseña.",
      "",
      `ADMIN_CLAVE_HASH=${hash}`,
      `SESION_SECRETO=${secreto}`,
      "",
      "Cargalos como secretos de Cloudflare Pages (cada comando te pide el valor; pegalo cuando lo pida):",
      "",
      "  npx wrangler pages secret put ADMIN_USUARIO --project-name disastrousvolt3d      (el nombre de usuario que quieras)",
      "  npx wrangler pages secret put ADMIN_CLAVE_HASH --project-name disastrousvolt3d   (el valor de ADMIN_CLAVE_HASH de arriba)",
      "  npx wrangler pages secret put SESION_SECRETO --project-name disastrousvolt3d     (el valor de SESION_SECRETO de arriba)",
      "",
      "Después volvé a desplegar (o publicá un cambio) para que los secretos tomen efecto.",
      "Cambiar SESION_SECRETO cierra todas las sesiones abiertas.",
      "No se guardó nada en disco.",
      "",
    ].join("\n"),
  );
}

main().catch((e) => fallar(e instanceof Error ? e.message : String(e)));
