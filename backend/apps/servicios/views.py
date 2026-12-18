from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.archivos import descargar_adjunto
from apps.core.viewsets import AuditedModelViewSet, CatalogoViewSet

from .models import DocumentoTercerizado, EstadoLinea, LineaMovil, Proveedor, ServicioInternet, Tercerizado, TipoSim
from .services import eliminar_evento_finalizacion, sincronizar_evento_finalizacion
from .serializers import (
    DocumentoTercerizadoSerializer,
    EstadoLineaSerializer,
    LineaMovilSerializer,
    ProveedorSerializer,
    ServicioInternetSerializer,
    TercerizadoSerializer,
    TipoSimSerializer,
)


class ProveedorViewSet(CatalogoViewSet):
    queryset = Proveedor.objects.all()
    serializer_class = ProveedorSerializer


class TipoSimViewSet(CatalogoViewSet):
    queryset = TipoSim.objects.all()
    serializer_class = TipoSimSerializer


class EstadoLineaViewSet(CatalogoViewSet):
    queryset = EstadoLinea.objects.all()
    serializer_class = EstadoLineaSerializer


class _OcultaDadasDeBaja:
    """
    En el listado no aparecen los registros con un estado que "se oculta" (p. ej. Dada de baja),
    salvo que se filtre por estado o se pida `incluir_ocultas=true`. El detalle siempre se puede abrir.
    """

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params
        if self.action == "list" and not params.get("estado") and params.get("incluir_ocultas") != "true":
            qs = qs.exclude(estado__oculta=True)
        return qs


class LineaMovilViewSet(_OcultaDadasDeBaja, AuditedModelViewSet):
    queryset = LineaMovil.objects.select_related("proveedor", "estado", "tipo_sim")
    serializer_class = LineaMovilSerializer
    filterset_fields = ["proveedor", "estado", "tipo_sim", "plan"]
    search_fields = ["numero", "numero_sim", "plan", "responsable", "area", "secretaria", "descripcion"]
    ordering_fields = None  # cualquier campo del listado

    @action(detail=False, methods=["get"])
    def planes(self, request):
        """Planes cargados (para el filtro)."""
        planes = LineaMovil.objects.exclude(plan="").values_list("plan", flat=True).distinct().order_by("plan")
        return Response(list(planes))


class ServicioInternetViewSet(_OcultaDadasDeBaja, AuditedModelViewSet):
    queryset = ServicioInternet.objects.select_related("proveedor", "estado")
    serializer_class = ServicioInternetSerializer
    filterset_fields = ["proveedor", "estado", "convenio"]
    search_fields = ["sitio", "direccion", "numero_cliente", "numero_fsan", "ip_publica", "descripcion"]
    ordering_fields = None  # cualquier campo del listado


class TercerizadoViewSet(_OcultaDadasDeBaja, AuditedModelViewSet):
    queryset = Tercerizado.objects.select_related("estado").prefetch_related("documentos")
    serializer_class = TercerizadoSerializer
    filterset_fields = ["estado"]
    search_fields = ["nombre", "detalle", "expediente", "orden_compra"]
    ordering_fields = None  # cualquier campo del listado

    def perform_create(self, serializer):
        super().perform_create(serializer)
        sincronizar_evento_finalizacion(serializer.instance)

    def perform_update(self, serializer):
        super().perform_update(serializer)
        sincronizar_evento_finalizacion(serializer.instance)

    def perform_destroy(self, instance):
        archivos = [d.archivo for d in instance.documentos.all()]
        eliminar_evento_finalizacion(instance)
        super().perform_destroy(instance)
        for archivo in archivos:
            archivo.delete(save=False)


class DocumentoTercerizadoViewSet(
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    """Adjuntos de un tercerizado. Se descargan sólo por la API."""

    queryset = DocumentoTercerizado.objects.select_related("subido_por")
    serializer_class = DocumentoTercerizadoSerializer
    filterset_fields = ["tercerizado"]
    pagination_class = None

    def perform_create(self, serializer):
        serializer.save(subido_por=self.request.user)

    def perform_destroy(self, instance):
        instance.archivo.delete(save=False)
        instance.delete()

    @action(detail=True, methods=["get"])
    def descargar(self, request, pk=None):
        documento = self.get_object()
        return descargar_adjunto(documento.archivo, documento.nombre_original)
