# Shugo-GEO (SHUGOGEO) — contexto para asistentes de IA

Aplicación web de **Gestión de Empleados y Operatividad** de la Dirección General de Informática
de la Municipalidad de Ushuaia. El nombre visible es "SHUGOGEO". Responder siempre en español.

El detalle funcional está en `README.md` y en los cuatro documentos Word de la raíz. Este archivo
resume lo que no se deduce del código: convenciones, forma de trabajo y problemas ya resueltos.

## Stack

- **Backend:** Django 5.2 + DRF, SimpleJWT, django-filter, django-simple-history, drf-spectacular,
  openpyxl, reportlab, holidays. PostgreSQL en producción, SQLite en desarrollo.
- **Frontend:** React 18 + TypeScript + Vite 6 + antd 5, TanStack Query 5, react-router 6, dayjs,
  FullCalendar 6.

## Cómo se corre

- **Desarrollo (sin Docker):** backend con `python manage.py runserver` (venv en `backend/.venv`),
  frontend con `npm run dev` (puerto 5173).
- **Producción:** Docker Compose detrás de Nginx Proxy Manager, dominio `gestion.ushuaia.gob.ar`.
  El backend corre `migrate` al arrancar (`backend/docker-entrypoint.sh`).
  Actualizar: `git pull origin muni` y `docker compose up -d --build`.
- **Verificación antes de entregar:** `python manage.py test apps`, `npx tsc -b --noEmit`,
  `npm run build`.

## Estructura

Backend, una app por dominio en `backend/apps/`: `core`, `accounts`, `organizacion`, `personal`,
`novedades` (licencias), `vacaciones` (saldos), `dashboard`, `calendario`, `patrimonio`,
`servicios`, `conectividad`, `solicitudes`, `reportes`. Cada app sigue la misma convención:

- `models`, `serializers`, `views`, `urls`, `tests`
- `services.py`: escrituras y reglas de negocio
- `selectors.py`: lecturas
- `seeds`: solo cargan si el catálogo está vacío (no recrean lo que el usuario borró)

Frontend en `frontend/src/`, en capas `core` / `shared` / `modules`:

- Cada módulo exporta un `AppModule` y se registra en `modules/index.ts`.
- `crearRecurso<T>()` genera la API CRUD con sus hooks; `CrudPage` arma las pantallas de catálogo.
- Filtros en la URL con `useFiltrosUrl`.

## Patrones a reutilizar

- **Adjuntos:** backend en `apps/core/archivos.py` (`ruta_adjunto`, `validar_adjunto`,
  `tamanio_adjunto`, `descargar_adjunto`); cada tipo de adjunto es un modelo `Documento…` con su
  viewset y acción `descargar` (ver `DocumentoUnidad`, `DocumentoCargo`, `DocumentoEmpleado`).
  Frontend: `ListaDocumentos`, `AdjuntosPendientes` y `subirPendientes` (en el alta, los archivos
  se suben después de crear el registro). Límite: 50 MB.
- **Permisos:** los roles reciben permisos por app (`apps/accounts/roles.py`); un modelo nuevo
  dentro de una app de negocio queda cubierto sin tocar nada.
- **Historial:** django-simple-history, incluidos campos M2M (`m2m_fields`).
- **Nombres para tarjetas:** `Empleado.nombre_tarjeta` (etiqueta o primer apellido + primer
  nombre) y `UnidadOrganizativa.nombre_tarjeta` (nombre corto o nombre sin "DEPARTAMENTO DE").

## Problemas ya resueltos (no repetir)

- **Migraciones:** separar datos y esquema en migraciones distintas (PostgreSQL no permite borrar
  filas y alterar la tabla en la misma transacción). Usar `makemigrations --noinput` con un
  default en el campo para evitar el prompt interactivo.
- **Selects múltiples de antd:** usar `ETIQUETAS_MULTIPLE`; **no** usar
  `maxTagCount="responsive"` (entra en un bucle de redibujado y cuelga la página).
- **Historial M2M:** usar `campo.m2m_reverse_field_name()`; si no, muestra `None`.
- **Permisos de modelos nuevos:** los roles se actualizan solos al migrar (post_migrate en
  `apps/accounts/apps.py`); antes había que correr `inicializar` y si no, los menús nuevos no aparecían.
