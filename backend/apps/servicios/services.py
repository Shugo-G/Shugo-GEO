"""Reglas de negocio de los servicios."""
from django.db import transaction

from apps.calendario.models import Evento

from .models import Tercerizado


def motivo_finalizacion(tercerizado: Tercerizado) -> str:
    return f"FINALIZACIÓN {tercerizado.nombre}".upper()


@transaction.atomic
def sincronizar_evento_finalizacion(tercerizado: Tercerizado) -> None:
    """
    Mantiene el evento "FINALIZACIÓN <NOMBRE>" del calendario en la fecha de
    finalización del servicio: lo crea, lo actualiza o lo borra si no hay fecha.
    """
    evento = tercerizado.evento_finalizacion
    fecha = tercerizado.fecha_finalizacion
    if fecha is None:
        if evento is not None:
            tercerizado.evento_finalizacion = None
            tercerizado.save(update_fields=["evento_finalizacion"])
            evento.delete()
        return
    if evento is None:
        evento = Evento(motivo=motivo_finalizacion(tercerizado))
    evento.fecha_desde = evento.fecha_hasta = fecha
    evento.motivo = motivo_finalizacion(tercerizado)
    evento.save()
    if tercerizado.evento_finalizacion_id != evento.id:
        tercerizado.evento_finalizacion = evento
        tercerizado.save(update_fields=["evento_finalizacion"])


def eliminar_evento_finalizacion(tercerizado: Tercerizado) -> None:
    if tercerizado.evento_finalizacion_id:
        Evento.objects.filter(pk=tercerizado.evento_finalizacion_id).delete()
