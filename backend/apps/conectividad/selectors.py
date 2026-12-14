"""Lecturas del mapa de conectividad: sitios con su estado y cortes con su duración."""
from datetime import datetime, timedelta

from django.db.models import Q
from django.utils import timezone

from apps.servicios.models import parsear_coordenadas

from .models import Corte, EstadoConexion, EstadoSitio
from .services import configuracion, sitios_monitoreados

DIAS_DISPONIBILIDAD = 7


def _segundos_sin_conexion(cortes: list[Corte], desde: datetime, hasta: datetime) -> float:
    total = 0.0
    for corte in cortes:
        inicio, fin = max(corte.inicio, desde), min(corte.fin or hasta, hasta)
        if fin > inicio:
            total += (fin - inicio).total_seconds()
    return total


def estado_sitios() -> dict:
    """
    Todos los sitios monitoreados (con o sin coordenadas) con su último estado,
    la disponibilidad de los últimos días y un resumen por estado.
    """
    ahora = timezone.now()
    desde = ahora - timedelta(days=DIAS_DISPONIBILIDAD)
    sitios = list(sitios_monitoreados())
    estados = {e.servicio_id: e for e in EstadoSitio.objects.filter(servicio__in=sitios)}
    cortes: dict[int, list[Corte]] = {}
    for corte in Corte.objects.filter(servicio__in=sitios).filter(Q(fin__isnull=True) | Q(fin__gte=desde)):
        cortes.setdefault(corte.servicio_id, []).append(corte)

    filas = []
    for sitio in sitios:
        ip = (sitio.ip_publica or "").strip()
        estado = estados.get(sitio.id)
        # Sin IP no se monitorea; con IP pero sin chequeos todavía (o IP recién cambiada): pendiente.
        if not ip:
            valor = EstadoConexion.SIN_IP
        elif estado is None or estado.ip != ip:
            valor = EstadoConexion.PENDIENTE
        else:
            valor = estado.estado
        coordenadas = parsear_coordenadas(sitio.coordenadas)
        disponibilidad = None
        if ip and estado and estado.ultimo_chequeo and estado.monitoreado_desde:
            # Desde que empezó a monitorearse esta IP o en los últimos días, lo que sea más corto.
            inicio = max(desde, estado.monitoreado_desde)
            segundos = (ahora - inicio).total_seconds()
            if segundos > 0:
                sin_conexion = _segundos_sin_conexion(cortes.get(sitio.id, []), inicio, ahora)
                disponibilidad = round(100 * (1 - sin_conexion / segundos), 2)
        filas.append(
            {
                "id": sitio.id,
                "sitio": sitio.sitio,
                "direccion": sitio.direccion,
                "proveedor": sitio.proveedor.nombre,
                "estado_servicio": sitio.estado.nombre if sitio.estado_id else "",
                "ip": ip,
                "latitud": coordenadas[0] if coordenadas else None,
                "longitud": coordenadas[1] if coordenadas else None,
                "estado": valor,
                "estado_display": EstadoConexion(valor).label,
                "desde": estado.desde if estado and valor != EstadoConexion.SIN_IP else None,
                "latencia_ms": estado.latencia_ms if estado and valor == EstadoConexion.CON_CONEXION else None,
                "perdida": estado.perdida if estado and valor != EstadoConexion.SIN_IP else None,
                "ultimo_chequeo": estado.ultimo_chequeo if estado and ip else None,
                "disponibilidad": disponibilidad,
                "cortes_recientes": len(cortes.get(sitio.id, [])),
            }
        )

    resumen = {e.value: 0 for e in EstadoConexion}
    for fila in filas:
        resumen[fila["estado"]] += 1
    ultimo = max((f["ultimo_chequeo"] for f in filas if f["ultimo_chequeo"]), default=None)
    intervalo = configuracion()["INTERVALO"]
    return {
        "sitios": sorted(filas, key=lambda f: f["sitio"]),
        "resumen": resumen,
        "ultimo_chequeo": ultimo,
        "intervalo": intervalo,
        # El monitor no chequea hace más de 3 intervalos (o nunca chequeó habiendo IP cargadas).
        "monitor_detenido": bool(
            any(f["ip"] for f in filas)
            and (ultimo is None or (ahora - ultimo).total_seconds() > 3 * intervalo + 30)
        ),
        "dias_disponibilidad": DIAS_DISPONIBILIDAD,
    }


def cortes(params) -> list[dict]:
    """Historial de cortes (más recientes primero), por sitio y período."""
    ahora = timezone.now()
    try:
        dias = min(max(int(params.get("dias") or 30), 1), 366)
    except ValueError:
        dias = 30
    qs = Corte.objects.select_related("servicio").filter(Q(fin__isnull=True) | Q(fin__gte=ahora - timedelta(days=dias)))
    if (servicio := params.get("servicio")) and str(servicio).isdigit():
        qs = qs.filter(servicio_id=servicio)
    return [
        {
            "id": c.id,
            "servicio": c.servicio_id,
            "sitio": c.servicio.sitio,
            "ip": c.ip,
            "inicio": c.inicio,
            "fin": c.fin,
            "en_curso": c.fin is None,
            "duracion_segundos": int(((c.fin or ahora) - c.inicio).total_seconds()),
        }
        for c in qs[:500]
    ]
