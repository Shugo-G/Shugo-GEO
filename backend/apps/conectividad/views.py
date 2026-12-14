from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import requiere_permisos

from .selectors import cortes, estado_sitios

PERMISO = "conectividad.view_estadositio"


class SitiosView(APIView):
    """GET: sitios de internet con su estado de conexión (para el mapa) y el resumen."""

    permission_classes = [requiere_permisos(PERMISO)]

    def get(self, request):
        return Response(estado_sitios())


class CortesView(APIView):
    """GET ?servicio=&dias=30: historial de cortes de conexión."""

    permission_classes = [requiere_permisos(PERMISO)]

    def get(self, request):
        return Response(cortes(request.query_params))