- **Vite:** tras editar varios archivos seguidos puede servir módulos a medio escribir; hacer
  `touch` de los archivos cambiados.
- **Docker detrás de NPM:** los servicios tienen nombres únicos (`shugo-geo`, alias
  `shugo-geo-backend`) porque en la red del proxy hay otros proyectos con `backend`/`frontend`.
  La red externa es `nginx-proxy-manager_npm-net`.
- **`.env`:** la `SECRET_KEY` no debe contener `$` (Compose lo interpola).
- **docker-compose v1:** ante el error `ContainerConfig`, hacer `down` y luego `up -d --build`.
- **`dumpdata`:** usar `--all`, porque el manager por defecto de `Novedad` excluye las anuladas.

## Forma de trabajo acordada

- Se trabaja y se commitea en la rama **`muni`**, no en `main`. Commitear solo cuando se pide.
- El push lo hace el usuario desde su terminal.
- Consultar antes de implementar un cambio cuya dirección no esté bien definida.
- No commitear los PDF de cambios solicitados (`shugogeo-cambios.pdf`, `gestion cambios.pdf`,
  `gestionv2.pdf`, `gestion cambios3.pdf`, `gestion_rev3.pdf`, `gestion rev4.pdf`).
- No tocar `.env`. Nunca subir `backups/`, `*.dump`, `backend/media/` ni la base local: contienen
  datos personales reales (la SQLite local es una copia de producción).
- Para probar escrituras, usar una copia de la base y servidores temporales (puertos 8001/5174);
  no modificar los datos del usuario.
- El generador de los documentos Word está en `docs/generador/` (no versionado):
  `sh docs/generador/generar.sh`.

## Decisiones funcionales vigentes

- Estructura: tipos Dirección General › Subdirección General › Dirección › Subdirección ›
  Departamento › División (cada unidad depende de cualquier nivel superior; "Área" pasó a
  Departamento). Una instalación nueva solo crea la Dirección General. En el organigrama la
  Subdirección General va dentro de la tarjeta de la Dirección General y cada Subdirección dentro
  de la de su Dirección (apiladas). En el Inicio sólo hay columnas para la Dirección General y las
  Direcciones: el personal de una Subdirección va en la columna de su Dirección y el de la
  Subdirección General en la de la Dirección General, sin secciones aparte. Cada unidad del
  organigrama tiene botón "+". La vista por defecto es el árbol: direcciones en las puntas, lo que
  depende directo de la Dirección General al medio, nombres en dos renglones y sin mostrar el tipo.
  El árbol es simétrico: los dos costados (direcciones) ocupan el mismo ancho (grilla 1fr auto 1fr)
  para que el padre y lo que depende directo de él queden centrados; arranca con el scroll al centro.
  Botón "Imprimir" (árbol o lista, A4/A3, desde una unidad, con o sin inactivas, acto, cantidad y
  agentes) con vista previa; se imprime desde el navegador con la zona `.zona-impresion`.
- Artículos de licencia con saldo por año: el año se elige al registrar la licencia; los años no
  vencen.
- Inicio: tarjetas compactas de tamaño fijo (ícono chico arriba a la izquierda, etiqueta de la
  modalidad arriba a la derecha). Con cargo muestran cargo + nombre corto de la unidad; sin cargo,
  el nombre completo de la unidad. "Inactivo" = fuera de su horario o situación de revista
  Inactivo; el contador INACTIVOS suma además a los que tienen licencia (TOTAL = TRABAJANDO +
  INACTIVOS). Aviso de eventos del día y de los próximos 7. La semana empieza en domingo.
  Tarjetas ordenadas por modalidad (orden del catálogo) y apellido. Cargos con "Resaltar" en
  negrita. Cumpleaños: cinta "¡Feliz cumpleaños!" centrada debajo del estado, con confeti y sin
  gorro.
- Artículo con "Se toma el día del cumpleaños" (ART. 36.E): al asignar días (nuevo movimiento o
  asignación masiva) se registra la licencia ese día del año elegido, aunque no sea hábil. En la
  asignación masiva, el resto de los artículos tiene "Registrar licencia" (desde, hasta y
  observaciones iguales para todos).
