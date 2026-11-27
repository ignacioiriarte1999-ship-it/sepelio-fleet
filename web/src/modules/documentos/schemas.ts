import { z } from "zod";
import { fechaOpc, textoOpc } from "@/lib/validacion";

export const MAX_BYTES = 10 * 1024 * 1024;

export const TIPOS_DOC_VEHICULO: [string, string][] = [
  ["seguro", "Seguro"], ["rto", "RTO / VTV"], ["cedula_verde", "Cédula verde"],
  ["habilitacion", "Habilitación"], ["patente", "Patente / tasas"], ["otro", "Otro"],
];
export const TIPOS_DOC_CHOFER: [string, string][] = [
  ["licencia_conducir", "Licencia de conducir"], ["libreta_sanitaria", "Libreta sanitaria"], ["otro", "Otro"],
];

export const documentoSchema = z
  .object({
    entidad: z.enum(["vehiculo", "chofer"]),
    tipo: z.enum(["seguro", "rto", "cedula_verde", "habilitacion", "patente", "licencia_conducir", "libreta_sanitaria", "otro"]),
    numero: textoOpc(60),
    emision: fechaOpc,
    vencimiento: fechaOpc,
  })
  .superRefine((d, ctx) => {
    const validos = (d.entidad === "vehiculo" ? TIPOS_DOC_VEHICULO : TIPOS_DOC_CHOFER).map(([v]) => v);
    if (!validos.includes(d.tipo)) ctx.addIssue({ code: "custom", message: "Ese tipo de documento no corresponde al titular" });
    if (d.emision && d.vencimiento && d.emision > d.vencimiento)
      ctx.addIssue({ code: "custom", message: "El vencimiento no puede ser anterior a la emisión" });
  });

export type MimePermitido = "application/pdf" | "image/jpeg" | "image/png" | "image/webp";
export const EXTENSION: Record<MimePermitido, string> = {
  "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
};

/** Detecta el tipo real por la firma del archivo (no confía en el nombre ni en el Content-Type del cliente). */
export function detectarMime(b: Uint8Array): MimePermitido | null {
  const eq = (off: number, sig: number[]) => sig.every((s, i) => b[off + i] === s);
  if (b.length < 12) return null;
  if (eq(0, [0x25, 0x50, 0x44, 0x46])) return "application/pdf";                       // %PDF
  if (eq(0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (eq(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (eq(0, [0x52, 0x49, 0x46, 0x46]) && eq(8, [0x57, 0x45, 0x42, 0x50])) return "image/webp"; // RIFF....WEBP
  return null;
}

/** Nombre original saneado: solo se guarda como metadato, nunca como ruta. */
export function sanearNombre(n: string): string {
  return n.replace(/[\\/\u0000-\u001f]/g, "_").slice(-150);
}
