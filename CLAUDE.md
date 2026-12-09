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
`servicios`, `reportes`. Cada app sigue la misma convención:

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
  `gestionv2.pdf`, `gestion cambios3.pdf`).
- No tocar `.env`. Nunca subir `backups/`, `*.dump`, `backend/media/` ni la base local: contienen
  datos personales reales (la SQLite local es una copia de producción).
- Para probar escrituras, usar una copia de la base y servidores temporales (puertos 8001/5174);
  no modificar los datos del usuario.
- El generador de los documentos Word está en `docs/generador/` (no versionado):
  `sh docs/generador/generar.sh`.

## Decisiones funcionales vigentes

- Estructura: Dirección General › Direcciones › (Subdirecciones) › Áreas. Una instalación nueva
  solo crea la Dirección General. Las Subdirecciones cuelgan de una Dirección y en el Inicio van
  dentro de la columna de esa Dirección, abajo, separadas por una línea; en el organigrama van
  dentro de la tarjeta de su Dirección (apiladas). Cada unidad del organigrama tiene botón "+". La vista por defecto es el árbol: direcciones en las puntas, lo que depende
  directo de la Dirección General al medio, nombres en dos renglones y sin mostrar el tipo.
- Artículos de licencia con saldo por año: el año se elige al registrar la licencia; los años no
  vencen.
- Inicio: tarjetas compactas de tamaño fijo (ícono chico arriba a la izquierda, etiqueta de la
  modalidad arriba a la derecha). Con cargo muestran cargo + nombre corto de la unidad; sin cargo,
  el nombre completo de la unidad. "Inactivo" = fuera de su horario o situación de revista
  Inactivo; el contador INACTIVOS suma además a los que tienen licencia (TOTAL = TRABAJANDO +
  INACTIVOS). Aviso de eventos del día y de los próximos 7. La semana empieza en domingo.
- Fracciones: "Cantidad de fracciones" del artículo limita las licencias por bolsa y año
  (bloquea; las anuladas no cuentan).
- Permisos: rol base + ajuste por módulo y usuario (Sin acceso / Lectura / Lectura y escritura),
  aplicado por `apps/accounts/backends.py`.
- Servicios: estado del servicio compartido por líneas, internet y tercerizados (filtro con "Todos"); "Se oculta del listado" (Dada
  de baja). Plan de línea en texto libre. Tercerizados con adjuntos.
- Eventos (Configuración › Eventos): sólo informativos, en calendario e Inicio; el calendario
  tiene el interruptor "Mostrar licencias" (compartido con la pestaña "Calendario anual").
- Al dar de baja a un agente, sus licencias en curso se cierran y las futuras se anulan.
- Los adjuntos del acto administrativo del cargo quedan en la ficha aunque cambie el cargo.
- Se quitaron: Puestos, Categorías de estado, Comisión y las fotos de los agentes.

## Pendientes diferidos por el usuario

- Acomodar la vista a una resolución de 1920x1080.
- Revisar cómo queda el nombre centrado de las direcciones.
