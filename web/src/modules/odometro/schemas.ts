import { z } from "zod";
import { instanteDesdeLocalAR } from "@/lib/fechas";
import { enteroReq } from "@/lib/validacion";

export const lecturaSchema = z.object({
  km: enteroReq("El kilometraje"),
  fecha_hora: z.string().transform((v, ctx) => {
    const iso = instanteDesdeLocalAR(v);
    if (!iso) { ctx.addIssue({ code: "custom", message: "Fecha y hora inválidas" }); return z.NEVER; }
    return iso;
  }),
});
