# Prueba de aceptación de usuarios (UAT)

Se ejecuta en el entorno de **staging** (copia con datos de prueba) o en producción con datos reales **antes** de la salida,
con una persona de cada rol. Marcá cada caso: ✅ pasó · ❌ falló (anotá qué viste) · ➖ no aplica.
La salida a producción se aprueba solo si **todos los casos críticos (★)** pasaron.

| Rol de quien prueba | Qué comprueba |
|---|---|
| Admin (con MFA) | configuración, seguridad, auditoría |
| Gerente (con MFA) | aprobación e informes |
| Operador | carga operativa diaria |
| Chofer (celular) | carga de combustible y novedades |
| Consulta | solo lectura |

## A. Acceso y seguridad
| # | Caso | Resultado esperado | ★ |
|---|---|---|---|
| A1 | Admin ingresa por primera vez | Se le pide configurar el autenticador; sin completarlo no ve ningún dato | ★ |
| A2 | Admin ingresa con el código del autenticador | Entra al tablero | ★ |
| A3 | 6 contraseñas erróneas seguidas | El 5.º intento bloquea 15 min con el mismo mensaje exista o no el correo | ★ |
| A4 | Usuario nuevo recién invitado | Aparece «pendiente»; no ve datos hasta que un admin lo active y le dé rol | ★ |
| A5 | Operador intenta abrir `/informes/flota`, `/configuracion/usuarios`, `/gastos` ajenos | «Sin acceso» | ★ |
| A6 | Chofer intenta abrir `/vehiculos` o `/gastos` | «Sin acceso» | ★ |
| A7 | Cerrar sesión y volver atrás con el navegador | Pide ingresar de nuevo | |

## B. Flota y documentación (operador / admin)
| # | Caso | Resultado esperado | ★ |
|---|---|---|---|
| B1 | Alta de vehículo con patente inválida o repetida | Rechaza con mensaje claro | ★ |
| B2 | Subir un seguro en PDF con vencimiento | Aparece como vigente; «Ver archivo» lo descarga | ★ |
| B3 | Subir un archivo `.html` renombrado a `.pdf` | Rechaza (formato no permitido) | ★ |
| B4 | Subir un segundo seguro | El anterior pasa al historial | |
| B5 | Alta de chofer con licencia vencida y asignarlo | Rechaza la asignación (licencia vencida) | ★ |
| B6 | Operador abre un chofer | No ve DNI/CUIL ni documentos personales | ★ |

## C. Asignaciones y kilometraje
| # | Caso | Resultado esperado | ★ |
|---|---|---|---|
| C1 | Dos asignaciones del mismo vehículo que se superponen | Rechaza «ya hay una asignación en ese horario» | ★ |
| C2 | Iniciar asignación con km de salida | El vehículo muestra ese km | ★ |
| C3 | Cerrar con un km menor al de salida | Rechaza | ★ |
| C4 | Vehículo con orden de taller abierta | No se puede asignar | ★ |

## D. Combustible (chofer, desde el celular)
| # | Caso | Resultado esperado | ★ |
|---|---|---|---|
| D1 | Chofer con asignación en curso carga combustible | Se registra; el km del vehículo se actualiza | ★ |
| D2 | Carga con km menor al último | Rechaza con el motivo | ★ |
| D3 | Carga con un salto enorme de km | Se acepta y queda «a revisar» | |
| D4 | **Modo avión:** abrir la pantalla, activar modo avión, cargar | Dice «guardada en el dispositivo»; al desactivar el modo avión se envía sola y no se duplica | ★ |
| D5 | Con modo avión cargar una carga con km incorrecto | Al reconectar queda en «Rechazadas por el sistema» con el motivo; se puede descartar | ★ |
| D6 | Chofer sin asignación en curso | No puede cargar | ★ |
| D7 | Operador anula una carga | Su lectura de odómetro se anula y el km se recalcula | |

## E. Mantenimiento, gastos y costos (operador / gerente / admin)
| # | Caso | Resultado esperado | ★ |
|---|---|---|---|
| E1 | Abrir orden de mantenimiento | El vehículo pasa a «en taller» | ★ |
| E2 | Cerrar la orden con costos y comprobante | Vuelve a «activo» | ★ |
| E3 | Operador carga un gasto e intenta aprobarlo | No puede | ★ |
| E4 | Gerente aprueba ese gasto | Queda aprobado | ★ |
| E5 | Gerente intenta aprobar un gasto cargado por él mismo | Rechaza | ★ |
| E6 | Distribuir un gasto general en partes iguales | Los importes suman **exactamente** el gasto | ★ |
| E7 | Distribución manual que no suma | Rechaza | ★ |
| E8 | Cerrar un mes y cargar un gasto de ese mes | Rechaza; reabrir exige motivo | ★ |

## F. Recordatorios y avisos
| # | Caso | Resultado esperado | ★ |
|---|---|---|---|
| F1 | Seguro que vence en 7 días y correr el cron | Aviso «El seguro de … vence en 7 días (fecha)» en la app y por correo | ★ |
| F2 | Volver a correr el cron | No se duplica nada | ★ |
| F3 | Seguro que vence hoy | Aviso **urgente** (borde rojo; `[URGENTE]` en el asunto del correo) | ★ |
| F4 | Renovar el seguro y correr el cron | El aviso viejo se cierra solo | |
| F5 | Plan por km: cargar un km que cruce el umbral | El aviso aparece al instante | ★ |
| F6 | Desactivar el correo en Preferencias | Deja de llegar el correo; el aviso en la app sigue | |
| F7 | Operador no ve avisos de documentos personales de choferes | Correcto | ★ |

## G. Informes
| # | Caso | Resultado esperado | ★ |
|---|---|---|---|
| G1 | Informe de flota de un mes con datos conocidos | Km, costos y $/km coinciden con tu cálculo manual | ★ |
| G2 | Tocar un importe | El detalle suma **exactamente** ese importe y cada línea abre su origen | ★ |
| G3 | Exportar CSV y abrir en Excel | Acentos y decimales correctos | |
| G4 | Una descripción de gasto que empiece con `=` | En el CSV no se ejecuta como fórmula | ★ |
| G5 | Operador intenta ver finanzas | No hay acceso | ★ |

## H. Auditoría y continuidad
| # | Caso | Resultado esperado | ★ |
|---|---|---|---|
| H1 | Intentar borrar un registro (SQL Editor: `delete from vehiculos`) | Rechaza «Eliminación física no permitida» | ★ |
| H2 | `select * from verificar_cadena_auditoria_admin()` | `integra = true` | ★ |
| H3 | Restaurar un backup en un proyecto aparte y entrar | Funciona con los datos del backup | ★ |

## Firma
| Rol | Nombre | Fecha | Resultado |
|---|---|---|---|
| Admin | | | |
| Gerente | | | |
| Operador | | | |
| Chofer | | | |

**Casos fallidos y qué se hizo:** ____________________________________________
