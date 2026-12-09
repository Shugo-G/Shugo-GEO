"""Datos: evento "FINALIZACIÓN <NOMBRE>" en el calendario para los tercerizados con fecha de finalización."""
from django.db import migrations


def adelante(apps, schema_editor):
    Tercerizado = apps.get_model("servicios", "Tercerizado")
    Evento = apps.get_model("calendario", "Evento")
    for tercerizado in Tercerizado.objects.filter(fecha_finalizacion__isnull=False, evento_finalizacion__isnull=True):
        fecha = tercerizado.fecha_finalizacion
        evento = Evento.objects.create(
            fecha_desde=fecha, fecha_hasta=fecha, motivo=f"FINALIZACIÓN {tercerizado.nombre}".upper()
        )
        tercerizado.evento_finalizacion = evento
        tercerizado.save(update_fields=["evento_finalizacion"])


def atras(apps, schema_editor):
    Tercerizado = apps.get_model("servicios", "Tercerizado")
    Evento = apps.get_model("calendario", "Evento")
    ids = list(Tercerizado.objects.exclude(evento_finalizacion=None).values_list("evento_finalizacion_id", flat=True))
    Tercerizado.objects.update(evento_finalizacion=None)
    Evento.objects.filter(id__in=ids).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("servicios", "0007_tercerizado_inicio_evento_internet_descripcion"),
        ("calendario", "0004_evento_repetir"),
    ]

    operations = [migrations.RunPython(adelante, atras)]
