"""
Acceso por módulo para cada usuario.

El rol (grupo) da los permisos base; el administrador puede ajustar, para un
usuario y un módulo, el nivel de acceso: sin acceso, lectura o lectura y
escritura. El ajuste reemplaza, en ese módulo, lo que daba el rol.
Lo aplica el backend de autenticación `backends.BackendConAccesos`, así que vale para
la API, los menús del frontend (permisos de /me) y los reportes.
"""

class NivelAcceso:
    NINGUNO = "ninguno"
    LECTURA = "lectura"
    ESCRITURA = "escritura"
    CHOICES = [(NINGUNO, "Sin acceso"), (LECTURA, "Lectura"), (ESCRITURA, "Lectura y escritura")]


# clave, nombre visible, apps de Django que abarca
MODULOS = [
    ("personal", "Personal", ["personal"]),
    ("licencias", "Licencias del personal y artículos de licencia", ["novedades"]),
    ("saldos", "Estado de licencias (saldos)", ["vacaciones"]),
    ("patrimonio", "Cargos patrimoniales", ["patrimonio"]),
    ("servicios", "Servicios", ["servicios"]),
    ("conectividad", "Mapa de conectividad", ["conectividad"]),
    ("estructura", "Estructura organizativa, cargos, adicionales y modalidades", ["organizacion"]),
    ("calendario", "Días no laborables y eventos", ["calendario"]),
    ("solicitudes", "Solicitudes de licencia (escritura = puede crear solicitudes)", ["solicitudes"]),
]
APPS_POR_MODULO = {clave: apps for clave, _, apps in MODULOS}


def permisos_de_nivel(modulo: str, nivel: str) -> set[str]:
    """Permisos "app.codename" que otorga un nivel de acceso en un módulo."""
    from django.contrib.auth.models import Permission

    if nivel == NivelAcceso.NINGUNO:
        return set()
    qs = Permission.objects.filter(content_type__app_label__in=APPS_POR_MODULO[modulo])
    if nivel == NivelAcceso.LECTURA:
        qs = qs.filter(codename__startswith="view_")
    return {f"{app}.{codigo}" for app, codigo in qs.values_list("content_type__app_label", "codename")}
