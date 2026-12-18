"""
Servicios contratados: líneas móviles, internet y tercerizados.

Los proveedores, tipos de SIM y estados del servicio son catálogos configurables
(Configuración › Categoría de servicios). Un estado marcado "se oculta del listado"
(p. ej. Dada de baja) saca de los listados a las líneas y sitios que lo tienen.
"""
import re

from django.conf import settings
from django.db import models
from simple_history.models import HistoricalRecords

from apps.core.archivos import ruta_adjunto
from apps.core.models import CatalogoBase, TimeStampedModel


class Proveedor(CatalogoBase):
    """Empresa que presta el servicio (Claro, Ushuaia Visión, Supercanal...)."""

    history = HistoricalRecords()

    class Meta(CatalogoBase.Meta):
        verbose_name = "proveedor"
        verbose_name_plural = "proveedores"


class TipoSim(CatalogoBase):
    """SIM físico, SIM virtual (eSIM)..."""

    history = HistoricalRecords()

    class Meta(CatalogoBase.Meta):
        verbose_name = "tipo de SIM"
        verbose_name_plural = "tipos de SIM"


class EstadoLinea(CatalogoBase):
    """Estado del servicio (líneas móviles, internet y tercerizados): Activa, Inactiva, Suspendida, Dada de baja..."""

    oculta = models.BooleanField(
        "se oculta del listado",
        default=False,
        help_text="Las líneas, sitios y tercerizados con este estado no se muestran en los listados (p. ej. Dada de baja). "
        "Se pueden ver con el filtro de estado.",
    )

    history = HistoricalRecords()

    class Meta(CatalogoBase.Meta):
        verbose_name = "estado del servicio"
        verbose_name_plural = "estados del servicio"


class LineaMovil(TimeStampedModel):
    numero = models.CharField("número de línea", max_length=30, unique=True)
    numero_sim = models.CharField("número de SIM", max_length=40, blank=True)
    tipo_sim = models.ForeignKey(
        TipoSim, verbose_name="tipo de SIM", on_delete=models.PROTECT, null=True, blank=True, related_name="lineas"
    )
    proveedor = models.ForeignKey(Proveedor, verbose_name="proveedor", on_delete=models.PROTECT, related_name="lineas")
    estado = models.ForeignKey(EstadoLinea, verbose_name="estado de la línea", on_delete=models.PROTECT, related_name="lineas")
    plan = models.CharField("plan", max_length=120, blank=True, help_text="Tipo de plan de la línea (p. ej. Abono 10 GB).")
    # Texto libre: la línea puede estar a nombre de alguien ajeno a Informática.
    responsable = models.CharField("responsable", max_length=160, blank=True)
    area = models.CharField("área", max_length=160, blank=True)
    secretaria = models.CharField("secretaría", max_length=160, blank=True)
    descripcion = models.TextField("descripción", blank=True)

    history = HistoricalRecords()

    class Meta:
        verbose_name = "línea móvil"
        verbose_name_plural = "líneas móviles"
        ordering = ["numero"]

    def __str__(self):
        return self.numero


_COORDENADAS = re.compile(r"^\s*(-?\d{1,3}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$")


def parsear_coordenadas(texto: str) -> tuple[float, float] | None:
    """"-54.8140, -68.3366" → (latitud, longitud). None si está vacío o no es válido."""
    if not (coincide := _COORDENADAS.match(texto or "")):
        return None
    latitud, longitud = float(coincide.group(1)), float(coincide.group(2))
    if not (-90 <= latitud <= 90 and -180 <= longitud <= 180):
        return None
    return latitud, longitud


class ServicioInternet(TimeStampedModel):
    sitio = models.CharField("sitio", max_length=160)
    direccion = models.CharField("dirección", max_length=200, blank=True)
    proveedor = models.ForeignKey(Proveedor, verbose_name="proveedor", on_delete=models.PROTECT, related_name="servicios_internet")
    numero_cliente = models.CharField("número de cliente", max_length=60, blank=True)
    numero_fsan = models.CharField("número de FSAN", max_length=60, blank=True)
    velocidad = models.CharField("velocidad de internet", max_length=60, blank=True, help_text="Por ejemplo: 300 Mbps.")
    ip_publica = models.CharField("IP pública", max_length=100, blank=True)
    convenio = models.BooleanField("convenio", default=False, help_text="El servicio se brinda por convenio.")
    descripcion = models.TextField("descripción", blank=True)
    estado = models.ForeignKey(
        EstadoLinea, verbose_name="estado", on_delete=models.PROTECT, null=True, related_name="servicios_internet"
    )
    coordenadas = models.CharField(
        "coordenadas", max_length=80, blank=True, help_text="Latitud, longitud. Por ejemplo: -54.8019, -68.3030."
    )

    history = HistoricalRecords()

    class Meta:
        verbose_name = "servicio de internet"
        verbose_name_plural = "servicios de internet"
        ordering = ["sitio"]

    def __str__(self):
        return self.sitio


class Tercerizado(TimeStampedModel):
    """Servicio tercerizado (mantenimiento, soporte...) con su expediente y orden de compra."""

    nombre = models.CharField("nombre", max_length=160)
    detalle = models.TextField("detalle", blank=True)
    expediente = models.CharField("expediente", max_length=60, blank=True)
    orden_compra = models.CharField("orden de compra", max_length=60, blank=True)
    fecha_inicio = models.DateField("fecha de inicio", null=True, blank=True)
    fecha_finalizacion = models.DateField("fecha de finalización", null=True, blank=True)
    # Evento "FINALIZACIÓN <NOMBRE>" del calendario, sincronizado con la fecha de finalización.
    evento_finalizacion = models.OneToOneField(
        "calendario.Evento",
        verbose_name="evento de finalización",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        editable=False,
        related_name="tercerizado",
    )
    estado = models.ForeignKey(
        EstadoLinea, verbose_name="estado", on_delete=models.PROTECT, null=True, related_name="tercerizados"
    )

    history = HistoricalRecords()

    class Meta:
        verbose_name = "tercerizado"
        verbose_name_plural = "tercerizados"
        ordering = ["nombre"]

    def __str__(self):
        return self.nombre


def _ruta_documento_tercerizado(instance, filename):
    return ruta_adjunto("tercerizados", filename)


class DocumentoTercerizado(models.Model):
    """Adjuntos de un tercerizado (contrato, orden de compra, informes...)."""

    tercerizado = models.ForeignKey(Tercerizado, on_delete=models.CASCADE, related_name="documentos")
    archivo = models.FileField("archivo", upload_to=_ruta_documento_tercerizado)
    nombre_original = models.CharField("nombre", max_length=255)
    descripcion = models.CharField("descripción", max_length=255, blank=True)
    subido = models.DateTimeField("subido", auto_now_add=True)
    subido_por = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        verbose_name = "documento del tercerizado"
        verbose_name_plural = "documentos del tercerizado"
        ordering = ["-subido"]

    def __str__(self):
        return self.nombre_original
