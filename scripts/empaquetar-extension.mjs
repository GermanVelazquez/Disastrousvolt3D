// Empaqueta apps/extension en apps/web/public/extension/disastrousvolt-borrador.zip
// (carpeta raíz disastrousvolt-borrador/). Sin dependencias: zip mínimo con deflate.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

export const CARPETA_ZIP = "disastrousvolt-borrador";
const EXCLUIDOS_DIR = new Set(["node_modules", "test"]);
const EXCLUIDOS_ARCHIVO = new Set(["package.json"]);

const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TABLA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function listar(dir, raiz = dir) {
  const salida = [];
  const entradas = (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
  for (const e of entradas) {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) {
      if (!EXCLUIDOS_DIR.has(e.name)) salida.push(...(await listar(ruta, raiz)));
    } else if (e.isFile() && !(dir === raiz && EXCLUIDOS_ARCHIVO.has(e.name))) {
      salida.push(relative(raiz, ruta).split(sep).join("/"));
    }
  }
  return salida;
}

// Fecha fija (2020-01-01) para que el zip sea reproducible.
const DOS_HORA = 0;
const DOS_FECHA = ((2020 - 1980) << 9) | (1 << 5) | 1;

export function construirZip(archivos) {
  const locales = [];
  const centrales = [];
  let desplazamiento = 0;
  for (const { nombre, datos } of archivos) {
    const nom = Buffer.from(nombre, "utf8");
    const comp = deflateRawSync(datos);
    const crc = crc32(datos);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // nombres UTF-8
    lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(DOS_HORA, 10);
    lh.writeUInt16LE(DOS_FECHA, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(datos.length, 22);
    lh.writeUInt16LE(nom.length, 26);
    locales.push(lh, nom, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(DOS_HORA, 12);
    ch.writeUInt16LE(DOS_FECHA, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(datos.length, 24);
    ch.writeUInt16LE(nom.length, 28);
    ch.writeUInt32LE(desplazamiento, 42);
    centrales.push(ch, nom);
    desplazamiento += lh.length + nom.length + comp.length;
  }
  const dirCentral = Buffer.concat(centrales);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(archivos.length, 8);
  fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(dirCentral.length, 12);
  fin.writeUInt32LE(desplazamiento, 16);
  return Buffer.concat([...locales, dirCentral, fin]);
}

/** Lee el directorio central: [{nombre, comprimido, datosDesde}] (para tests). */
export function listarEntradasZip(zip) {
  const fin = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const total = zip.readUInt16LE(fin + 10);
  let p = zip.readUInt32LE(fin + 16);
  const entradas = [];
  for (let i = 0; i < total; i++) {
    const comprimido = zip.readUInt32LE(p + 20);
    const largoNombre = zip.readUInt16LE(p + 28);
    const extra = zip.readUInt16LE(p + 30);
    const comentario = zip.readUInt16LE(p + 32);
    const desde = zip.readUInt32LE(p + 42);
    const nombre = zip.subarray(p + 46, p + 46 + largoNombre).toString("utf8");
    const datosDesde = desde + 30 + largoNombre + zip.readUInt16LE(desde + 28);
    entradas.push({ nombre, comprimido, datosDesde });
    p += 46 + largoNombre + extra + comentario;
  }
  return entradas;
}

export async function empaquetar({ origen, destino }) {
  const rutas = await listar(origen);
  const archivos = [];
  for (const ruta of rutas) {
    archivos.push({ nombre: `${CARPETA_ZIP}/${ruta}`, datos: await readFile(join(origen, ruta)) });
  }
  await mkdir(dirname(destino), { recursive: true });
  await writeFile(destino, construirZip(archivos));
  return rutas;
}

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const destino = join(raiz, "apps/web/public/extension/disastrousvolt-borrador.zip");
  const rutas = await empaquetar({ origen: join(raiz, "apps/extension"), destino });
  console.log(`Extensión empaquetada: ${rutas.length} archivos → ${relative(raiz, destino)}`);
}
