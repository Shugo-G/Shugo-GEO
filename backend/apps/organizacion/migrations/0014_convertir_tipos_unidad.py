"""
Datos: el tipo "Área" pasa a "Departamento" y las subdirecciones que dependen
directamente de la Dirección General pasan a "Subdirección General".
"""
from django.db import migrations


def adelante(apps, schema_editor):
    for modelo in ("UnidadOrganizativa", "HistoricalUnidadOrganizativa"):
        Unidad = apps.get_model("organizacion", modelo)
        Unidad.objects.filter(tipo="AREA").update(tipo="DEPARTAMENTO")

    Unidad = apps.get_model("organizacion", "UnidadOrganizativa")
    generales = Unidad.objects.filter(tipo="SUBDIRECCION", padre__tipo="DIRECCION_GENERAL")
    ids = list(generales.values_list("id", flat=True))
    generales.update(tipo="SUBDIRECCION_GENERAL")
    apps.get_model("organizacion", "HistoricalUnidadOrganizativa").objects.filter(
        id__in=ids, tipo="SUBDIRECCION"
    ).update(tipo="SUBDIRECCION_GENERAL")


def atras(apps, schema_editor):
    for modelo in ("UnidadOrganizativa", "HistoricalUnidadOrganizativa"):
        Unidad = apps.get_model("organizacion", modelo)
        Unidad.objects.filter(tipo__in=["DEPARTAMENTO", "DIVISION"]).update(tipo="AREA")
        Unidad.objects.filter(tipo="SUBDIRECCION_GENERAL").update(tipo="SUBDIRECCION")


class Migration(migrations.Migration):
    dependencies = [("organizacion", "0013_tipos_unidad_y_resaltar_cargo")]

    operations = [migrations.RunPython(adelante, atras)]
