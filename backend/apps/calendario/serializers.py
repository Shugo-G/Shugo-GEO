from rest_framework import serializers

from .models import DiaNoLaborable, Evento


class DiaNoLaborableSerializer(serializers.ModelSerializer):
    tipo_display = serializers.CharField(source="get_tipo_display", read_only=True)

    class Meta:
        model = DiaNoLaborable
        fields = ["id", "fecha", "tipo", "tipo_display", "motivo", "norma", "observaciones"]


class EventoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Evento
        fields = ["id", "fecha_desde", "fecha_hasta", "motivo"]

    def validate(self, attrs):
        desde = attrs.get("fecha_desde", getattr(self.instance, "fecha_desde", None))
        hasta = attrs.get("fecha_hasta", getattr(self.instance, "fecha_hasta", None))
        if desde and hasta and hasta < desde:
            raise serializers.ValidationError({"fecha_hasta": "No puede ser anterior a la fecha de inicio."})
        return attrs
