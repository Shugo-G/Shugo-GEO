from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from rest_framework import exceptions, serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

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
            "ingreso_ldap",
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
        ldap = attrs.get("ingreso_ldap", getattr(self.instance, "ingreso_ldap", False))
        if ldap:
            # La contraseña la valida el LDAP: no se guarda una local.
            attrs.pop("password", None)
        elif not attrs.get("password") and (self.instance is None or self.instance.ingreso_ldap):
            raise serializers.ValidationError({"password": "La contraseña es obligatoria."})
        return attrs

    def create(self, validated_data):
        groups = validated_data.pop("groups", [])
        accesos = validated_data.pop("accesos", None)
        password = validated_data.pop("password", None)
        user = User(**validated_data)
        if user.ingreso_ldap:
            user.set_unusable_password()
        else:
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
        if instance.ingreso_ldap:
            instance.set_unusable_password()
        elif password:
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
        fields = [
            "id",
            "username",
            "first_name",
            "last_name",
            "nombre_completo",
            "email",
            "roles",
            "permisos",
            "is_superuser",
            "ingreso_ldap",
        ]

    def get_roles(self, obj):
        return [g.name for g in obj.groups.all()]

    def get_permisos(self, obj):
        return sorted(obj.get_all_permissions())

    def get_nombre_completo(self, obj):
        return obj.get_full_name() or obj.username


class CambiarPasswordSerializer(serializers.Serializer):
    password_actual = serializers.CharField()
    password_nuevo = serializers.CharField()

    def validate(self, attrs):
        if self.context["request"].user.ingreso_ldap:
            raise serializers.ValidationError(
                {"detail": "Su usuario ingresa por LDAP: la contraseña se cambia en el servidor LDAP, no en SHUGOGEO."}
            )
        return attrs

    def validate_password_actual(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("La contraseña actual es incorrecta.")
        return value

    def validate_password_nuevo(self, value):
        validate_password(value, self.context["request"].user)
        return value


class TokenSerializer(TokenObtainPairSerializer):
    """
    Login. Primero se verifica que el usuario exista en SHUGOGEO (si no, no está
    autorizado y no se consulta el LDAP); después se valida la contraseña, local o por LDAP.
    """

    default_error_messages = {"no_active_account": "Usuario o contraseña incorrectos."}

    def validate(self, attrs):
        username = attrs.get(self.username_field)
        if not User._default_manager.filter(**{self.username_field: username}).exists():
            raise exceptions.AuthenticationFailed("No autorizado: el usuario no está dado de alta en SHUGOGEO.")
        try:
            return super().validate(attrs)
        except exceptions.AuthenticationFailed:
            request = self.context.get("request")
            if getattr(request, "error_ldap", False):
                raise exceptions.AuthenticationFailed(
                    "No se pudo validar la contraseña: el servidor LDAP no responde o la cuenta de servicio no es válida."
                )
            raise
