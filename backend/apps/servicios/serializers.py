from rest_framework import serializers

from apps.core.archivos import tamanio_adjunto, validar_adjunto
from apps.core.serializers import CatalogoSerializer

from .models import (
    DocumentoTercerizado,
    EstadoLinea,
    LineaMovil,
    Proveedor,
    ServicioInternet,
    Tercerizado,
    TipoSim,
    parsear_coordenadas,
)


class ProveedorSerializer(CatalogoSerializer):
    class Meta(CatalogoSerializer.Meta):
        model = Proveedor


class TipoSimSerializer(CatalogoSerializer):
    class Meta(CatalogoSerializer.Meta):
        model = TipoSim


class EstadoLineaSerializer(CatalogoSerializer):
    class Meta(CatalogoSerializer.Meta):
        model = EstadoLinea
        fields = CatalogoSerializer.Meta.fields + ["oculta"]


class LineaMovilSerializer(serializers.ModelSerializer):
    proveedor_nombre = serializers.CharField(source="proveedor.nombre", read_only=True)
    estado_nombre = serializers.CharField(source="estado.nombre", read_only=True)
    tipo_sim_nombre = serializers.CharField(source="tipo_sim.nombre", read_only=True, default=None)

    class Meta:
        model = LineaMovil
        fields = [
            "id",
            "numero",
            "numero_sim",
            "tipo_sim",
            "tipo_sim_nombre",
            "proveedor",
            "proveedor_nombre",
            "estado",
            "estado_nombre",
            "plan",
            "responsable",
            "area",
            "secretaria",
            "descripcion",
        ]
        extra_kwargs = {"numero": {"error_messages": {"unique": "Ya existe una línea con ese número."}}}

    def validate_numero(self, valor):
        return valor.strip()

    def validate_plan(self, valor):
        return (valor or "").strip()


class ServicioInternetSerializer(serializers.ModelSerializer):
    proveedor_nombre = serializers.CharField(source="proveedor.nombre", read_only=True)
    estado_nombre = serializers.CharField(source="estado.nombre", read_only=True, default=None)

    class Meta:
        model = ServicioInternet
        fields = [
            "id",
            "sitio",
            "direccion",
            "proveedor",
            "proveedor_nombre",
            "numero_cliente",
            "numero_fsan",
            "velocidad",
            "ip_publica",
            "convenio",
            "estado",
            "estado_nombre",
            "coordenadas",
            "descripcion",
        ]
        extra_kwargs = {"estado": {"required": True, "allow_null": False}}

    def validate_coordenadas(self, valor):
        valor = (valor or "").strip()
        if valor and parsear_coordenadas(valor) is None:
            raise serializers.ValidationError("Use el formato latitud, longitud (p. ej. -54.8019, -68.3030).")
        return valor

    def validate_ip_publica(self, valor):
        import ipaddress

        valor = (valor or "").strip()
        if valor:
            try:
                ipaddress.ip_address(valor)
            except ValueError:
                raise serializers.ValidationError("No es una dirección IP válida (p. ej. 179.62.169.169).")
        return valor


class TercerizadoSerializer(serializers.ModelSerializer):
    estado_nombre = serializers.CharField(source="estado.nombre", read_only=True, default=None)
    documentos_count = serializers.SerializerMethodField()

    class Meta:
        model = Tercerizado
        fields = [
            "id",
            "nombre",
            "detalle",
            "expediente",
            "orden_compra",
            "fecha_inicio",
            "fecha_finalizacion",
            "estado",
            "estado_nombre",
            "documentos_count",
        ]
        extra_kwargs = {"estado": {"required": True, "allow_null": False}}

    def get_documentos_count(self, obj):
        return obj.documentos.count()

    def validate(self, attrs):
        inicio = attrs.get("fecha_inicio", getattr(self.instance, "fecha_inicio", None))
        fin = attrs.get("fecha_finalizacion", getattr(self.instance, "fecha_finalizacion", None))
        if inicio and fin and fin < inicio:
            raise serializers.ValidationError({"fecha_finalizacion": "No puede ser anterior a la fecha de inicio."})
        return attrs


class DocumentoTercerizadoSerializer(serializers.ModelSerializer):
    subido_por_nombre = serializers.CharField(source="subido_por.__str__", read_only=True, default=None)
    tamanio = serializers.SerializerMethodField()

    class Meta:
        model = DocumentoTercerizado
        fields = ["id", "tercerizado", "archivo", "nombre_original", "descripcion", "subido", "subido_por_nombre", "tamanio"]
        read_only_fields = ["nombre_original", "subido"]
        extra_kwargs = {"archivo": {"write_only": True}}

    def get_tamanio(self, obj):
        return tamanio_adjunto(obj.archivo)

    def validate_archivo(self, archivo):
        return validar_adjunto(archivo)

    def create(self, validated_data):
        validated_data["nombre_original"] = validated_data["archivo"].name[:255]
        return super().create(validated_data)
