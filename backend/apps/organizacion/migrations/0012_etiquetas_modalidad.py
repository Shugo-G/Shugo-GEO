"""Datos: etiqueta inicial de cada modalidad con las iniciales de su nombre (PLANTA PERMANENTE → PP)."""
from django.db import migrations

CONECTORES = {"de", "del", "la", "las", "los", "el", "y", "e", "a", "por", "en"}


def iniciales(nombre: str) -> str:
    palabras = [p for p in nombre.replace("-", " ").split() if p.lower() not in CONECTORES]
    return "".join(p[0] for p in palabras).upper()[:10]


def adelante(apps, schema_editor):
    Modalidad = apps.get_model("organizacion", "ModalidadContratacion")
    for modalidad in Modalidad.objects.filter(etiqueta=""):
        modalidad.etiqueta = iniciales(modalidad.nombre)
        modalidad.save(update_fields=["etiqueta"])


class Migration(migrations.Migration):
    dependencies = [("organizacion", "0011_historicalmodalidadcontratacion_etiqueta_and_more")]

    operations = [migrations.RunPython(adelante, migrations.RunPython.noop)]
