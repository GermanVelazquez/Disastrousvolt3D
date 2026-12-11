// Genera dist/Instalar-Disastrousvolt-Borrador.exe: un asistente de Windows que copia
// la extensión a %LOCALAPPDATA%\Disastrousvolt y guía paso a paso la carga en Chrome.
// Se compila con el csc.exe de .NET Framework 4 que trae Windows (sin dependencias).
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { empaquetar } from "./empaquetar-extension.mjs";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const NOMBRE_EXE = "Instalar-Disastrousvolt-Borrador.exe";

/** Arma un .ico con PNG embebidos (formato válido desde Windows Vista). */
export function construirIco(pngs) {
  const cabecera = Buffer.alloc(6);
  cabecera.writeUInt16LE(1, 2);
  cabecera.writeUInt16LE(pngs.length, 4);
  const entradas = [];
  let desplazamiento = 6 + 16 * pngs.length;
  for (const png of pngs) {
    const ancho = png.readUInt32BE(16);
    const alto = png.readUInt32BE(20);
    const e = Buffer.alloc(16);
    e.writeUInt8(ancho >= 256 ? 0 : ancho, 0);
    e.writeUInt8(alto >= 256 ? 0 : alto, 1);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(desplazamiento, 12);
    entradas.push(e);
    desplazamiento += png.length;
  }
  return Buffer.concat([cabecera, ...entradas, ...pngs]);
}

function buscarCsc() {
  const windir = process.env.WINDIR ?? "C:\\Windows";
  for (const fw of ["Framework64", "Framework"]) {
    const ruta = join(windir, "Microsoft.NET", fw, "v4.0.30319", "csc.exe");
    if (existsSync(ruta)) return ruta;
  }
  throw new Error("No se encontró csc.exe de .NET Framework 4 (el instalador solo se genera en Windows).");
}

export async function construirInstalador({ destino }) {
  const csc = buscarCsc();
  const ext = join(raiz, "apps/extension");
  const manifest = JSON.parse(await readFile(join(ext, "manifest.json"), "utf8"));
  const tmp = await mkdtemp(join(tmpdir(), "dv-exe-"));
  try {
    const zip = join(tmp, "extension.zip");
    await empaquetar({ origen: ext, destino: zip });
    const ico = join(tmp, "icono.ico");
    const pngs = await Promise.all([16, 48, 128].map((n) => readFile(join(ext, `icons/icono-${n}.png`))));
    await writeFile(ico, construirIco(pngs));
    const version = join(tmp, "Version.cs");
    const v = String(manifest.version).replace(/[^0-9.]/g, "");
    await writeFile(
      version,
      [
        "using System.Reflection;",
        `[assembly: AssemblyTitle("Instalador de Disastrousvolt Borrador")]`,
        `[assembly: AssemblyProduct("Disastrousvolt Borrador")]`,
        `[assembly: AssemblyVersion("${v}")]`,
        `[assembly: AssemblyFileVersion("${v}")]`,
        `static class VersionExtension { public const string Valor = "${v}"; }`,
        "",
      ].join("\n"),
    );
    await mkdir(dirname(destino), { recursive: true });
    execFileSync(
      csc,
      [
        "/nologo",
        "/target:winexe",
        "/codepage:65001",
        "/optimize+",
        `/out:${destino}`,
        `/win32icon:${ico}`,
        `/resource:${zip},extension.zip`,
        "/r:System.Windows.Forms.dll",
        "/r:System.Drawing.dll",
        "/r:System.IO.Compression.dll",
        "/r:System.IO.Compression.FileSystem.dll",
        join(raiz, "apps/instalador-extension/Instalador.cs"),
        version,
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    return destino;
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const destino = join(raiz, "dist", NOMBRE_EXE);
  try {
    await construirInstalador({ destino });
  } catch (e) {
    console.error(e.stdout?.toString() || e.message);
    process.exit(1);
  }
  console.log(`Instalador generado → ${relative(raiz, destino)}`);
}
