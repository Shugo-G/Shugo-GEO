from django.test import TestCase

from apps.core.testing import ROL_CONSULTA, cliente, datos_base

from . import seeds
from .models import EstadoLinea, Proveedor, TipoSim


class ServiciosTests(TestCase):
    def setUp(self):
        datos_base()
        seeds.cargar()
        self.api = cliente()
        self.claro = Proveedor.objects.get(nombre="Claro")
        self.activa = EstadoLinea.objects.get(nombre="Activa")
        self.esim = TipoSim.objects.get(nombre="SIM virtual")

    def crear_linea(self, api=None, **extra):
        datos = {
            "numero": "2901-555000",
            "numero_sim": "8954310000000000001",
            "tipo_sim": self.esim.id,
            "proveedor": self.claro.id,
            "estado": self.activa.id,
            "responsable": "Juan Pérez",
            "area": "Mesa de entradas",
            "secretaria": "Secretaría de Hacienda",
        }
        datos.update(extra)
        return (api or self.api).post("/api/servicios/lineas/", datos, format="json")

    def test_alta_de_linea_con_catalogos(self):
        r = self.crear_linea()
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(
            (r.data["proveedor_nombre"], r.data["estado_nombre"], r.data["tipo_sim_nombre"]),
            ("Claro", "Activa", "SIM virtual"),
        )
        self.assertEqual(self.api.get("/api/servicios/lineas/", {"search": "Hacienda"}).data["count"], 1)

    def test_numero_de_linea_unico_y_obligatorios(self):
        self.crear_linea()
        r = self.crear_linea(numero=" 2901-555000 ")
        self.assertEqual(r.status_code, 400)
        self.assertIn("numero", r.data)
        r = self.api.post("/api/servicios/lineas/", {"numero": "123"}, format="json")
        self.assertEqual(set(r.data), {"proveedor", "estado"})

    def test_internet(self):
        r = self.api.post(
            "/api/servicios/internet/",
            {"sitio": "Edificio central", "direccion": "San Martín 660", "proveedor": self.claro.id, "numero_fsan": "ALCL1234",
             "velocidad": "300 Mbps", "ip_publica": "200.1.2.3", "estado": self.activa.id, "coordenadas": "-54.80, -68.30"},
            format="json",
        )
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["proveedor_nombre"], "Claro")

    def test_proveedor_en_uso_no_se_borra(self):
        self.crear_linea()
        self.assertEqual(self.api.delete(f"/api/servicios/proveedores/{self.claro.id}/").status_code, 409)

    def test_consulta_solo_lee(self):
        consulta = cliente(ROL_CONSULTA)
        self.assertEqual(consulta.get("/api/servicios/lineas/").status_code, 200)
        self.assertEqual(consulta.get("/api/servicios/proveedores/").status_code, 200)
        self.assertEqual(self.crear_linea(api=consulta).status_code, 403)

    def test_seeds_no_recrean_lo_borrado(self):
        Proveedor.objects.filter(nombre="Supercanal").delete()
        seeds.cargar()
        self.assertFalse(Proveedor.objects.filter(nombre="Supercanal").exists())
        self.assertEqual(
            list(EstadoLinea.objects.values_list("nombre", "oculta")),
            [("Activa", False), ("Inactiva", False), ("Suspendida", False), ("Dada de baja", True)],
        )

    def test_las_dadas_de_baja_se_ocultan_del_listado(self):
        baja = EstadoLinea.objects.get(nombre="Dada de baja")
        self.crear_linea(plan="Abono 10 GB")
        self.crear_linea(numero="2901-111", estado=baja.id)
        self.assertEqual(self.api.get("/api/servicios/lineas/").data["count"], 1)
        self.assertEqual(self.api.get("/api/servicios/lineas/", {"estado": baja.id}).data["count"], 1)
        self.assertEqual(self.api.get("/api/servicios/lineas/", {"incluir_ocultas": "true"}).data["count"], 2)
        self.assertEqual(self.api.get("/api/servicios/lineas/", {"plan": "Abono 10 GB"}).data["count"], 1)
        self.assertEqual(self.api.get("/api/servicios/lineas/planes/").data, ["Abono 10 GB"])
        orden = self.api.get("/api/servicios/lineas/", {"ordering": "-area", "incluir_ocultas": "true"})
        self.assertEqual(orden.status_code, 200)

    def test_reporte_agrupado(self):
        from apps.reportes.base import CLAVE_GRUPO

        self.crear_linea()
        self.crear_linea(numero="2901-2", area="Compras")
        r = self.api.get("/api/reportes/lineas_moviles/", {"agrupar_lineas": "area"})
        self.assertEqual(r.status_code, 200, r.data)
        titulos = [f[CLAVE_GRUPO] for f in r.data["filas"] if CLAVE_GRUPO in f]
        self.assertEqual(titulos, ["Área: Compras · 1 línea", "Área: Mesa de entradas · 1 línea"])
        for formato in ("xlsx", "pdf"):
            self.assertEqual(self.api.get("/api/reportes/lineas_moviles/", {"agrupar_lineas": "proveedor", "formato": formato}).status_code, 200)
        self.assertEqual(self.api.get("/api/reportes/servicios_internet/", {"agrupar_internet": "estado"}).status_code, 200)

    def test_tercerizado_con_adjunto(self):
        import tempfile

        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.test import override_settings

        with tempfile.TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            r = self.api.post(
                "/api/servicios/tercerizados/",
                {"nombre": "BlueGin", "detalle": "Mantenimiento preventivo de SIAGEF", "expediente": "E-5812-2026",
                 "orden_compra": "337-2026", "fecha_finalizacion": "2027-10-31", "estado": self.activa.id},
                format="json",
            )
            self.assertEqual(r.status_code, 201, r.data)
            self.assertEqual(r.data["estado_nombre"], "Activa")
            # Dado de baja: sale del listado, salvo con "Todos" (incluir_ocultas)
            baja = EstadoLinea.objects.get(nombre="Dada de baja")
            otro = self.api.post("/api/servicios/tercerizados/", {"nombre": "Viejo", "estado": baja.id}, format="json")
            self.assertEqual(otro.status_code, 201, otro.data)
            self.assertEqual(self.api.get("/api/servicios/tercerizados/").data["count"], 1)
            self.assertEqual(self.api.get("/api/servicios/tercerizados/", {"incluir_ocultas": "true"}).data["count"], 2)
            archivo = SimpleUploadedFile("oc.pdf", b"%PDF-1.4 oc", content_type="application/pdf")
            d = self.api.post("/api/servicios/documentos-tercerizado/", {"tercerizado": r.data["id"], "archivo": archivo}, format="multipart")
            self.assertEqual(d.status_code, 201, d.data)
            self.assertEqual(self.api.get(f"/api/servicios/tercerizados/{r.data['id']}/").data["documentos_count"], 1)
            self.assertEqual(self.api.delete(f"/api/servicios/tercerizados/{r.data['id']}/").status_code, 204)


