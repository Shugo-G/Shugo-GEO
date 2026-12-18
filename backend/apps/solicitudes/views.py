from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from apps.core.fechas import parse_fecha_param
from apps.novedades.models import TipoNovedad
from apps.novedades.services import calcular_dias
from apps.personal.models import Empleado

from .serializers import ResolucionSerializer, SolicitudLicenciaSerializer
from .selectors import articulos_con_saldo, resumen, solicitudes_visibles
from .services import (
    cancelar_solicitud,
    marcar_vistas,
    puede_resolver,
    puede_solicitar,
    rechazar_solicitud,
    registrar_solicitud,
)

ACCIONES_DE_SOLICITANTE = {"create", "cancelar"}
ACCIONES_DE_RESOLUCION = {"registrar", "rechazar"}
ACCIONES_DEL_FORMULARIO = {"empleados", "articulos", "calcular_dias"}


class PermisoSolicitudes(BasePermission):
    """
    Crean solicitudes quienes tienen ese permiso; las registran o rechazan quienes
    registran licencias. El resto de las acciones (ver, avisos) es para cualquiera de ellos.
    """

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if view.action in ACCIONES_DE_RESOLUCION:
            return puede_resolver(user)
        if view.action in ACCIONES_DE_SOLICITANTE:
            return puede_solicitar(user)
        if view.action in ACCIONES_DEL_FORMULARIO:
            return puede_solicitar(user) or puede_resolver(user)
        return puede_solicitar(user) or puede_resolver(user) or user.has_perm("solicitudes.view_solicitudlicencia")


class SolicitudLicenciaViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = SolicitudLicenciaSerializer
    permission_classes = [PermisoSolicitudes]
    pagination_class = None
    filterset_fields = ["estado", "empleado"]

    def get_queryset(self):
        return solicitudes_visibles(self.request.user)

    def perform_create(self, serializer):
        serializer.save(creado_por=self.request.user)

    @action(detail=False, methods=["get"])
    def resumen(self, request):
        return Response(
            {**resumen(request.user), "puede_resolver": puede_resolver(request.user), "puede_solicitar": puede_solicitar(request.user)}
        )

    @action(detail=False, methods=["post"], url_path="marcar-vistas")
    def marcar_vistas(self, request):
        return Response({"marcadas": marcar_vistas(request.user)})

    @action(detail=False, methods=["get"])
    def empleados(self, request):
        """Agentes a los que se les puede pedir una licencia (no exige permiso sobre Personal)."""
        empleados = Empleado.objects.vigentes().order_by("apellido", "nombre")
        return Response([{"id": e.id, "nombre": e.nombre_completo} for e in empleados])

    @action(detail=False, methods=["get"])
    def articulos(self, request):
        empleado = Empleado.objects.filter(pk=request.query_params.get("empleado") or 0).first()
        if empleado is None:
            raise ValidationError({"empleado": "Indique el agente."})
        return Response(articulos_con_saldo(empleado))

    @action(detail=False, methods=["get"], url_path="calcular-dias")
    def calcular_dias(self, request):
        tipo = TipoNovedad.objects.filter(pk=request.query_params.get("tipo") or 0).first()
        desde = parse_fecha_param(request.query_params.get("desde"), "desde")
        hasta = parse_fecha_param(request.query_params.get("hasta"), "hasta")
        if tipo is None or desde is None or hasta is None:
            raise ValidationError({"detail": "Indique artículo, desde y hasta."})
        return Response({"dias": calcular_dias(tipo, desde, hasta) if hasta >= desde else 0})

    def _resolucion(self, request):
        datos = ResolucionSerializer(data=request.data)
        datos.is_valid(raise_exception=True)
        valores = dict(datos.validated_data)
        return valores, valores.pop("comentario", "")

    @action(detail=True, methods=["post"])
    def registrar(self, request, pk=None):
        cambios, comentario = self._resolucion(request)
        solicitud = registrar_solicitud(self.get_object(), request.user, cambios, comentario)
        return Response(self.get_serializer(solicitud).data)

    @action(detail=True, methods=["post"])
    def rechazar(self, request, pk=None):
        _, comentario = self._resolucion(request)
        solicitud = rechazar_solicitud(self.get_object(), request.user, comentario)
        return Response(self.get_serializer(solicitud).data)

    @action(detail=True, methods=["post"])
    def cancelar(self, request, pk=None):
        solicitud = cancelar_solicitud(self.get_object(), request.user)
        return Response(self.get_serializer(solicitud).data)
