"""
Monitor de conectividad: cada `CONECTIVIDAD_INTERVALO` segundos hace ping a la
IP pública de cada sitio de internet y actualiza su estado y sus cortes.

Corre en su propio contenedor (servicio `monitor` del docker-compose):
    python manage.py monitorear_conectividad
Para un solo ciclo (pruebas):
    python manage.py monitorear_conectividad --una-vez
"""
import logging
import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections

from apps.conectividad.services import chequear_todos, configuracion

log = logging.getLogger("conectividad")


class Command(BaseCommand):
    help = "Hace ping a las IP públicas de los sitios de internet y registra su estado."

    def add_arguments(self, parser):
        parser.add_argument("--una-vez", action="store_true", help="Hace un solo ciclo y termina.")

    def handle(self, *args, **opciones):
        intervalo = configuracion()["INTERVALO"]
        if not opciones["una_vez"]:
            self.stdout.write(f"Monitor de conectividad iniciado (cada {intervalo} s).")
        while True:
            inicio = time.monotonic()
            close_old_connections()
            try:
                cantidades = chequear_todos()
                self.stdout.write(f"Chequeo: {cantidades}")
            except Exception:  # un error de red o de base no debe detener el monitor
                log.exception("Error en el ciclo de monitoreo")
                if opciones["una_vez"]:
                    raise
            if opciones["una_vez"]:
                return
            time.sleep(max(1.0, intervalo - (time.monotonic() - inicio)))
