"""
Chequeo de conectividad: ping a las IP públicas y actualización de estados y cortes.

Un sitio pasa a "Sin conexión" recién después de `FALLOS_PARA_CORTE` chequeos
fallidos seguidos (evita falsas alarmas por un paquete perdido); el corte se
registra desde el primer chequeo fallido de la racha.
"""
import logging
from dataclasses import dataclass
from datetime import datetime

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.servicios.models import ServicioInternet

from .models import Corte, EstadoConexion, EstadoSitio

log = logging.getLogger("conectividad")


@dataclass
class ResultadoPing:
    responde: bool
    latencia_ms: float | None = None
    perdida: int | None = None


def configuracion() -> dict:
    return settings.SHUGO["CONECTIVIDAD"]


def sitios_monitoreados():
    """Sitios de internet que no están ocultos (p. ej. Dada de baja)."""
    return ServicioInternet.objects.exclude(estado__oculta=True).select_related("proveedor", "estado")


_MODO_PING: str | None = None  # "icmp" (sin privilegios), "raw" (root/NET_RAW) o "sistema" (comando ping)


def _modo_ping() -> str:
    """Elige una vez cómo hacer ping según lo que permita el sistema."""
    global _MODO_PING
    if _MODO_PING is None:
        from icmplib import ping
        from icmplib.exceptions import SocketPermissionError

        _MODO_PING = "sistema"
        for modo, privilegiado in (("icmp", False), ("raw", True)):
            try:
                ping("127.0.0.1", count=1, timeout=1, privileged=privilegiado)
                _MODO_PING = modo
                break
            except SocketPermissionError:
                continue
        log.info("Ping con modo: %s", _MODO_PING)
    return _MODO_PING


def _ping_sistema(ip: str, paquetes: int, timeout: float) -> ResultadoPing:
    """Ping con el comando del sistema (tiene permisos propios); se usa si Python no puede abrir sockets ICMP."""
    import re
    import subprocess

    try:
        salida = subprocess.run(
            ["ping", "-n", "-q", "-c", str(paquetes), "-i", "0.3", "-W", str(max(1, round(timeout))), ip],
            capture_output=True, text=True, timeout=paquetes * (timeout + 1) + 5,
        ).stdout
    except (OSError, subprocess.TimeoutExpired):
        return ResultadoPing(responde=False, perdida=100)
    recibidos = re.search(r"(\d+) received", salida)
    rtt = re.search(r"= [\d.]+/([\d.]+)/", salida)
    ok = int(recibidos.group(1)) if recibidos else 0
    return ResultadoPing(
        responde=ok > 0,
        latencia_ms=round(float(rtt.group(1)), 1) if ok and rtt else None,
        perdida=round(100 * (paquetes - ok) / paquetes),
    )


def hacer_ping(ips: list[str]) -> dict[str, ResultadoPing]:
    """Ping en paralelo a todas las IP."""
    if not ips:
        return {}
    conf = configuracion()
    modo = _modo_ping()
    if modo == "sistema":
        from concurrent.futures import ThreadPoolExecutor

        with ThreadPoolExecutor(max_workers=32) as pool:
            resultados = pool.map(lambda ip: _ping_sistema(ip, conf["PAQUETES"], conf["TIMEOUT"]), ips)
        return dict(zip(ips, resultados))

    from icmplib import multiping

    hosts = multiping(
        ips, count=conf["PAQUETES"], interval=0.3, timeout=conf["TIMEOUT"], concurrent_tasks=50, privileged=modo == "raw"
    )
    return {
        h.address: ResultadoPing(
            responde=h.is_alive,
            latencia_ms=round(h.avg_rtt, 1) if h.is_alive else None,
            perdida=round(h.packet_loss * 100),
        )
        for h in hosts
    }


def _cerrar_corte(servicio_id: int, momento: datetime) -> None:
    Corte.objects.filter(servicio_id=servicio_id, fin__isnull=True).update(fin=momento)


def _cambiar(estado: EstadoSitio, nuevo: str, momento: datetime) -> None:
    if estado.estado != nuevo:
        log.info("%s (%s): %s → %s", estado.servicio.sitio, estado.ip, estado.estado, nuevo)
        estado.estado = nuevo
        estado.desde = momento


@transaction.atomic
def aplicar_resultado(servicio: ServicioInternet, resultado: ResultadoPing | None, ahora: datetime) -> EstadoSitio:
    """
    Actualiza el estado de un sitio con el resultado del chequeo (None = no respondió)
    y abre o cierra su corte según corresponda.
    """
    estado, _ = EstadoSitio.objects.get_or_create(servicio=servicio, defaults={"desde": ahora})
    ip = (servicio.ip_publica or "").strip()

    if ip != estado.ip:
        # IP nueva (o quitada): se empieza de cero; un corte abierto era de la IP anterior.
        _cerrar_corte(servicio.id, ahora)
        estado.ip = ip
        estado.monitoreado_desde = ahora if ip else None
        estado.fallos_consecutivos = 0
        estado.primer_fallo = None
        estado.latencia_ms = estado.perdida = None
        _cambiar(estado, EstadoConexion.PENDIENTE, ahora)

    if not ip:
        _cambiar(estado, EstadoConexion.SIN_IP, ahora)
        estado.ultimo_chequeo = None
        estado.save()
        return estado
    resultado = resultado or ResultadoPing(responde=False)

    estado.ultimo_chequeo = ahora
    estado.latencia_ms = resultado.latencia_ms
    estado.perdida = resultado.perdida
    if resultado.responde:
        estado.fallos_consecutivos = 0
        estado.primer_fallo = None
        if estado.estado == EstadoConexion.SIN_CONEXION:
            _cerrar_corte(servicio.id, ahora)
        _cambiar(estado, EstadoConexion.CON_CONEXION, ahora)
    else:
        estado.fallos_consecutivos += 1
        if estado.fallos_consecutivos == 1:
            estado.primer_fallo = ahora
        if estado.fallos_consecutivos >= configuracion()["FALLOS_PARA_CORTE"] and estado.estado != EstadoConexion.SIN_CONEXION:
            inicio = estado.primer_fallo or ahora
            Corte.objects.create(servicio=servicio, ip=ip, inicio=inicio)
            _cambiar(estado, EstadoConexion.SIN_CONEXION, inicio)
    estado.save()
    return estado


def chequear_todos(pinger=hacer_ping) -> dict[str, int]:
    """Un ciclo de monitoreo sobre todos los sitios. Devuelve la cantidad por estado."""
    sitios = list(sitios_monitoreados())
    ips = sorted({s.ip_publica.strip() for s in sitios if (s.ip_publica or "").strip()})
    resultados = pinger(ips)
    ahora = timezone.now()
    cantidades: dict[str, int] = {}
    for sitio in sitios:
        ip = (sitio.ip_publica or "").strip()
        estado = aplicar_resultado(sitio, resultados.get(ip) if ip else None, ahora)
        clave = str(estado.estado)
        cantidades[clave] = cantidades.get(clave, 0) + 1
    return cantidades
