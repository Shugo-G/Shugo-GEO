import django_filters
from django.db.models import Q
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.fechas import parse_periodo
from apps.core.permissions import requiere_permisos
from apps.core.viewsets import AuditedModelViewSet
from apps.novedades.selectors import novedades_en_periodo
from apps.organizacion.selectors import Arbol
from apps.personal.selectors import cumpleanios_en_periodo, filtrar_empleados

from .models import DiaNoLaborable, Evento, RepeticionEvento, TipoDiaNoLaborable
from .serializers import DiaNoLaborableSerializer, EventoSerializer
from .services import cargar_feriados_nacionales, ocurrencias_eventos


class DiaNoLaborableFilter(django_filters.FilterSet):
    desde = django_filters.DateFilter(field_name="fecha", lookup_expr="gte")
    hasta = django_filters.DateFilter(field_name="fecha", lookup_expr="lte")
    anio = django_filters.NumberFilter(field_name="fecha", lookup_expr="year")

    class Meta:
        model = DiaNoLaborable
        fields = ["tipo", "desde", "hasta", "anio"]


class DiaNoLaborableViewSet(AuditedModelViewSet):
    queryset = DiaNoLaborable.objects.all()
    serializer_class = DiaNoLaborableSerializer
    filterset_class = DiaNoLaborableFilter
    search_fields = ["motivo", "norma"]
    ordering_fields = None  # cualquier campo del listado

    @action(detail=False, methods=["get"])
    def tipos(self, request):
        return Response([{"value": v, "label": l} for v, l in TipoDiaNoLaborable.choices])

    @action(detail=False, methods=["post"], url_path="cargar-nacionales")
    def cargar_nacionales(self, request):
        if not request.user.has_perm("calendario.add_dianolaborable"):
            self.permission_denied(request)
        try:
            anio = int(request.data.get("anio"))
        except (TypeError, ValueError):
            raise ValidationError({"anio": "Indique un año válido."})
        creados, existentes = cargar_feriados_nacionales(anio)
        return Response({"creados": creados, "existentes": existentes})


class EventosCalendarioView(APIView):
    """
    Eventos para el calendario general: novedades del personal y días no
    laborables dentro del período, con los mismos filtros del Inicio (`tipo` = artículos).
    """

    permission_classes = [requiere_permisos("novedades.view_novedad", "calendario.view_dianolaborable")]

    def get(self, request):
        desde, hasta = parse_periodo(request.query_params, max_dias=370)  # hasta un año (calendario anual)
        empleados = filtrar_empleados(request.query_params)
        novedades = novedades_en_periodo(desde, hasta).filter(empleado__in=empleados)
        if tipos := request.query_params.get("tipo"):
            novedades = novedades.filter(tipo_id__in=tipos.split(","))

        arbol = Arbol()
        eventos = [
            {
                "id": n.id,
                "empleado_id": n.empleado_id,
                "empleado": n.empleado.nombre_completo,
                "unidad": arbol.ruta(n.empleado.unidad_id),
                "tipo_id": n.tipo_id,
                "tipo": n.tipo.nombre,
                "color": n.tipo.color,
                "desde": n.fecha_desde,
                "hasta": n.fecha_hasta,
                "abierta": n.fecha_hasta is None,
                "motivo": n.motivo,
            }
            for n in novedades
        ]
        no_laborables = DiaNoLaborableSerializer(
            DiaNoLaborable.objects.filter(fecha__range=(desde, hasta)), many=True
        ).data
        eventos_agenda = ocurrencias_eventos(desde, hasta)
        return Response(
            {
                "desde": desde,
                "hasta": hasta,
                # Eventos agendados (Configuración › Eventos): sólo informativos; los que se
                # repiten vienen una vez por cada ocurrencia del período.
                "eventos": eventos_agenda,
                # Agentes vigentes con los filtros aplicados: base para "trabajando X de Y".
                "total_empleados": empleados.count(),
                "novedades": eventos,
                "no_laborables": no_laborables,
                # Cumpleaños de los agentes filtrados ("Mostrar cumpleaños").
                "cumpleanios": cumpleanios_en_periodo(empleados, desde, hasta),
            }
        )


class EventoFilter(django_filters.FilterSet):
    # Los que se repiten siguen vigentes después de su primera fecha (hasta `repetir_hasta`).
    desde = django_filters.DateFilter(method="filtrar_desde")
    hasta = django_filters.DateFilter(field_name="fecha_desde", lookup_expr="lte")

    class Meta:
        model = Evento
        fields = ["desde", "hasta"]

    def filtrar_desde(self, queryset, name, value):
        repetido = ~Q(repetir=RepeticionEvento.NO) & (Q(repetir_hasta__isnull=True) | Q(repetir_hasta__gte=value))
        return queryset.filter(Q(fecha_hasta__gte=value) | repetido)


class EventoViewSet(AuditedModelViewSet):
    queryset = Evento.objects.all()
    serializer_class = EventoSerializer
    filterset_class = EventoFilter
    search_fields = ["motivo"]
    ordering_fields = None  # cualquier campo del listado
