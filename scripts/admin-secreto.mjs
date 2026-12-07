// Imprime un SESION_SECRETO nuevo: 32 bytes aleatorios en base64 (44 caracteres). No guarda nada en disco.
//
//   pnpm --silent admin:secreto | npx wrangler pages secret put SESION_SECRETO --project-name disastrousvolt3d
//
// Con `--silent` pnpm no agrega su encabezado; al canalizar (pipe) no se imprime el salto de línea final.
import { randomBytes } from "node:crypto";

const secreto = randomBytes(32).toString("base64");
if (process.stdout.isTTY) {
  process.stdout.write(`${secreto}\n`);
  process.stderr.write("Es un secreto: no lo pegues en chats ni mails. Para cargarlo directo en Cloudflare, canalizalo (ver README).\n");
} else {
  process.stdout.write(secreto);
}
