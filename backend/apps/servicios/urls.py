from rest_framework.routers import DefaultRouter

from .views import (
    DocumentoTercerizadoViewSet,
    EstadoLineaViewSet,
    LineaMovilViewSet,
    ProveedorViewSet,
    ServicioInternetViewSet,
    TercerizadoViewSet,
    TipoSimViewSet,
)

router = DefaultRouter()
router.register("proveedores", ProveedorViewSet)
router.register("tipos-sim", TipoSimViewSet)
router.register("estados-linea", EstadoLineaViewSet)
router.register("lineas", LineaMovilViewSet)
router.register("internet", ServicioInternetViewSet)
router.register("tercerizados", TercerizadoViewSet)
router.register("documentos-tercerizado", DocumentoTercerizadoViewSet)

urlpatterns = router.urls
