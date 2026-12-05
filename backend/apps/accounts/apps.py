from django.apps import AppConfig
from django.db.models.signals import post_migrate


def _actualizar_roles(sender, **kwargs):
    """
    Después de migrar, los roles reciben los permisos de los modelos nuevos
    (p. ej. un módulo agregado). Así alcanza con `migrate`, también en desarrollo.
    """
    from .roles import configurar_roles

    configurar_roles()


class AccountsConfig(AppConfig):
    name = "apps.accounts"
    verbose_name = "Usuarios y roles"

    def ready(self):
        # Se dispara una vez por app migrada; la última corrida ya ve los permisos de todas (es idempotente).
        post_migrate.connect(_actualizar_roles, dispatch_uid="shugo_actualizar_roles")
