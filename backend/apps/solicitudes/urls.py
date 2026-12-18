from rest_framework.routers import SimpleRouter

from .views import SolicitudLicenciaViewSet

router = SimpleRouter()
router.register("licencias", SolicitudLicenciaViewSet, basename="solicitud-licencia")

urlpatterns = router.urls
