"""
Monitoreo de conectividad de los sitios con servicio de internet.

Un proceso aparte (`manage.py monitorear_conectividad`, contenedor `monitor`)
hace ping a la IP pública de cada sitio y guarda acá el estado actual y los
cortes (desde cuándo hasta cuándo un sitio estuvo sin conexión).
"""
from django.db import models

from apps.servicios.models import ServicioInternet


class EstadoConexion(models.TextChoices):
    CON_CONEXION = "CON_CONEXION", "Con conexión"
    SIN_CONEXION = "SIN_CONEXION", "Sin conexión"
    SIN_IP = "SIN_IP", "Sin IP pública"
    PENDIENTE = "PENDIENTE", "Sin datos aún"


class EstadoSitio(models.Model):
    """Último estado conocido de un sitio (uno por servicio de internet)."""

    servicio = models.OneToOneField(
        ServicioInternet, verbose_name="servicio", on_delete=models.CASCADE, related_name="conectividad"
    )
    ip = models.CharField("IP chequeada", max_length=100, blank=True)
    estado = models.CharField("estado", max_length=20, choices=EstadoConexion.choices, default=EstadoConexion.PENDIENTE)
    desde = models.DateTimeField("en este estado desde", null=True, blank=True)
    latencia_ms = models.FloatField("latencia (ms)", null=True, blank=True)
    perdida = models.PositiveSmallIntegerField("pérdida de paquetes (%)", null=True, blank=True)
    fallos_consecutivos = models.PositiveSmallIntegerField("chequeos fallidos seguidos", default=0)
    primer_fallo = models.DateTimeField("primer chequeo fallido de la racha", null=True, blank=True)
    ultimo_chequeo = models.DateTimeField("último chequeo", null=True, blank=True)
    monitoreado_desde = models.DateTimeField("se monitorea esta IP desde", null=True, blank=True)

    class Meta:
        verbose_name = "estado de conectividad"
        verbose_name_plural = "estados de conectividad"

    def __str__(self):
        return f"{self.servicio} · {self.get_estado_display()}"


class Corte(models.Model):
    """Período sin conexión de un sitio. `fin` vacío = el corte sigue en curso."""

    servicio = models.ForeignKey(ServicioInternet, verbose_name="servicio", on_delete=models.CASCADE, related_name="cortes")
    ip = models.CharField("IP", max_length=100, blank=True)
    inicio = models.DateTimeField("sin conexión desde")
    fin = models.DateTimeField("con conexión otra vez", null=True, blank=True)

    class Meta:
        verbose_name = "corte de conexión"
        verbose_name_plural = "cortes de conexión"
        ordering = ["-inicio"]
        indexes = [models.Index(fields=["inicio", "fin"])]

    def __str__(self):
        return f"{self.servicio} · {self.inicio:%d/%m/%Y %H:%M}"
