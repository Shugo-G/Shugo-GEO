from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import AccesoModulo
from .modulos import APPS_POR_MODULO, NivelAcceso

User = get_user_model()


class GroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = Group
        fields = ["id", "name"]


class UserSerializer(serializers.ModelSerializer):
    roles = serializers.PrimaryKeyRelatedField(
        source="groups", many=True, queryset=Group.objects.all(), required=False
    )
    roles_nombres = serializers.SerializerMethodField()
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)
    # {módulo: nivel}. Los módulos que no figuran usan lo que da el rol.
    accesos = serializers.DictField(child=serializers.ChoiceField(choices=NivelAcceso.CHOICES), required=False)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "first_name",
            "last_name",
            "email",
            "is_active",
            "roles",
            "roles_nombres",
            "password",
            "accesos",
            "last_login",
        ]
        read_only_fields = ["last_login"]

    def get_roles_nombres(self, obj):
        return [g.name for g in obj.groups.all()]

    def to_representation(self, instance):
        datos = super().to_representation(instance)
        datos["accesos"] = {a.modulo: a.nivel for a in instance.accesos_modulo.all()}
        return datos

    def validate_accesos(self, valor):
        invalidos = [m for m in valor if m not in APPS_POR_MODULO]
        if invalidos:
            raise serializers.ValidationError(f"Módulos desconocidos: {', '.join(invalidos)}.")
        return valor

    def _guardar_accesos(self, user, accesos):
        if accesos is None:
            return
        user.accesos_modulo.exclude(modulo__in=accesos.keys()).delete()
        for modulo, nivel in accesos.items():
            AccesoModulo.objects.update_or_create(usuario=user, modulo=modulo, defaults={"nivel": nivel})

    def validate_password(self, value):
        if value:
            validate_password(value)
        return value

    def validate(self, attrs):
        if self.instance is None and not attrs.get("password"):
            raise serializers.ValidationError({"password": "La contraseña es obligatoria."})
        return attrs

    def create(self, validated_data):
        groups = validated_data.pop("groups", [])
        accesos = validated_data.pop("accesos", None)
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        user.groups.set(groups)
        self._guardar_accesos(user, accesos)
        return user

    def update(self, instance, validated_data):
        groups = validated_data.pop("groups", None)
        accesos = validated_data.pop("accesos", None)
        password = validated_data.pop("password", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()
        if groups is not None:
            instance.groups.set(groups)
        self._guardar_accesos(instance, accesos)
        return instance


class MeSerializer(serializers.ModelSerializer):
    """Usuario logueado, con roles y permisos para que el front arme menús y acciones."""

    roles = serializers.SerializerMethodField()
    permisos = serializers.SerializerMethodField()
    nombre_completo = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name", "nombre_completo", "email", "roles", "permisos", "is_superuser"]

    def get_roles(self, obj):
        return [g.name for g in obj.groups.all()]

    def get_permisos(self, obj):
        return sorted(obj.get_all_permissions())

    def get_nombre_completo(self, obj):
        return obj.get_full_name() or obj.username


class CambiarPasswordSerializer(serializers.Serializer):
    password_actual = serializers.CharField()
    password_nuevo = serializers.CharField()

    def validate_password_actual(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("La contraseña actual es incorrecta.")
        return value

    def validate_password_nuevo(self, value):
        validate_password(value, self.context["request"].user)
        return value
