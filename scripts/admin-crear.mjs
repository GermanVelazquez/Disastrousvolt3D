// Crea (o reemplaza) el usuario y la contraseña del panel en la base D1.
//
//   pnpm admin:crear            → base REMOTA (la de Cloudflare)
//   pnpm admin:crear --local    → base local (la de `wrangler pages dev`)
//
// Pide usuario y contraseña (oculta, dos veces; 12+ caracteres), calcula el hash PBKDF2 con el mismo código que usa el
// panel y escribe la fila con `wrangler d1 execute DB --remote --command ...`. Nunca imprime ni guarda en disco la contraseña
// ni el hash. Volver a correrlo reemplaza la cuenta y sube la versión: las sesiones abiertas se cierran.
// También acepta stdin sin terminal: primera línea = usuario, segunda = contraseña.
// Requiere Node 22.6+ (importa el TypeScript de packages/api con "type stripping").
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { hashearClave } from "../packages/api/src/clave.ts";
import { argumentosWrangler, explicarFalloWrangler, sqlCuenta, validarClave, validarUsuario } from "./admin-crear-lib.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const local = process.argv.slice(2).includes("--local");
const interactivo = Boolean(process.stdin.isTTY);

function fallar(mensaje, codigo = 1) {
  process.stderr.write(`\nError: ${mensaje}\n`);
  process.exit(codigo);
}

function preguntar(pregunta) {
  return new Promise((resolver) => {
    const rl = createInterface({ input: process.stdin, output: process.stderr, terminal: true });
    rl.question(pregunta, (r) => {
      rl.close();
      resolver(r);
    });
    rl.on("SIGINT", () => {
      process.stderr.write("\nCancelado.\n");
      process.exit(130);
    });
  });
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

async function leerStdin() {
  const partes = [];
  for await (const p of process.stdin) partes.push(p);
  return Buffer.concat(partes).toString("utf8").split(/\r?\n/);
}

async function pedirDatos() {
  if (!interactivo) {
    const [u = "", c = ""] = await leerStdin();
    const usuario = validarUsuario(u);
    if (!usuario.ok) fallar(usuario.error);
    const clave = validarClave(c);
    if (!clave.ok) fallar(clave.error);
    return { usuario: usuario.usuario, clave: c };
  }
  let usuario;
  for (;;) {
    const v = validarUsuario(await preguntar("Usuario (3 a 40 caracteres; letras, números . _ -): "));
    if (v.ok) {
      usuario = v.usuario;
      break;
    }
    process.stderr.write(`  ${v.error}\n`);
  }
  for (;;) {
    const c = await pedirOculto("Contraseña (12 caracteres o más; no se muestra): ");
    const v = validarClave(c);
    if (!v.ok) {
      process.stderr.write(`  ${v.error}\n`);
      continue;
    }
    if ((await pedirOculto("Repetí la contraseña: ")) !== c) {
      process.stderr.write("  Las contraseñas no coinciden. Probá de nuevo.\n");
      continue;
    }
    return { usuario, clave: c };
  }
}

function binarioWrangler() {
  const ruta = resolve(RAIZ, "node_modules", "wrangler", "bin", "wrangler.js");
  if (!existsSync(ruta)) fallar("no encuentro wrangler. Corré  pnpm install  en la carpeta del proyecto y probá de nuevo.");
  return ruta;
}

async function main() {
  process.stderr.write(`Vas a ${local ? "guardar la cuenta del panel en la base LOCAL" : "guardar la cuenta del panel en la base REMOTA de Cloudflare"}.\n\n`);
  const { usuario, clave } = await pedirDatos();
  const hash = await hashearClave(clave);
  const sql = sqlCuenta(usuario, hash);

  process.stderr.write("\nGuardando…\n");
  const r = spawnSync(process.execPath, [binarioWrangler(), ...argumentosWrangler({ local, sql })], {
    cwd: RAIZ,
    encoding: "utf8",
    stdio: [interactivo ? "inherit" : "ignore", "pipe", "pipe"],
  });
  if (r.error || r.status !== 0) {
    fallar(explicarFalloWrangler(`${r.stdout ?? ""}\n${r.stderr ?? ""}\n${r.error?.message ?? ""}`, { local, secretos: [hash, sql] }));
  }
  const lineas = [
    "",
    `Listo: el usuario "${usuario}" quedó guardado (contraseña cifrada) en la base ${local ? "local" : "de Cloudflare"}.`,
    "Las sesiones que estaban abiertas se cerraron. Entrá al panel con ese usuario y esa contraseña.",
  ];
  if (!local) lineas.push("Si todavía no cargaste SESION_SECRETO, mirá la sección de login del README (pnpm admin:secreto).");
  lineas.push("No se guardó nada en tu disco.", "");
  process.stdout.write(lineas.join("\n"));
}

main().catch((e) => fallar(e instanceof Error ? e.message : String(e)));
