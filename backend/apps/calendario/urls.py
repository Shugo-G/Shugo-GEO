from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import DiaNoLaborableViewSet, EventosCalendarioView, EventoViewSet

router = DefaultRouter()
router.register("no-laborables", DiaNoLaborableViewSet)
router.register("agenda", EventoViewSet)

urlpatterns = [
    path("eventos/", EventosCalendarioView.as_view(), name="calendario-eventos"),
    *router.urls,
]
