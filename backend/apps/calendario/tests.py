from datetime import date

from django.test import TestCase

from apps.core.testing import cliente, crear_empleado, datos_base
from apps.novedades.models import Novedad


class EventosCalendarioTests(TestCase):
    def test_eventos_incluyen_articulo_color_y_total(self):
        d = datos_base()
        empleado = crear_empleado(d["area"], d["planta"])
        crear_empleado(d["area"], d["planta"], 2)
        Novedad.objects.create(empleado=empleado, tipo=d["medica"], fecha_desde=date(2026, 9, 14), fecha_hasta=date(2026, 9, 16), dias=3)

        api = cliente()
        r = api.get("/api/calendario/eventos/", {"desde": "2026-09-01", "hasta": "2026-09-30"})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["total_empleados"], 2)
        evento = r.data["novedades"][0]
        self.assertEqual((evento["tipo_id"], evento["color"]), (d["medica"].id, d["medica"].color))
        self.assertNotIn("foto_url", evento)
        # Filtro por artículo
        r = api.get("/api/calendario/eventos/", {"desde": "2026-09-01", "hasta": "2026-09-30", "tipo": d["vacaciones"].id})
        self.assertEqual(r.data["novedades"], [])


class MotivoEnMayusculasTests(TestCase):
    def test_el_motivo_se_guarda_en_mayusculas(self):
        datos_base()
        r = cliente().post(
            "/api/calendario/no-laborables/", {"fecha": "2026-12-24", "tipo": "ASUETO", "motivo": "Asueto administrativo (día 24)"}, format="json"
        )
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["motivo"], "ASUETO ADMINISTRATIVO (DÍA 24)")


class RepeticionEventosTests(TestCase):
    def test_ocurrencias_mensuales_anuales_y_con_limite(self):
        from datetime import date

        from .models import Evento
        from .services import ocurrencias_eventos

        Evento.objects.create(fecha_desde=date(2026, 1, 31), fecha_hasta=date(2026, 1, 31), motivo="cierre", repetir="MENSUAL")
        Evento.objects.create(fecha_desde=date(2020, 12, 24), fecha_hasta=date(2020, 12, 26), motivo="fiestas", repetir="ANUAL")
        Evento.objects.create(
            fecha_desde=date(2026, 1, 10), fecha_hasta=date(2026, 1, 10), motivo="hasta marzo",
            repetir="MENSUAL", repetir_hasta=date(2026, 3, 31),
        )
        Evento.objects.create(fecha_desde=date(2026, 2, 5), fecha_hasta=date(2026, 2, 5), motivo="único")

        febrero = [(e["motivo"], e["fecha_desde"]) for e in ocurrencias_eventos(date(2026, 2, 1), date(2026, 2, 28))]
        self.assertEqual(
            febrero,
            [("ÚNICO", date(2026, 2, 5)), ("HASTA MARZO", date(2026, 2, 10)), ("CIERRE", date(2026, 2, 28))],
        )
        # Anual: un evento de varios días que cruza el período
        diciembre = ocurrencias_eventos(date(2027, 12, 25), date(2027, 12, 31))
        self.assertIn(("FIESTAS", date(2027, 12, 24), date(2027, 12, 26)), [(e["motivo"], e["fecha_desde"], e["fecha_hasta"]) for e in diciembre])
        # El límite corta la repetición
        self.assertNotIn("HASTA MARZO", [e["motivo"] for e in ocurrencias_eventos(date(2026, 4, 1), date(2026, 4, 30))])

    def test_api_valida_repetir_hasta(self):
        from apps.core.testing import cliente, datos_base

        datos_base()
        api = cliente()
        r = api.post(
            "/api/calendario/agenda/",
            {"fecha_desde": "2026-05-10", "fecha_hasta": "2026-05-10", "motivo": "x", "repetir": "ANUAL", "repetir_hasta": "2026-01-01"},
            format="json",
        )
        self.assertIn("repetir_hasta", r.data)
        r = api.post(
            "/api/calendario/agenda/",
            {"fecha_desde": "2026-05-10", "fecha_hasta": "2026-05-10", "motivo": "x", "repetir": "ANUAL"},
            format="json",
        )
        self.assertEqual((r.status_code, r.data["repetir_display"]), (201, "Todos los años"))
        # En Configuración › Eventos sigue apareciendo al filtrar por fechas posteriores
        ids = [e["id"] for e in api.get("/api/calendario/agenda/", {"desde": "2030-01-01"}).data["results"]]
        self.assertIn(r.data["id"], ids)


class CumpleaniosYFinalizacionesTests(TestCase):
    def test_cumpleanios_en_el_periodo(self):
        d = datos_base()
        a = crear_empleado(d["area"], d["planta"])
        b = crear_empleado(d["area"], d["planta"], 2)
        a.fecha_nacimiento = date(1990, 9, 14)
        a.save()
        b.fecha_nacimiento = date(1992, 2, 29)
        b.save()
        api = cliente()
        r = api.get("/api/calendario/eventos/", {"desde": "2026-01-01", "hasta": "2026-12-31"})
        fechas = {c["empleado_id"]: (str(c["fecha"]), c["edad"]) for c in r.data["cumpleanios"]}
        # 29/2 en un año no bisiesto: se festeja el 28/2
        self.assertEqual(fechas, {a.id: ("2026-09-14", 36), b.id: ("2026-02-28", 34)})
        r = api.get("/api/calendario/eventos/", {"desde": "2026-09-01", "hasta": "2026-09-30", "empleado": b.id})
        self.assertEqual(r.data["cumpleanios"], [])

    def test_finalizacion_de_tercerizado_marcada(self):
        from apps.calendario.models import Evento
        from apps.servicios import seeds
        from apps.servicios.models import EstadoLinea, Tercerizado

        datos_base()
        seeds.cargar()
        Evento.objects.create(fecha_desde=date(2026, 9, 1), fecha_hasta=date(2026, 9, 1), motivo="Reunión")
        from apps.servicios.services import sincronizar_evento_finalizacion

        tercerizado = Tercerizado.objects.create(nombre="Limpieza", fecha_finalizacion=date(2026, 9, 20), estado=EstadoLinea.objects.first())
        sincronizar_evento_finalizacion(tercerizado)
        r = cliente().get("/api/calendario/eventos/", {"desde": "2026-09-01", "hasta": "2026-09-30"})
        marcas = {e["motivo"]: e["finalizacion_servicio"] for e in r.data["eventos"]}
        self.assertEqual(marcas, {"REUNIÓN": False, "FINALIZACIÓN LIMPIEZA": True})
