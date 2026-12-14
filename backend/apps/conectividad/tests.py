from datetime import timedelta
from unittest import mock

from django.test import TestCase
from django.utils import timezone

from apps.core.testing import ROL_CONSULTA, cliente, datos_base
from apps.servicios import seeds as seeds_servicios
from apps.servicios.models import EstadoLinea, Proveedor, ServicioInternet, parsear_coordenadas

from .models import Corte, EstadoConexion, EstadoSitio
from .services import ResultadoPing, chequear_todos


class ConectividadTests(TestCase):
    def setUp(self):
        datos_base()
        seeds_servicios.cargar()
        self.activa = EstadoLinea.objects.get(nombre="Activa")
        proveedor = Proveedor.objects.first()
        crear = lambda sitio, ip, coord="-54.81, -68.31": ServicioInternet.objects.create(
            sitio=sitio, proveedor=proveedor, estado=self.activa, ip_publica=ip, coordenadas=coord
        )
        self.intendencia = crear("Intendencia", "179.62.169.212")
        self.polideportivo = crear("Polideportivo", "179.62.169.218")
        self.sin_ip = crear("Biblioteca", "")
        self.respuestas = {"179.62.169.212": True, "179.62.169.218": True}

    def ciclo(self):
        pinger = lambda ips: {ip: ResultadoPing(responde=self.respuestas.get(ip, False), latencia_ms=12.0, perdida=0) for ip in ips}
        return chequear_todos(pinger)

    def estado(self, servicio):
        return EstadoSitio.objects.get(servicio=servicio).estado

    def test_parsear_coordenadas(self):
        self.assertEqual(parsear_coordenadas("-54.814087, -68.336674"), (-54.814087, -68.336674))
        self.assertEqual(parsear_coordenadas("-54.8 -68.3"), (-54.8, -68.3))
        self.assertIsNone(parsear_coordenadas("cerca del puerto"))
        self.assertIsNone(parsear_coordenadas("-154.8, -68.3"))

    def test_corte_tras_tres_fallos_y_reconexion(self):
        self.assertEqual(self.ciclo(), {"CON_CONEXION": 2, "SIN_IP": 1})
        self.respuestas["179.62.169.218"] = False
        self.ciclo()
        self.ciclo()
        # Dos fallos: todavía no es un corte
        self.assertEqual(self.estado(self.polideportivo), EstadoConexion.CON_CONEXION)
        self.assertFalse(Corte.objects.exists())
        self.ciclo()
        self.assertEqual(self.estado(self.polideportivo), EstadoConexion.SIN_CONEXION)
        corte = Corte.objects.get()
        estado = EstadoSitio.objects.get(servicio=self.polideportivo)
        # El corte arranca en el primer chequeo fallido
        self.assertEqual(corte.inicio, estado.desde)
        self.assertIsNone(corte.fin)
        self.ciclo()  # sigue caído: no se duplica el corte
        self.assertEqual(Corte.objects.count(), 1)
        self.respuestas["179.62.169.218"] = True
        self.ciclo()
        corte.refresh_from_db()
        self.assertIsNotNone(corte.fin)
        self.assertEqual(self.estado(self.polideportivo), EstadoConexion.CON_CONEXION)

    def test_cambio_de_ip_reinicia_y_cierra_el_corte(self):
        self.respuestas["179.62.169.218"] = False
        for _ in range(3):
            self.ciclo()
        self.polideportivo.ip_publica = "179.62.169.219"
        self.polideportivo.save()
        self.respuestas["179.62.169.219"] = True
        self.ciclo()
        self.assertIsNotNone(Corte.objects.get().fin)
        self.assertEqual(self.estado(self.polideportivo), EstadoConexion.CON_CONEXION)

    def test_api_sitios_y_cortes(self):
        api = cliente(ROL_CONSULTA)
        r = api.get("/api/conectividad/sitios/")
        self.assertEqual(r.status_code, 200, r.data)
        # Sin chequeos: pendientes y el monitor figura detenido
        self.assertEqual(r.data["resumen"]["PENDIENTE"], 2)
        self.assertEqual(r.data["resumen"]["SIN_IP"], 1)
        self.assertTrue(r.data["monitor_detenido"])
        self.respuestas["179.62.169.218"] = False
        for _ in range(3):
            self.ciclo()
        r = api.get("/api/conectividad/sitios/")
        self.assertFalse(r.data["monitor_detenido"])
        sitios = {s["sitio"]: s for s in r.data["sitios"]}
        self.assertEqual(sitios["Polideportivo"]["estado"], "SIN_CONEXION")
        self.assertEqual((sitios["Intendencia"]["latitud"], sitios["Intendencia"]["longitud"]), (-54.81, -68.31))
        self.assertEqual(sitios["Intendencia"]["disponibilidad"], 100.0)
        cortes = api.get("/api/conectividad/cortes/", {"servicio": self.polideportivo.id}).data
        self.assertEqual(len(cortes), 1)
        self.assertTrue(cortes[0]["en_curso"])

    def test_sitio_oculto_no_se_monitorea(self):
        baja, _ = EstadoLinea.objects.update_or_create(nombre="Dada de baja", defaults={"oculta": True})
        self.intendencia.estado = baja
        self.intendencia.save()
        self.assertEqual(self.ciclo(), {"CON_CONEXION": 1, "SIN_IP": 1})

    def test_disponibilidad_con_un_corte(self):
        from .selectors import estado_sitios

        self.ciclo()
        estado = EstadoSitio.objects.get(servicio=self.intendencia)
        ahora = timezone.now()
        estado.monitoreado_desde = ahora - timedelta(hours=10)
        estado.save()
        Corte.objects.create(servicio=self.intendencia, ip=estado.ip, inicio=ahora - timedelta(hours=2), fin=ahora - timedelta(hours=1))
        sitio = next(s for s in estado_sitios()["sitios"] if s["id"] == self.intendencia.id)
        self.assertAlmostEqual(sitio["disponibilidad"], 90.0, places=1)

    def test_validacion_de_coordenadas_e_ip(self):
        api = cliente()
        datos = {"sitio": "X", "proveedor": Proveedor.objects.first().id, "estado": self.activa.id}
        r = api.post("/api/servicios/internet/", {**datos, "coordenadas": "en el centro"}, format="json")
        self.assertIn("coordenadas", r.data)
        r = api.post("/api/servicios/internet/", {**datos, "ip_publica": "179.62.300.1"}, format="json")
        self.assertIn("ip_publica", r.data)

    def test_sin_permiso(self):
        from apps.accounts.models import AccesoModulo

        api = cliente(ROL_CONSULTA)
        from django.contrib.auth import get_user_model

        usuario = get_user_model().objects.get(username=ROL_CONSULTA.lower())
        AccesoModulo.objects.create(usuario=usuario, modulo="conectividad", nivel="ninguno")
        self.assertEqual(api.get("/api/conectividad/sitios/").status_code, 403)

    @mock.patch("apps.conectividad.services._modo_ping", return_value="sistema")
    def test_ping_del_sistema_interpreta_la_salida(self, _):
        from .services import _ping_sistema

        salida = "3 packets transmitted, 2 received, 33% packet loss, time 602ms\nrtt min/avg/max/mdev = 10.1/12.34/15.0/2.0 ms\n"
        with mock.patch("subprocess.run", return_value=mock.Mock(stdout=salida)):
            r = _ping_sistema("1.2.3.4", 3, 1.5)
        self.assertEqual((r.responde, r.latencia_ms, r.perdida), (True, 12.3, 33))
