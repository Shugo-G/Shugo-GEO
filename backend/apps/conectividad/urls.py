from django.urls import path

from .views import CortesView, SitiosView

urlpatterns = [
    path("sitios/", SitiosView.as_view(), name="conectividad-sitios"),
    path("cortes/", CortesView.as_view(), name="conectividad-cortes"),
]
