"""
Estado del personal para el Inicio.

Un empleado está "trabajando" (activo) en una fecha si no tiene ninguna novedad
vigente. Si tiene varias superpuestas se muestran todas y cuenta en el resumen
de cada artículo de licencia.

Al mirar el día de hoy se suma el horario de cada agente: quien no tiene
licencias pero está fuera de su horario (o es fin de semana / día no laborable)
figura como "Inactivo". También figura Inactivo quien tiene situación de revista
Inactivo. El contador de Inactivos suma además a los que tienen alguna licencia:
Total = Trabajando + Inactivos.
"""
from calendar import isleap
from collections import Counter
from datetime import date

from datetime import timedelta

from django.utils import timezone

from apps.calendario.models import DiaNoLaborable, Evento
from apps.calendario.serializers import DiaNoLaborableSerializer
from apps.calendario.services import es_habil
from apps.core.fechas import es_fin_de_semana, hoy, parse_periodo, rango_fechas
from apps.novedades.models import TipoNovedad
from apps.organizacion.models import TipoUnidad
from apps.organizacion.selectors import Arbol
from apps.novedades.selectors import novedad_vigente_en, novedades_por_empleado, resumir_novedad
from apps.personal.models import SituacionRevista
from apps.personal.selectors import filtrar_empleados

# Días hacia adelante que el aviso del Inicio muestra los próximos eventos.
DIAS_PROXIMOS_EVENTOS = 7

ESTADO_TRABAJANDO = "trabajando"
ESTADO_INACTIVO = "inactivo"


def _empleados_del_periodo(params, hasta):
    return list(filtrar_empleados(params).filter(fecha_ingreso__lte=hasta))


def es_cumpleanios(nacimiento: date | None, dia: date | None) -> bool:
    """El día coincide con el cumpleaños (quien nació un 29/2 lo festeja el 28/2 en años no bisiestos)."""
    if not nacimiento or not dia:
        return False
    if (nacimiento.month, nacimiento.day) == (dia.month, dia.day):
        return True
    return (nacimiento.month, nacimiento.day) == (2, 29) and (dia.month, dia.day) == (2, 28) and not isleap(dia.year)


def _fila_empleado(empleado, novedades, arbol: Arbol, dia: date | None = None, en_horario: bool | None = None) -> dict:
    direccion = arbol.agrupador(empleado.unidad_id)
    subdireccion = arbol.agrupador(empleado.unidad_id, TipoUnidad.SUBDIRECCION)
    if subdireccion is not None and subdireccion.tipo != TipoUnidad.SUBDIRECCION:
        subdireccion = None
    revista_inactivo = empleado.situacion_revista == SituacionRevista.INACTIVO
    return {
        "id": empleado.id,
        "legajo": empleado.legajo,
        "nombre": empleado.nombre_completo,
        # Para la tarjeta del Inicio: nombre corto; con cargo → cargo + nombre corto de la unidad;
        # sin cargo → nombre completo de la unidad ("unidad").
        "nombre_tarjeta": empleado.nombre_tarjeta,
        "cargo": empleado.cargo.nombre if empleado.cargo_id else "",
        "unidad_corta": empleado.unidad.nombre_tarjeta,
        "horario": empleado.horario,
        # Sólo al mirar hoy: dentro de su horario en un día hábil. None = no aplica (otra fecha o período).
        "en_horario": en_horario,
        "unidad_id": empleado.unidad_id,
        "unidad": empleado.unidad.nombre,
        "unidad_tipo": empleado.unidad.get_tipo_display(),
        "unidad_ruta": arbol.ruta(empleado.unidad_id),
        # Dirección a la que pertenece (o la Dirección General si depende directamente de ella).
        "direccion_id": direccion.id if direccion else None,
        "direccion": direccion.nombre if direccion else "",
        # Subdirección (dentro de la columna de su dirección, en una sección aparte).
        "subdireccion_id": subdireccion.id if subdireccion else None,
        "subdireccion": subdireccion.nombre if subdireccion else "",
        "modalidad_id": empleado.modalidad_id,
        "modalidad": empleado.modalidad.nombre,
        "modalidad_etiqueta": empleado.modalidad.etiqueta,
        "revista_inactivo": revista_inactivo,
        # Sin licencias y en funciones (puede estar fuera de su horario: ver `inactivo`).
        "trabajando": not novedades and not revista_inactivo,
        # Sin licencias pero no trabajando: fuera de su horario (sólo hoy) o con revista Inactivo.
        "inactivo": not novedades and (revista_inactivo or en_horario is False),
        "novedades": [resumir_novedad(n) for n in novedades],
        # Sólo cuando se mira un día: la tarjeta del Inicio se muestra festiva. No se expone la fecha de nacimiento.
        "cumpleanios": es_cumpleanios(empleado.fecha_nacimiento, dia),
    }


def _coincide_estado(fila: dict, estados: list[str]) -> bool:
    if not estados:
        return True
    tipos = {str(n["tipo_id"]) for n in fila["novedades"]}
    trabajando = fila["trabajando"] and not fila["inactivo"]
    return (
        (ESTADO_TRABAJANDO in estados and trabajando)
        # Igual que el contador: fuera de horario, revista Inactivo o con alguna licencia.
        or (ESTADO_INACTIVO in estados and not trabajando)
        or bool(tipos.intersection(estados))
    )


