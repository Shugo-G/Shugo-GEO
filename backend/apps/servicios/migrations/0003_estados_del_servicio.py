"""
Datos: el estado "Dada de baja" se oculta de los listados, se agrega "Inactiva"
si no existe y los sitios de internet existentes quedan en estado "Activa".
"""
from django.db import migrations


def adelante(apps, schema_editor):
    EstadoLinea = apps.get_model("servicios", "EstadoLinea")
    ServicioInternet = apps.get_model("servicios", "ServicioInternet")

    EstadoLinea.objects.filter(nombre__icontains="baja").update(oculta=True)
    if EstadoLinea.objects.exists() and not EstadoLinea.objects.filter(nombre__iexact="Inactiva").exists():
        activa = EstadoLinea.objects.filter(nombre__iexact="Activa").first()
        EstadoLinea.objects.create(nombre="Inactiva", orden=(activa.orden + 1) if activa else 0)

    if ServicioInternet.objects.filter(estado__isnull=True).exists():
        activa = EstadoLinea.objects.filter(nombre__iexact="Activa").first()
        if activa is None:
            activa = EstadoLinea.objects.create(nombre="Activa", orden=0)
        ServicioInternet.objects.filter(estado__isnull=True).update(estado=activa)


class Migration(migrations.Migration):
    dependencies = [("servicios", "0002_alter_estadolinea_options_and_more")]

    operations = [migrations.RunPython(adelante, migrations.RunPython.noop)]
