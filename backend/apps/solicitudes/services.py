"""Reglas de las solicitudes de licencia."""
from datetime import date

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.novedades.models import Novedad, TipoNovedad
from apps.novedades.services import calcular_dias, validar_novedad

from .models import EstadoSolicitud, SolicitudLicencia


def puede_resolver(usuario) -> bool:
    """Registran o rechazan las solicitudes quienes pueden registrar licencias."""
    return usuario.has_perm("novedades.add_novedad")


def puede_solicitar(usuario) -> bool:
    return usuario.has_perm("solicitudes.add_solicitudlicencia")


def validar_periodo(*, empleado, tipo: TipoNovedad, anio_saldo: int | None, desde: date, hasta: date, excluir=None) -> tuple[int, int | None]:
    """
    Valida la licencia pedida como si se registrara: artículo con saldo, fechas,
    días disponibles del año elegido y cantidad de fracciones.
    Devuelve (días, año del saldo). Lanza ValidationError con los errores por campo.
    """
    errores = {}
    if not (tipo.descuenta_saldo or tipo.saldo_de_id):
        errores["tipo"] = "Sólo pueden solicitarse artículos con saldo de días."
    if hasta < desde:
        errores["fecha_hasta"] = "No puede ser anterior a la fecha de inicio."
    if errores:
        raise ValidationError(errores)
    anio_saldo = anio_saldo if tipo.saldo_anual else None
    dias = calcular_dias(tipo, desde, hasta)
    if not dias:
        raise ValidationError({"fecha_hasta": "El período elegido no tiene días que se computen para este artículo."})
    errores = validar_novedad(
        empleado=empleado, tipo=tipo, desde=desde, hasta=hasta, dias=dias, anio_saldo=anio_saldo, instancia=excluir
    )
    if errores:
        raise ValidationError(errores)
    return dias, anio_saldo


def _exigir_pendiente(solicitud: SolicitudLicencia):
    if solicitud.estado != EstadoSolicitud.PENDIENTE:
        raise ValidationError({"detail": f"La solicitud ya está {solicitud.get_estado_display().lower()}."})


@transaction.atomic
def registrar_solicitud(solicitud: SolicitudLicencia, usuario, cambios: dict, comentario: str = "") -> SolicitudLicencia:
    """
    Registra la licencia pedida (con los ajustes que haga quien la registra: artículo,
    año o fechas) y marca la solicitud como registrada.
    """
    _exigir_pendiente(solicitud)
    for campo in ("tipo", "anio_saldo", "fecha_desde", "fecha_hasta"):
        if campo in cambios:
            setattr(solicitud, campo, cambios[campo])
    solicitud.dias, solicitud.anio_saldo = validar_periodo(
        empleado=solicitud.empleado,
        tipo=solicitud.tipo,
        anio_saldo=solicitud.anio_saldo,
        desde=solicitud.fecha_desde,
        hasta=solicitud.fecha_hasta,
    )
    solicitante = solicitud.creado_por
    solicitud.novedad = Novedad.objects.create(
        empleado=solicitud.empleado,
        tipo=solicitud.tipo,
        fecha_desde=solicitud.fecha_desde,
        fecha_hasta=solicitud.fecha_hasta,
        dias=solicitud.dias,
        anio_saldo=solicitud.anio_saldo,
        motivo=f"Solicitud de {solicitante}" if solicitante else "Solicitud de licencia",
        observaciones=solicitud.descripcion,
        creado_por=usuario,
    )
    return _resolver(solicitud, EstadoSolicitud.REGISTRADA, usuario, comentario)


def rechazar_solicitud(solicitud: SolicitudLicencia, usuario, comentario: str = "") -> SolicitudLicencia:
    _exigir_pendiente(solicitud)
    return _resolver(solicitud, EstadoSolicitud.RECHAZADA, usuario, comentario)


def cancelar_solicitud(solicitud: SolicitudLicencia, usuario) -> SolicitudLicencia:
    """Quien la pidió puede cancelarla mientras siga pendiente."""
    _exigir_pendiente(solicitud)
    if solicitud.creado_por_id != usuario.id:
        raise ValidationError({"detail": "Sólo quien hizo la solicitud puede cancelarla."})
    solicitud.estado = EstadoSolicitud.CANCELADA
    solicitud.fecha_resolucion = timezone.now()
    solicitud.save()
    return solicitud


def _resolver(solicitud: SolicitudLicencia, estado: str, usuario, comentario: str) -> SolicitudLicencia:
    solicitud.estado = estado
    solicitud.resuelta_por = usuario
    solicitud.fecha_resolucion = timezone.now()
    solicitud.comentario = (comentario or "").strip()
    # Quien la pidió ve el aviso del cambio (salvo que la haya resuelto él mismo).
    solicitud.vista_por_solicitante = solicitud.creado_por_id == usuario.id
    solicitud.save()
    return solicitud


def marcar_vistas(usuario) -> int:
    return SolicitudLicencia.objects.filter(creado_por=usuario, vista_por_solicitante=False).update(vista_por_solicitante=True)
