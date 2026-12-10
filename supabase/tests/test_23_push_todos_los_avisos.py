"""Todo aviso que genera la app (recordatorios de vencimientos y mantenimiento, alertas operativas, novedades,
asignaciones, gastos, multas, combustible...) también sale por push a los celulares activados.

Reusa los escenarios de las pruebas de recordatorios y alertas: los corre con cada usuario con un celular
activado y después comprueba que ningún aviso quedó sin su envío push."""
import inspect

import pytest

import test_10_recordatorios as t10
import test_12_textos_avisos as t12
import test_18_alertas as t18


class FabConCelular:
    """Igual que fab, pero cada usuario nuevo tiene un celular con notificaciones activadas."""

    def __init__(self, db, fab):
        self._db, self._fab = db, fab

    def __getattr__(self, nombre):
        return getattr(self._fab, nombre)

    def usuario(self, *a, **k):
        u = self._fab.usuario(*a, **k)
        self._db.sistema()
        self._db.q("insert into suscripciones_push (usuario_id, endpoint, p256dh, auth, dispositivo) "
                   "values (%s, %s, %s, %s, 'Android · Chrome')",
                   (str(u), f"https://fcm.googleapis.com/fcm/send/{u}", "B" * 87, "a" * 22))
        return u


# Estos dos cuentan TODOS los envíos de la cola (prueban el correo y el reparto de la cola): con celulares
# activados también aparecen los push, así que sus cuentas no aplican. Lo de push lo cubren los demás.
CUENTAN_LA_COLA = {"test_reclamar_envios_alquila_el_lote_y_evita_doble_toma", "test_correo_respeta_preferencias_por_tipo"}


def _escenarios():
    for mod in (t10, t12, t18):
        for nombre, fn in inspect.getmembers(mod, inspect.isfunction):
            if nombre in CUENTAN_LA_COLA:
                continue
            if nombre.startswith("test_") and list(inspect.signature(fn).parameters) == ["db", "fab"]:
                yield pytest.param(fn, id=f"{mod.__name__[5:7]}-{nombre[5:]}")


@pytest.mark.parametrize("escenario", list(_escenarios()))
def test_cada_aviso_se_encola_por_push(db, fab, escenario):
    escenario(db, FabConCelular(db, fab))
    db.sistema()
    sin_push = db.q("""
        select n.tipo, n.titulo from notificaciones n
          join suscripciones_push s on s.usuario_id = n.usuario_id and s.anulado_at is null
         where n.anulado_at is null and s.creado_at <= n.creado_at
           and not exists (select 1 from notificacion_envios e
                            where e.notificacion_id = n.id and e.canal = 'push' and e.destino = s.id::text)""")
    assert sin_push == [], f"Avisos sin push: {sin_push}"

