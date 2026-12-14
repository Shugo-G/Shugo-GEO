"""Cómputo de días hábiles/corridos, carga de feriados y repetición de eventos."""
from calendar import monthrange
from datetime import date

import holidays
from django.conf import settings

from apps.core.fechas import es_fin_de_semana, rango_fechas

from django.db.models import Q

from .models import DiaNoLaborable, Evento, RepeticionEvento, TipoDiaNoLaborable


class ComputoDias:
    HABILES = "HABILES"
    CORRIDOS = "CORRIDOS"
    CHOICES = [(HABILES, "Días hábiles"), (CORRIDOS, "Días corridos")]


def dias_no_laborables(desde: date, hasta: date) -> dict[date, DiaNoLaborable]:
    return {d.fecha: d for d in DiaNoLaborable.objects.filter(fecha__range=(desde, hasta))}


def es_habil(dia: date, no_laborables: dict | set) -> bool:
    return not es_fin_de_semana(dia) and dia not in no_laborables


def contar_dias(desde: date, hasta: date, modo: str = ComputoDias.HABILES) -> int:
    """Cantidad de días entre dos fechas (inclusive) según el modo de cómputo."""
    if hasta < desde:
        return 0
    if modo == ComputoDias.CORRIDOS:
        return (hasta - desde).days + 1
    no_laborables = set(dias_no_laborables(desde, hasta))
    return sum(1 for dia in rango_fechas(desde, hasta) if es_habil(dia, no_laborables))


def cargar_feriados_nacionales(anio: int) -> tuple[int, int]:
    """Carga los feriados nacionales del año. No pisa registros existentes. Devuelve (creados, existentes)."""
    feriados = holidays.country_holidays(settings.SHUGO["PAIS_FERIADOS"], years=anio, language="es")
    creados = existentes = 0
    for fecha, nombre in sorted(feriados.items()):
        tipo = (
            TipoDiaNoLaborable.NO_LABORABLE
            if "turístico" in nombre.lower() or "turistico" in nombre.lower()
            else TipoDiaNoLaborable.FERIADO_NACIONAL
        )
        _, creado = DiaNoLaborable.objects.get_or_create(fecha=fecha, defaults={"tipo": tipo, "motivo": nombre})
        creados += creado
        existentes += not creado
    return creados, existentes


def _sumar_meses(fecha: date, meses: int) -> date:
    """Misma fecha `meses` después; si el día no existe en ese mes, el último del mes (31 → 30, 29/2 → 28/2)."""
    total = fecha.month - 1 + meses
    anio, mes = fecha.year + total // 12, total % 12 + 1
    return date(anio, mes, min(fecha.day, monthrange(anio, mes)[1]))


def ocurrencias_eventos(desde: date, hasta: date) -> list[dict]:
    """
    Eventos agendados que abarcan el período, con los repetidos (por mes o por
    año) desplegados en cada ocurrencia. Cada ocurrencia conserva el id del evento.
    """
    eventos = Evento.objects.filter(fecha_desde__lte=hasta).filter(
        Q(fecha_hasta__gte=desde)
        | (~Q(repetir=RepeticionEvento.NO) & (Q(repetir_hasta__isnull=True) | Q(repetir_hasta__gte=desde)))
    )
    # Eventos "FINALIZACIÓN <NOMBRE>" sincronizados con un servicio tercerizado: otro color y su propio filtro.
    de_servicios = set(eventos.filter(tercerizado__isnull=False).values_list("id", flat=True))
    resultado = []
    for evento in eventos:
        duracion = evento.fecha_hasta - evento.fecha_desde
        if evento.repetir == RepeticionEvento.NO:
            inicios = [evento.fecha_desde]
        else:
            paso = 1 if evento.repetir == RepeticionEvento.MENSUAL else 12
            # Se arranca cerca del período para no recorrer años de repeticiones.
            meses = (desde.year - evento.fecha_desde.year) * 12 + desde.month - evento.fecha_desde.month - 2
            n = max(0, meses // paso)
            inicios = []
            while (inicio := _sumar_meses(evento.fecha_desde, n * paso)) <= hasta:
                if evento.repetir_hasta and inicio > evento.repetir_hasta:
                    break
                inicios.append(inicio)
                n += 1
        for inicio in inicios:
            if inicio + duracion < desde:
                continue
            resultado.append(
                {
                    "id": evento.id,
                    "fecha_desde": inicio,
                    "fecha_hasta": inicio + duracion,
                    "motivo": evento.motivo,
                    "repetir": evento.repetir,
                    "finalizacion_servicio": evento.id in de_servicios,
                }
            )
    return sorted(resultado, key=lambda e: (e["fecha_desde"], e["motivo"]))
