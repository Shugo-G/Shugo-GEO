from datetime import date

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import AccesoModulo
from apps.accounts.roles import ROL_CONSULTA
from apps.core.testing import cliente, crear_empleado, datos_base
from apps.novedades.models import Novedad
from apps.vacaciones.models import ConceptoMovimiento, MovimientoSaldo

from .models import EstadoSolicitud, SolicitudLicencia

URL = "/api/solicitudes/licencias/"


class SolicitudesTests(TestCase):
    def setUp(self):
        self.d = datos_base()
        self.admin = cliente()
        # Un jefe con rol Consulta y permiso de escritura en el módulo Solicitudes.
        self.jefe_user = get_user_model().objects.create_user(username="jefe", password="x")
        self.jefe_user.groups.add(Group.objects.get(name=ROL_CONSULTA))
        AccesoModulo.objects.create(usuario=self.jefe_user, modulo="solicitudes", nivel="escritura")
        self.jefe = APIClient()
        self.jefe.force_authenticate(self.jefe_user)
        self.empleado = crear_empleado(self.d["area"], self.d["planta"])
        self.vacaciones = self.d["vacaciones"]
        MovimientoSaldo.objects.create(
            empleado=self.empleado,
            tipo_novedad=self.vacaciones,
            concepto=ConceptoMovimiento.ASIGNACION,
            anio=2027,
            dias=10,
            fecha=date(2027, 1, 1),
        )

    def solicitar(self, desde="2027-03-08", hasta="2027-03-12", **extra):
        datos = {"empleado": self.empleado.id, "tipo": self.vacaciones.id, "fecha_desde": desde, "fecha_hasta": hasta, **extra}
        return self.jefe.post(URL, datos, format="json")

    def test_articulos_solo_con_saldo(self):
        r = self.jefe.get(URL + "articulos/", {"empleado": self.empleado.id})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual([o["tipo_id"] for o in r.data if o["tipo_id"] == self.vacaciones.id], [self.vacaciones.id])
        self.assertNotIn(self.d["medica"].id, [o["tipo_id"] for o in r.data])

    def test_crear_valida_saldo_y_queda_pendiente(self):
        r = self.solicitar(hasta="2027-04-30")
        self.assertEqual(r.status_code, 400)
        self.assertIn("dias", r.data)
        r = self.solicitar(descripcion="Viaje")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["estado"], EstadoSolicitud.PENDIENTE)
        self.assertEqual(r.data["solicitante"], self.jefe_user.id)
        # Artículo sin saldo de días: no se puede pedir.
        r = self.solicitar(tipo=self.d["medica"].id)
        self.assertEqual(r.status_code, 400)
        self.assertIn("tipo", r.data)

    def test_registrar_crea_la_licencia_y_avisa_al_solicitante(self):
        solicitud = self.solicitar().data
        self.assertEqual(self.admin.get(URL + "resumen/").data["pendientes"], 1)
        # El jefe no puede resolver
        self.assertEqual(self.jefe.post(f"{URL}{solicitud['id']}/registrar/", {}, format="json").status_code, 403)
        r = self.admin.post(
            f"{URL}{solicitud['id']}/registrar/", {"fecha_hasta": "2027-03-10", "comentario": "Sólo 3 días"}, format="json"
        )
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["estado"], EstadoSolicitud.REGISTRADA)
        novedad = Novedad.objects.get(pk=r.data["novedad"])
        self.assertEqual((novedad.empleado, novedad.fecha_hasta), (self.empleado, date(2027, 3, 10)))
        self.assertEqual(self.admin.get(URL + "resumen/").data["pendientes"], 0)
        resumen = self.jefe.get(URL + "resumen/").data
        self.assertEqual(resumen["actualizadas"], 1)
        self.jefe.post(URL + "marcar-vistas/")
        self.assertEqual(self.jefe.get(URL + "resumen/").data["actualizadas"], 0)
        # Ya resuelta: no se vuelve a registrar
        self.assertEqual(self.admin.post(f"{URL}{solicitud['id']}/rechazar/", {}, format="json").status_code, 400)

    def test_rechazar_y_cancelar(self):
        primera = self.solicitar().data
        segunda = self.solicitar(desde="2027-03-15", hasta="2027-03-15").data
        r = self.admin.post(f"{URL}{primera['id']}/rechazar/", {"comentario": "No corresponde"}, format="json")
        self.assertEqual((r.data["estado"], r.data["comentario"]), (EstadoSolicitud.RECHAZADA, "No corresponde"))
        self.assertFalse(Novedad.objects.exists())
        r = self.jefe.post(f"{URL}{segunda['id']}/cancelar/")
        self.assertEqual(r.data["estado"], EstadoSolicitud.CANCELADA)

    def test_cada_solicitante_ve_solo_las_suyas(self):
        self.solicitar()
        otro = get_user_model().objects.create_user(username="otro", password="x")
        AccesoModulo.objects.create(usuario=otro, modulo="solicitudes", nivel="escritura")
        api = APIClient()
        api.force_authenticate(otro)
        self.assertEqual(api.get(URL).data, [])
        self.assertEqual(len(self.admin.get(URL).data), 1)
        # Sin permiso de crear (rol Consulta sin ajuste) no puede pedir.
        self.assertEqual(cliente(ROL_CONSULTA, "lector").post(URL, {}, format="json").status_code, 403)
        self.assertEqual(SolicitudLicencia.objects.count(), 1)
