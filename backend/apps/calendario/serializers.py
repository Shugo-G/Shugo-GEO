from rest_framework import serializers

from .models import DiaNoLaborable, Evento


class DiaNoLaborableSerializer(serializers.ModelSerializer):
    tipo_display = serializers.CharField(source="get_tipo_display", read_only=True)

    class Meta:
        model = DiaNoLaborable
        fields = ["id", "fecha", "tipo", "tipo_display", "motivo", "norma", "observaciones"]


class EventoSerializer(serializers.ModelSerializer):
    repetir_display = serializers.CharField(source="get_repetir_display", read_only=True)

    class Meta:
        model = Evento
        fields = ["id", "fecha_desde", "fecha_hasta", "motivo", "repetir", "repetir_display", "repetir_hasta"]

    def validate(self, attrs):
        def valor(campo):
            return attrs[campo] if campo in attrs else getattr(self.instance, campo, None)

        desde, hasta = valor("fecha_desde"), valor("fecha_hasta")
        if desde and hasta and hasta < desde:
            raise serializers.ValidationError({"fecha_hasta": "No puede ser anterior a la fecha de inicio."})
        if not valor("repetir"):
            attrs["repetir_hasta"] = None
        elif (repetir_hasta := valor("repetir_hasta")) and desde and repetir_hasta < desde:
            raise serializers.ValidationError({"repetir_hasta": "No puede ser anterior a la fecha de inicio."})
        return attrs