def estado_personal(params) -> dict:
    """Resumen (tarjetas) y detalle por empleado para un día o un período."""
    desde, hasta = parse_periodo(params)
    empleados = _empleados_del_periodo(params, hasta)
    novedades = novedades_por_empleado(desde, hasta, [e.id for e in empleados])

    no_laborables = DiaNoLaborable.objects.filter(fecha__range=(desde, hasta))
    dia_habil = desde == hasta and es_habil(desde, {d.fecha for d in no_laborables})
    # El horario sólo tiene sentido para "ahora": se evalúa únicamente al mirar el día de hoy.
    es_hoy = desde == hasta == hoy()
    hora_actual = timezone.localtime().time()

    arbol = Arbol()
    filas = []
    por_tipo = Counter()
    trabajando = 0
    for empleado in empleados:
        en_horario = (dia_habil and empleado.en_horario(hora_actual)) if es_hoy else None
        fila = _fila_empleado(
            empleado, novedades.get(empleado.id, []), arbol, desde if desde == hasta else None, en_horario
        )
        filas.append(fila)
        if fila["trabajando"] and not fila["inactivo"]:
            trabajando += 1
        for tipo_id in {n["tipo_id"] for n in fila["novedades"]}:
            por_tipo[tipo_id] += 1

    estados = [e for e in (params.get("estado") or "").split(",") if e]
    tipos = TipoNovedad.objects.filter(activo=True) | TipoNovedad.objects.filter(id__in=por_tipo.keys())

    return {
        "desde": desde,
        "hasta": hasta,
        "es_un_dia": desde == hasta,
        "es_hoy": es_hoy,
        "dia_habil": dia_habil,
        "resumen": {
            "total": len(empleados),
            # En horario y sin licencias (si no se mira hoy: sin licencias).
            "trabajando": trabajando,
            # Todos los que no están trabajando: fuera de horario, revista Inactivo o con licencia.
            "inactivos": len(empleados) - trabajando,
            "por_tipo": [
                {"id": t.id, "nombre": t.nombre, "color": t.color, "cantidad": por_tipo.get(t.id, 0)}
                for t in tipos.distinct().order_by("orden", "nombre")
            ],
        },
        "empleados": [f for f in filas if _coincide_estado(f, estados)],
        # Columnas de la vista por dirección, en el orden de la estructura.
        "grupos": [
            {
                "id": u.id,
                "nombre": u.nombre,
                "tipo": u.get_tipo_display(),
                # Subdirecciones de la dirección (secciones dentro de su columna), en el orden de la estructura.
                "subdirecciones": [
                    {"id": s.id, "nombre": s.nombre}
                    for s in arbol.agrupadores(TipoUnidad.SUBDIRECCION)
                    if s.tipo == TipoUnidad.SUBDIRECCION and arbol.agrupador(s.id) == u
                ],
            }
            for u in arbol.agrupadores()
        ],
        "no_laborables": DiaNoLaborableSerializer(no_laborables, many=True).data,
        # Eventos agendados del período y de los próximos días (aviso del Inicio).
        "eventos": eventos_proximos(desde, hasta),
    }


def eventos_proximos(desde: date, hasta: date) -> list[dict]:
    """Eventos que abarcan el período o empiezan en los DIAS_PROXIMOS_EVENTOS siguientes."""
    limite = hasta + timedelta(days=DIAS_PROXIMOS_EVENTOS)
    eventos = Evento.objects.filter(fecha_desde__lte=limite, fecha_hasta__gte=desde).order_by("fecha_desde", "motivo")
    return [
        {
            "id": e.id,
            "desde": e.fecha_desde,
            "hasta": e.fecha_hasta,
            "motivo": e.motivo,
            "en_curso": e.fecha_desde <= hasta,
        }
        for e in eventos
    ]


def grilla_periodo(params) -> dict:
    """
    Grilla empleado × día para responder "¿cómo estará conformado el equipo
    durante un período?". Incluye cuántos trabajan cada día hábil.
    """
    desde, hasta = parse_periodo(params, max_dias=92)
    fecha_hoy = hoy()
    empleados = _empleados_del_periodo(params, hasta)
    novedades = novedades_por_empleado(desde, hasta, [e.id for e in empleados])
    no_laborables = {d.fecha: d for d in DiaNoLaborable.objects.filter(fecha__range=(desde, hasta))}
    dias = list(rango_fechas(desde, hasta))

    arbol = Arbol()
    trabajando_por_dia = Counter()
    filas = []
    for empleado in empleados:
        celdas = {}
        for dia in dias:
            if empleado.fecha_ingreso > dia:
                continue
            # Las novedades abiertas (fin desconocido) no se proyectan después de hoy.
            vigentes = [
                n
                for n in novedades.get(empleado.id, [])
                if novedad_vigente_en(n, dia) and not (n.fecha_hasta is None and dia > fecha_hoy)
            ]
            if vigentes:
                celdas[dia.isoformat()] = [
                    {"novedad_id": n.id, "tipo_id": n.tipo_id, "tipo": n.tipo.nombre, "color": n.tipo.color}
                    for n in vigentes
                ]
            if not vigentes and empleado.situacion_revista != SituacionRevista.INACTIVO:
                trabajando_por_dia[dia] += 1
        fila = _fila_empleado(empleado, novedades.get(empleado.id, []), arbol)
        fila["celdas"] = celdas
        filas.append(fila)

    estados = [e for e in (params.get("estado") or "").split(",") if e]
    return {
        "desde": desde,
        "hasta": hasta,
        "dias": [
            {
                "fecha": dia,
                "fin_de_semana": es_fin_de_semana(dia),
                "no_laborable": (
                    {"tipo": no_laborables[dia].get_tipo_display(), "motivo": no_laborables[dia].motivo}
                    if dia in no_laborables
                    else None
                ),
                "trabajando": trabajando_por_dia.get(dia, 0),
            }
            for dia in dias
        ],
        "empleados": [f for f in filas if _coincide_estado(f, estados)],
    }
