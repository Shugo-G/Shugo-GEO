"""
Solicitudes de licencia.

Un usuario con permiso para crear solicitudes (p. ej. un jefe) pide una licencia
para un agente; quienes registran licencias la registran (se crea la licencia) o
la rechazan. Por ahora es el único tipo de solicitud.
"""
from django.conf import settings
from django.db import models
from simple_history.models import HistoricalRecords

from apps.core.models import TimeStampedModel


class EstadoSolicitud(models.TextChoices):
    PENDIENTE = "PENDIENTE", "Pendiente"
    REGISTRADA = "REGISTRADA", "Registrada"
    RECHAZADA = "RECHAZADA", "Rechazada"
    CANCELADA = "CANCELADA", "Cancelada"


class SolicitudLicencia(TimeStampedModel):
    """`creado_por` es quien la solicitó."""

    empleado = models.ForeignKey(
        "personal.Empleado", verbose_name="agente", on_delete=models.PROTECT, related_name="solicitudes_licencia"
    )
    tipo = models.ForeignKey(
        "novedades.TipoNovedad", verbose_name="artículo", on_delete=models.PROTECT, related_name="solicitudes"
    )
    anio_saldo = models.PositiveSmallIntegerField("año del saldo", null=True, blank=True)
    fecha_desde = models.DateField("desde")
    fecha_hasta = models.DateField("hasta")
    dias = models.PositiveIntegerField("días")
    descripcion = models.TextField("descripción", blank=True)
    estado = models.CharField("estado", max_length=12, choices=EstadoSolicitud.choices, default=EstadoSolicitud.PENDIENTE)
    resuelta_por = models.ForeignKey(
        settings.AUTH_USER_MODEL, verbose_name="resuelta por", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    fecha_resolucion = models.DateTimeField("fecha de resolución", null=True, blank=True)
    comentario = models.TextField("comentario de la resolución", blank=True)
    novedad = models.ForeignKey(
        "novedades.Novedad",
        verbose_name="licencia registrada",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="solicitudes",
    )
    # False cuando cambió el estado y quien la pidió todavía no lo vio (aviso en el ícono).
    vista_por_solicitante = models.BooleanField("vista por el solicitante", default=True)

    history = HistoricalRecords()

    class Meta:
        verbose_name = "solicitud de licencia"
        verbose_name_plural = "solicitudes de licencia"
        ordering = ["-creado"]

    def __str__(self):
        return f"{self.empleado} - {self.tipo} ({self.fecha_desde:%d/%m/%Y})"
