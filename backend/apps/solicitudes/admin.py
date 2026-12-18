from django.contrib import admin
from simple_history.admin import SimpleHistoryAdmin

from .models import SolicitudLicencia


@admin.register(SolicitudLicencia)
class SolicitudLicenciaAdmin(SimpleHistoryAdmin):
    list_display = ["empleado", "tipo", "fecha_desde", "fecha_hasta", "estado", "creado_por", "creado"]
    list_filter = ["estado", "tipo"]