- Fracciones: "Cantidad de fracciones" del artículo limita las licencias por bolsa y año
  (bloquea; las anuladas no cuentan).
- Permisos: rol base + ajuste por módulo y usuario (Sin acceso / Lectura / Lectura y escritura),
  aplicado por `apps/accounts/backends.py`.
- Servicios: estado del servicio compartido por líneas, internet y tercerizados (filtro con "Todos"); "Se oculta del listado" (Dada
  de baja). Plan de línea en texto libre. Tercerizados con adjuntos, fecha de inicio y un evento
  "FINALIZACIÓN <NOMBRE>" sincronizado con la fecha de finalización. Internet con descripción.
- Eventos (Configuración › Eventos): sólo informativos, en calendario e Inicio; se pueden repetir
  todos los meses o todos los años (sin fin o hasta una fecha). Los dos calendarios (mensual y
  "Calendario anual") tienen los interruptores "Mostrar licencias", "Mostrar finalización de
  servicios" (eventos de tercerizados, en naranja) y "Mostrar cumpleaños" (rosa, 🎂); arrancan
  encendidos y se recuerdan en el navegador (`calendario/preferencias.tsx`). También "Mostrar eventos"
  (los informativos). El mensual es tipo agenda (Google Calendar): barras de varios días, `dayMaxEvents` 3 y
  "+N más" abre el detalle del día (el clic se corta en captura para que FullCalendar no abra su popover;
  un popover oculto por CSS rompía el calendario). Sin tinte de ausencias en el mensual.
- Solicitudes de licencia (app `solicitudes`, ícono con Badge en el encabezado): las crean quienes tienen
  `solicitudes.add_solicitudlicencia` (módulo "Solicitudes" en escritura); las registran o rechazan quienes tienen
  `novedades.add_novedad`. Sólo artículos con días disponibles; se puede cancelar mientras está pendiente, comentar
  al resolver y ajustar artículo/año/fechas al registrar. `creado_por` es el solicitante; `vista_por_solicitante`
  maneja el aviso de cambios.
- Ingreso por LDAP (`User.ingreso_ldap`): primero se verifica que el usuario exista en SHUGOGEO (si no, "No
  autorizado"); con la cuenta de servicio (`LDAP_BIND_DN`/`LDAP_BIND_PASSWORD`) se busca el DN del uid y se hace
  bind con la contraseña (no se leen hashes). El servidor sólo acepta el puerto 389 sin cifrar (sin LDAPS ni
  StartTLS) y la búsqueda anónima no devuelve usuarios. Librería `ldap3`.
- Inicio: con el adicional "GUARDIA PASIVA" (por nombre) el ícono de la tarjeta queda verde aunque esté Inactivo.
- Internet: campo Convenio (Sí/No).
- Mapa de conectividad (reemplaza a LibreNMS): módulo aparte del de Servicios. Un contenedor propio
  (`shugo-geo-monitor`, comando `monitorear_conectividad`) hace ping a la IP pública de cada servicio de
  internet no oculto y guarda `EstadoSitio` y `Corte`; el corte empieza en el primer chequeo fallido y se
  confirma tras `CONECTIVIDAD_FALLOS_PARA_CORTE` (3) fallos seguidos. Cambiar la IP cierra el corte y
  reinicia el sitio. Colores: verde con conexión, rojo sin conexión, gris sin IP. Coordenadas en formato
  "latitud, longitud" (validado). Leaflet + leaflet.markercluster: el plugin necesita `window.L`, que se
  publica en `modules/conectividad/leaflet.ts` (importarlo antes del plugin).
- Todas las listas se ordenan por columna (CrudPage ordena por defecto por el propio campo).
- Al dar de baja a un agente, sus licencias en curso se cierran y las futuras se anulan.
- Los adjuntos del acto administrativo del cargo quedan en la ficha aunque cambie el cargo.
- Se quitaron: Puestos, Categorías de estado, Comisión y las fotos de los agentes.

## Pendientes diferidos por el usuario

- Acomodar la vista a una resolución de 1920x1080.
- Revisar cómo queda el nombre centrado de las direcciones.
