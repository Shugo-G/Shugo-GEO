"""Datos: marca como "día del cumpleaños" al artículo ART. 36.E, si existe."""
from django.db import migrations


def adelante(apps, schema_editor):
    TipoNovedad = apps.get_model("novedades", "TipoNovedad")
    TipoNovedad.objects.filter(nombre__istartswith="ART. 36.E").update(dia_cumpleanios=True)


class Migration(migrations.Migration):
    dependencies = [("novedades", "0014_tiponovedad_dia_cumpleanios")]

    operations = [migrations.RunPython(adelante, migrations.RunPython.noop)]
