"""Datos: el detalle automático "Asignación AAAA" de las asignaciones queda en blanco (el año tiene su columna)."""
import re

from django.db import migrations


def adelante(apps, schema_editor):
    MovimientoSaldo = apps.get_model("vacaciones", "MovimientoSaldo")
    automatico = re.compile(r"^Asignación \d{4}$")
    ids = [
        m.id
        for m in MovimientoSaldo.objects.filter(concepto="ASIGNACION", motivo__startswith="Asignación ").only("id", "motivo")
        if automatico.match(m.motivo)
    ]
    MovimientoSaldo.objects.filter(id__in=ids).update(motivo="")


class Migration(migrations.Migration):
    dependencies = [("vacaciones", "0004_preferencia_por_anio")]

    operations = [migrations.RunPython(adelante, migrations.RunPython.noop)]
