// Genera los íconos de la app a partir del ciprés de la marca (src/components/Iconos.tsx → MarcaCipres).
// Se corre a mano solo si cambia el dibujo:  node scripts/generar-iconos.mjs
// Usa sharp, que ya viene con Next. Las imágenes generadas se suben al repositorio.
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const CIPRES = "#1f4a3f"; // --acento
const CLARO = "#eef3f0";
// La silueta del ciprés en su grilla de 24: ocupa x 7–17, y 2,5–22 (centro 12; 12,25).
const COPA = "M12 2.5c3.2 3.6 5 7.6 5 11.7S15.3 21 12 22c-3.3-1-5-4.7-5-7.8S8.8 6.1 12 2.5z";

/** El ciprés centrado en un lienzo de `lado`, con una altura de `alto` (fracción del lado). */
function cipres(lado, alto, { relleno = CLARO, tronco = CIPRES } = {}) {
  const s = (lado * alto) / 19.5;
  const t = `translate(${lado / 2} ${lado / 2}) scale(${s}) translate(-12 -12.25)`;
  const linea = tronco ? `<path d="M12 9V22" stroke="${tronco}" stroke-width="1.3" stroke-linecap="round"/>` : "";
  return `<g transform="${t}"><path d="${COPA}" fill="${relleno}"/>${linea}</g>`;
}

const svg = (lado, cuerpo) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}">${cuerpo}</svg>`;

/** Cuadrado con esquinas redondeadas (para escritorio y pestañas: el sistema no lo recorta). */
const redondeado = (lado, alto) => svg(lado, `<rect width="${lado}" height="${lado}" rx="${lado * 0.225}" fill="${CIPRES}"/>${cipres(lado, alto)}`);
/** A sangre (iPhone y Android recortan la forma; el ciprés queda dentro de la zona segura). */
const lleno = (lado, alto) => svg(lado, `<rect width="${lado}" height="${lado}" fill="${CIPRES}"/>${cipres(lado, alto)}`);

const ARCHIVOS = {
  "icon-192.png": redondeado(192, 0.62),
  "icon-512.png": redondeado(512, 0.62),
  "maskable-512.png": lleno(512, 0.5), // zona segura de Android: círculo del 80 % del lado
  "apple-touch-icon.png": lleno(180, 0.58),
  "favicon-32.png": redondeado(32, 0.7),
  // Barra de notificaciones de Android: solo cuenta la forma (silueta blanca sobre transparente).
  "badge-96.png": svg(96, cipres(96, 0.82, { relleno: "#ffffff", tronco: null })),
};

const dir = new URL("../public/icons/", import.meta.url);
await mkdir(dir, { recursive: true });
for (const [nombre, contenido] of Object.entries(ARCHIVOS)) {
  await sharp(Buffer.from(contenido)).png({ compressionLevel: 9 }).toFile(new URL(nombre, dir).pathname);
}
// Versión vectorial para las pestañas de los navegadores que la aceptan.
await writeFile(new URL("icon.svg", dir), redondeado(64, 0.66));
console.log("Íconos generados en public/icons:", [...Object.keys(ARCHIVOS), "icon.svg"].join(", "));
