from django.urls import path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .serializers import TokenSerializer
from .views import CambiarPasswordView, GroupViewSet, MeView, UserViewSet

router = DefaultRouter()
router.register("usuarios", UserViewSet, basename="usuario")
router.register("roles", GroupViewSet, basename="rol")

urlpatterns = [
    path("token/", TokenObtainPairView.as_view(serializer_class=TokenSerializer), name="token_obtain_pair"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("me/", MeView.as_view(), name="me"),
    path("cambiar-password/", CambiarPasswordView.as_view(), name="cambiar-password"),
    *router.urls,
]
