"""Datos: el campo "Activa" de los tercerizados pasa al estado del servicio (Activa / Inactiva)."""
from django.db import migrations


def adelante(apps, schema_editor):
    EstadoLinea = apps.get_model("servicios", "EstadoLinea")
    Tercerizado = apps.get_model("servicios", "Tercerizado")
    if not Tercerizado.objects.exists():
        return

    def estado(nombre, orden):
        existente = EstadoLinea.objects.filter(nombre__iexact=nombre).first()
        return existente or EstadoLinea.objects.create(nombre=nombre, orden=orden)

    Tercerizado.objects.filter(activa=True).update(estado=estado("Activa", 0))
    Tercerizado.objects.filter(activa=False).update(estado=estado("Inactiva", 1))


class Migration(migrations.Migration):
    dependencies = [("servicios", "0004_tercerizado_estado")]

    operations = [migrations.RunPython(adelante, migrations.RunPython.noop)]
