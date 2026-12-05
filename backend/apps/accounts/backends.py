from django.contrib.auth.backends import ModelBackend

from .modulos import APPS_POR_MODULO, permisos_de_nivel


class BackendConAccesos(ModelBackend):
    """ModelBackend que aplica los ajustes de acceso por módulo de cada usuario."""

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
