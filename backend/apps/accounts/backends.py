from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend

from .modulos import APPS_POR_MODULO, permisos_de_nivel


class BackendConAccesos(ModelBackend):
    """
    ModelBackend que aplica los ajustes de acceso por módulo de cada usuario y que
    valida contra el LDAP la contraseña de los usuarios con "Ingreso por LDAP".
    """

    def authenticate(self, request, username=None, password=None, **kwargs):
        if username is None:
            username = kwargs.get(get_user_model().USERNAME_FIELD)
        if username is None or password is None:
            return None
        # Primero el usuario tiene que existir en SHUGOGEO; si no, ni se consulta el LDAP.
        usuario = get_user_model()._default_manager.filter(username=username).first()
        if usuario is None or not usuario.ingreso_ldap:
            return super().authenticate(request, username=username, password=password, **kwargs)
        from .ldap import ErrorLdap, validar_credenciales

        try:
            valida = validar_credenciales(usuario.username, password)
        except ErrorLdap:
            if request is not None:
                request.error_ldap = True
            return None
        return usuario if valida and self.user_can_authenticate(usuario) else None

    def get_all_permissions(self, user_obj, obj=None):
        permisos = super().get_all_permissions(user_obj, obj)
        if not user_obj.is_active or user_obj.is_anonymous or obj is not None or user_obj.is_superuser:
            return permisos
        if not hasattr(user_obj, "_permisos_con_accesos"):
            resultado = set(permisos)
            for acceso in user_obj.accesos_modulo.all():
                if acceso.modulo not in APPS_POR_MODULO:
                    continue
                apps = APPS_POR_MODULO[acceso.modulo]
                resultado = {p for p in resultado if p.split(".", 1)[0] not in apps}
                resultado |= permisos_de_nivel(acceso.modulo, acceso.nivel)
            user_obj._permisos_con_accesos = resultado
        return user_obj._permisos_con_accesos
