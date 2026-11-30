# SEPELIO FLEET

Sistema de gestión de flota vehicular para una empresa de servicios de sepelios.
**Estado: servicios fúnebres incorporados (sobre la etapa 8 de endurecimiento; WhatsApp apagado).**
Hoy existen: esquema con reglas de integridad, RLS, auditoría, Storage privado, maestros, odómetro,
combustible con rendimiento, asignaciones, mantenimiento (órdenes, ítems, planes), gastos con aprobación y
distribución exacta, novedades, cierre de períodos, un informe de costos por vehículo y el motor de
recordatorios (fecha y km, sin duplicados) con avisos en la app y por correo. El canal de WhatsApp (opt-in, webhook
firmado, baja) está construido pero **apagado** hasta que se decida activarlo. Tablero por rol, informes verificables con detalle y exportación CSV, MFA obligatorio para admin y gerente
(aplicado en la base), CSP con nonce, límite de intentos de login, carga de combustible sin conexión,
importador de datos históricos y guías de salida, UAT y capacitación. **Servicios fúnebres** (solo datos
operativos, costo por servicio verificable). La configuración de las cuentas reales (Supabase, Vercel, correo)
sigue pendiente.

## Estructura

```
sepelio-fleet/
├─ supabase/
│  ├─ migrations/      20 migraciones SQL ordenadas (esquema, reglas, RLS, storage)
│  └─ tests/           308 pruebas (pytest) de restricciones, RLS y auditoría
├─ web/                Next.js (App Router) + TypeScript estricto + Tailwind + PWA
│  └─ src/{app,modules,lib,components,types}
├─ docs/               Arquitectura, configuración de Supabase, seguridad, pruebas
├─ scripts/            test-db.sh · test-web.sh · importar_csv.py
└─ .tools/             Node, Postgres y Python locales para las pruebas (ignorado por git)
```

## Documentación
- [Arquitectura](docs/ARQUITECTURA.md) · [Configurar Supabase](docs/SUPABASE_SETUP.md)
- [Seguridad y RLS](docs/SEGURIDAD_Y_RLS.md) · [Pruebas y verificación](docs/PRUEBAS.md) · [Notificaciones](docs/NOTIFICACIONES.md) · [WhatsApp (en pausa)](docs/WHATSAPP.md) · [Informes](docs/INFORMES.md) · [Salida a producción](docs/SALIDA_A_PRODUCCION.md) · [UAT](docs/UAT.md) · [Guía de usuarios](docs/GUIA_USUARIOS.md) · [Importación](docs/IMPORTACION.md) · [Servicios fúnebres](docs/SERVICIOS.md)

## Verificación rápida
```bash
./scripts/test-db.sh      # pruebas de base de datos (no requiere Supabase)
./scripts/test-web.sh     # tipos, lint, pruebas y build del frontend
```

## Probar la app en local (sin Supabase)
Ver `docs/LOCAL.md`: `./scripts/local.sh iniciar` levanta base, API e inicio de sesión locales con usuarios de prueba.
