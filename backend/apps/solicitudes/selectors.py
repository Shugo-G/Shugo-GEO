"""Lecturas de las solicitudes de licencia."""
from apps.novedades.models import TipoNovedad
from apps.vacaciones.services import saldos_por_empleado

from .models import EstadoSolicitud, SolicitudLicencia
from .services import puede_resolver


def solicitudes_visibles(usuario):
    """Quienes resuelven ven todas; el resto, sólo las que pidió."""
    qs = SolicitudLicencia.objects.select_related(
        "empleado", "tipo", "creado_por", "resuelta_por"
    )
    return qs if puede_resolver(usuario) else qs.filter(creado_por=usuario)


def resumen(usuario) -> dict:
    """Cantidades para el aviso del ícono de solicitudes."""
    resolver = puede_resolver(usuario)
    pendientes = SolicitudLicencia.objects.filter(estado=EstadoSolicitud.PENDIENTE).count() if resolver else 0
    actualizadas = SolicitudLicencia.objects.filter(creado_por=usuario, vista_por_solicitante=False).count()
    return {"pendientes": pendientes, "actualizadas": actualizadas, "total": pendientes + actualizadas}


def articulos_con_saldo(empleado) -> list[dict]:
    """
    Artículos que el agente puede pedir: los que tienen días disponibles (por año en
    los artículos con saldo por año). Incluye los que comparten la bolsa de otro.
    """
    activos = {t.id: t for t in TipoNovedad.objects.filter(activo=True).select_related("saldo_de")}
    opciones = []
    for saldo in saldos_por_empleado([empleado.id])[empleado.id].values():
        if saldo["disponible"] <= 0:
            continue
        for miembro in saldo["desglose"]:
            tipo = activos.get(miembro["tipo_id"])
            if tipo is None:
                continue
            opciones.append(
                {
                    "clave": f"{tipo.id}-{saldo['anio']}" if saldo["anio"] is not None else str(tipo.id),
                    "tipo_id": tipo.id,
                    "tipo": tipo.nombre,
                    "anio": saldo["anio"],
                    "disponible": saldo["disponible"],
                    "computo": tipo.get_computo_dias_display(),
                    "orden": (tipo.orden, tipo.nombre, saldo["anio"] or 0),
                }
            )
    opciones.sort(key=lambda o: o["orden"])
    for opcion in opciones:
        del opcion["orden"]
    return opciones
