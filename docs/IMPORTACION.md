# Importación de datos históricos (CSV)

Sirve para cargar de una sola vez los vehículos, choferes y documentos que hoy están en planillas.

## Cómo funciona (y por qué es seguro)
- **Simulacro primero:** por defecto solo **valida** y muestra un informe. No escribe nada hasta que agregás `--aplicar`.
- **Todo o nada:** si **una sola fila** tiene error, no se escribe **nada**. Se corrige el archivo y se repite.
- **No pisa datos:** si una patente, un legajo o un DNI ya existe en el sistema, es un error (se resuelve a mano).
- **Sin inventar:** las filas de ejemplo de las plantillas (marcadas `EJEMPLO`) se rechazan; hay que borrarlas.
- **Auditado:** cada alta queda en la auditoría con el identificador `importacion-AAAAMMDD-HHMMSS`.
- **Kilometraje inicial:** si cargás `km_actual`, entra al libro de odómetro como lectura manual (única fuente de verdad del km).
- La conexión sale de la variable `DATABASE_URL` (no se pasa por argumento). Es la **cadena de conexión directa** de tu proyecto de Supabase: es secreta, **no la pegues en chats ni en el repositorio**.

## Paso a paso
1. Copiá las plantillas de `docs/plantillas/` a una carpeta de trabajo (por ejemplo `datos/`), **borrá la fila de ejemplo** y completá con tus datos. Separador `;` o `,`, codificación UTF-8 (Excel: «CSV UTF-8»).
2. Simulacro:
```bash
export DATABASE_URL='postgresql://...'      # tu cadena directa de Supabase (Settings → Database)
python3 scripts/importar_csv.py --carpeta datos/
```
   Si hay errores, la lista indica **archivo y línea**. Corregí y repetí hasta que diga «Simulacro correcto».
3. Aplicar:
```bash
python3 scripts/importar_csv.py --carpeta datos/ --aplicar
```
4. Verificá en la app (Vehículos, Choferes, Documentos) y compará cantidades con tus planillas. Después **borrá** el archivo con datos personales de tu computadora.

> Requiere Python 3 y `psycopg2` (`pip install psycopg2-binary`).

## Qué acepta cada archivo
**vehiculos.csv:** `patente` (AAA123 o AA123BB; se aceptan guiones y minúsculas) · `tipo` (fúnebre, traslado, camioneta, administrativo) · `marca` · `modelo` · `anio` (opcional) · `combustible` (nafta, gasoil/diesel, GNC; si usa dos: «nafta + GNC») · `capacidad_tanque_l` (litros; obligatoria si usa nafta o gasoil) · `km_actual` (opcional) · `vin`, `nro_motor` (opcionales) · `capacidad_gnc_m3` (opcional: lo que carga el equipo de GNC, en m³).

**choferes.csv:** `nombre`, `apellido` (obligatorios) · `legajo` (único) · `fecha_ingreso` · `licencia_categoria`, `licencia_numero`, `licencia_vencimiento` · `dni` (7–8 dígitos) · `cuil` (con dígito verificador) · `domicilio`, `telefono`, `fecha_nacimiento`. Los datos personales (DNI, CUIL, domicilio, teléfono, nacimiento) se guardan **separados**, en la tabla restringida.
Fechas: `AAAA-MM-DD` o `DD/MM/AAAA`.

**documentos_vehiculos.csv:** `patente` (debe estar en `vehiculos.csv` o ya existir) · `tipo` (seguro, RTO/VTV, cédula verde, habilitación, patente, otro) · `numero` · `emision` · `vencimiento`. Admite **un documento vigente por tipo y vehículo**; los de otro tipo ya vigentes en el sistema se renuevan desde la aplicación. Los **archivos** (PDF/fotos) no se importan: se suben desde la ficha del vehículo.

## Qué no hace
- No importa choferes con usuario de acceso (el vínculo lo hace un admin en la app).
- No importa historial de combustible, mantenimiento ni gastos: la contabilidad arranca desde la salida (evita arrastrar datos sin comprobantes).
- No borra ni modifica nada existente.

## Si algo salió mal
Los registros importados se anulan con motivo desde la app, o se restaura el backup (PITR) a un instante anterior (ver `SALIDA_A_PRODUCCION.md` §9).
