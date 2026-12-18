"""
Validación de contraseñas contra el servidor LDAP.

Con la cuenta de servicio se busca el DN del usuario (por uid) y se intenta un bind
con ese DN y la contraseña ingresada: si el servidor lo acepta, la contraseña es
correcta. No se leen ni se comparan hashes.
"""
import logging

from django.conf import settings

logger = logging.getLogger(__name__)


class ErrorLdap(Exception):
    """El servidor LDAP no está disponible o la configuración es incorrecta."""


def _config():
    return settings.SHUGO["LDAP"]


def validar_credenciales(usuario: str, password: str) -> bool:
    """True si el LDAP acepta la contraseña del usuario; False si no existe o es incorrecta."""
    import ldap3
    from ldap3.core.exceptions import LDAPException
    from ldap3.utils.conv import escape_filter_chars

    if not password:
        return False  # un bind con contraseña vacía es "anónimo" y siempre se acepta
    config = _config()
    servidor = ldap3.Server(config["SERVIDOR"], connect_timeout=config["TIMEOUT"], get_info=ldap3.NONE)
    try:
        with ldap3.Connection(
            servidor,
            user=config["BIND_DN"] or None,
            password=config["BIND_PASSWORD"] or None,
            auto_bind=True,
            receive_timeout=config["TIMEOUT"],
        ) as conexion:
            conexion.search(
                config["BASE"],
                f"({config['ATRIBUTO_USUARIO']}={escape_filter_chars(usuario)})",
                attributes=[],
                size_limit=2,
            )
            entradas = conexion.entries
    except LDAPException as error:
        logger.warning("LDAP: no se pudo buscar el usuario %s: %s", usuario, error)
        raise ErrorLdap(str(error)) from error

    if len(entradas) != 1:
        return False
    dn = entradas[0].entry_dn
    try:
        conexion = ldap3.Connection(servidor, user=dn, password=password, receive_timeout=config["TIMEOUT"])
        aceptada = conexion.bind()
        conexion.unbind()
        return bool(aceptada)
    except LDAPException as error:
        logger.warning("LDAP: falló el bind de %s: %s", usuario, error)
        raise ErrorLdap(str(error)) from error