class FinalizacionTercerizadoTests(TestCase):
    """La fecha de finalización de un tercerizado se agenda como evento del calendario."""

    def setUp(self):
        datos_base()
        seeds.cargar()
        self.api = cliente()
        self.activa = EstadoLinea.objects.get(nombre="Activa")

    def test_evento_sincronizado(self):
        from apps.calendario.models import Evento

        url = "/api/servicios/tercerizados/"
        r = self.api.post(
            url,
            {"nombre": "Bluegin", "fecha_inicio": "2026-11-01", "fecha_finalizacion": "2027-10-31", "estado": self.activa.id},
            format="json",
        )
        self.assertEqual(r.status_code, 201, r.data)
        evento = Evento.objects.get()
        self.assertEqual((evento.motivo, str(evento.fecha_desde), str(evento.fecha_hasta)), ("FINALIZACIÓN BLUEGIN", "2027-10-31", "2027-10-31"))
        # Cambian el nombre y la fecha: se actualiza el mismo evento
        self.api.patch(f"{url}{r.data['id']}/", {"nombre": "BlueGin SA", "fecha_finalizacion": "2027-12-31"}, format="json")
        evento = Evento.objects.get()
        self.assertEqual((evento.motivo, str(evento.fecha_desde)), ("FINALIZACIÓN BLUEGIN SA", "2027-12-31"))
        # Sin fecha: se borra el evento; al volver a ponerla, se crea de nuevo
        self.api.patch(f"{url}{r.data['id']}/", {"fecha_finalizacion": None}, format="json")
        self.assertFalse(Evento.objects.exists())
        self.api.patch(f"{url}{r.data['id']}/", {"fecha_finalizacion": "2028-01-31"}, format="json")
        self.assertEqual(Evento.objects.count(), 1)
        # Fin anterior al inicio: error
        r2 = self.api.patch(f"{url}{r.data['id']}/", {"fecha_finalizacion": "2026-01-01"}, format="json")
        self.assertIn("fecha_finalizacion", r2.data)
        # Al eliminar el tercerizado se borra su evento
        self.api.delete(f"{url}{r.data['id']}/")
        self.assertFalse(Evento.objects.exists())

    def test_evento_borrado_a_mano_se_recrea_al_guardar(self):
        from apps.calendario.models import Evento

        r = self.api.post(
            "/api/servicios/tercerizados/",
            {"nombre": "Starlink", "fecha_finalizacion": "2027-07-28", "estado": self.activa.id},
            format="json",
        )
        Evento.objects.all().delete()
        self.api.patch(f"/api/servicios/tercerizados/{r.data['id']}/", {"detalle": "x"}, format="json")
        self.assertEqual(Evento.objects.get().motivo, "FINALIZACIÓN STARLINK")
