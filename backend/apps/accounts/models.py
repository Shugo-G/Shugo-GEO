from django.contrib.auth.models import AbstractUser
from django.db import models

from .modulos import MODULOS, NivelAcceso


class User(AbstractUser):
    """
    Usuario del sistema. Se define un modelo propio desde el inicio para poder
    agregar campos a futuro (p. ej. vínculo con un Empleado o integración LDAP)
    sin migraciones traumáticas.
    """

    ingreso_ldap = models.BooleanField(
        "ingreso por LDAP",
        default=False,
        help_text="La contraseña se valida contra el servidor LDAP (uid = nombre de usuario); no tiene contraseña local.",
    )

    class Meta:
        verbose_name = "usuario"
        verbose_name_plural = "usuarios"
        ordering = ["username"]

    def __str__(self):
        return self.get_full_name() or self.username


class AccesoModulo(models.Model):
    """Ajuste del acceso de un usuario a un módulo (reemplaza lo que da su rol en ese módulo)."""

    usuario = models.ForeignKey(User, on_delete=models.CASCADE, related_name="accesos_modulo")
    modulo = models.CharField("módulo", max_length=30, choices=[(c, n) for c, n, _ in MODULOS])
    nivel = models.CharField("nivel de acceso", max_length=10, choices=NivelAcceso.CHOICES)

    class Meta:
        verbose_name = "acceso a módulo"
        verbose_name_plural = "accesos a módulos"
        constraints = [models.UniqueConstraint(fields=["usuario", "modulo"], name="acceso_unico_por_modulo")]

    def __str__(self):
        return f"{self.usuario} · {self.get_modulo_display()}: {self.get_nivel_display()}"
