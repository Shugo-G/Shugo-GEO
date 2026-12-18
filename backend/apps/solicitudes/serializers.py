from rest_framework import serializers

from apps.novedades.models import TipoNovedad
from apps.personal.models import Empleado

from .models import SolicitudLicencia
from .services import validar_periodo


class SolicitudLicenciaSerializer(serializers.ModelSerializer):
    empleado = serializers.PrimaryKeyRelatedField(queryset=Empleado.objects.vigentes())
    tipo = serializers.PrimaryKeyRelatedField(queryset=TipoNovedad.objects.filter(activo=True))
    empleado_nombre = serializers.CharField(source="empleado.nombre_completo", read_only=True)
    tipo_nombre = serializers.CharField(source="tipo.nombre", read_only=True)
    color = serializers.CharField(source="tipo.color", read_only=True)
    estado_display = serializers.CharField(source="get_estado_display", read_only=True)
    solicitante = serializers.IntegerField(source="creado_por_id", read_only=True)
    solicitante_nombre = serializers.CharField(source="creado_por.__str__", read_only=True, default=None)
    resuelta_por_nombre = serializers.CharField(source="resuelta_por.__str__", read_only=True, default=None)

    class Meta:
        model = SolicitudLicencia
        fields = [
            "id",
            "empleado",
            "empleado_nombre",
            "tipo",
            "tipo_nombre",
            "color",
            "anio_saldo",
            "fecha_desde",
            "fecha_hasta",
            "dias",
            "descripcion",
            "estado",
            "estado_display",
            "solicitante",
            "solicitante_nombre",
            "creado",
            "resuelta_por_nombre",
            "fecha_resolucion",
            "comentario",
            "novedad",
            "vista_por_solicitante",
        ]
        read_only_fields = [
            "dias",
            "estado",
            "creado",
            "fecha_resolucion",
            "comentario",
            "novedad",
            "vista_por_solicitante",
        ]

    def validate(self, attrs):
        attrs["dias"], attrs["anio_saldo"] = validar_periodo(
            empleado=attrs["empleado"],
            tipo=attrs["tipo"],
            anio_saldo=attrs.get("anio_saldo"),
            desde=attrs["fecha_desde"],
            hasta=attrs["fecha_hasta"],
        )
        return attrs


class ResolucionSerializer(serializers.Serializer):
    """Datos para registrar (con ajustes opcionales) o rechazar una solicitud."""

    tipo = serializers.PrimaryKeyRelatedField(queryset=TipoNovedad.objects.filter(activo=True), required=False)
    anio_saldo = serializers.IntegerField(required=False, allow_null=True)
    fecha_desde = serializers.DateField(required=False)
    fecha_hasta = serializers.DateField(required=False)
    comentario = serializers.CharField(required=False, allow_blank=True, default="")
