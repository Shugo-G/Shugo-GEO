import { useNavigate } from 'react-router-dom';
import { Badge, Empty, Tag, Tooltip, Typography } from 'antd';
import { ClockCircleOutlined } from '@ant-design/icons';
import { fmtFechaCorta } from '@/core/utils/format';
import { COLOR_ACTIVO, COLOR_INACTIVO } from '@/app/theme';
import IconoPersona from '@/shared/components/IconoPersona';
import { ConGorro, Confeti, ListonCumple } from './Cumpleanios';
import { esInactivo, estaTrabajando, type EstadoPersonal, type FilaEstado } from '../api';

interface Props {
  datos: EstadoPersonal;
  filas: FilaEstado[];
  /** Si hay filtros aplicados, se ocultan las direcciones sin agentes. */
  ocultarVacias: boolean;
}

/** Licencia que define la tarjeta (color y posición): la primera vigente. Sin licencias: activo. */
function novedadPrincipal(fila: FilaEstado) {
  return fila.novedades[0];
}

function colorEstado(fila: FilaEstado): string {
  return novedadPrincipal(fila)?.color ?? (esInactivo(fila) ? COLOR_INACTIVO : COLOR_ACTIVO);
}

/**
 * Orden de las tarjetas: primero los activos, después los inactivos (fuera de
 * horario) y por último el resto agrupado por artículo de licencia, en el orden
 * configurado; dentro de cada grupo, alfabético.
 */
function ordenarAgentes(filas: FilaEstado[], ordenArticulos: number[]): FilaEstado[] {
  const posicion = (fila: FilaEstado) => {
    const n = novedadPrincipal(fila);
    if (!n) return esInactivo(fila) ? -1 : -2;
    const i = ordenArticulos.indexOf(n.tipo_id);
    return i === -1 ? ordenArticulos.length : i;
  };
  return [...filas].sort((a, b) => posicion(a) - posicion(b) || a.nombre.localeCompare(b.nombre));
}

/**
 * Tarjeta compacta de tamaño fijo: ícono chico con el color del estado arriba a la
 * izquierda y la sigla de la modalidad arriba a la derecha; nombre corto, cargo y
 * nombre corto de la unidad (sin cargo: el nombre completo de la unidad), horario y estado.
 */
function TarjetaAgente({ fila }: { fila: FilaEstado }) {
  const navigate = useNavigate();
  const color = colorEstado(fila);
  const inactivo = esInactivo(fila);
  const principal = novedadPrincipal(fila);
  const icono = <IconoPersona color={color} tamanio={24} />;
  return (
    <div
      className={`tarjeta-agente ${fila.cumpleanios ? 'tarjeta-cumple' : ''}`}
      style={{ borderBottomColor: color, background: `${color}14` }}
      title={fila.cumpleanios ? `¡Hoy cumple años ${fila.nombre}!` : undefined}
      onClick={() => navigate(`/personal/${fila.id}`)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && navigate(`/personal/${fila.id}`)}
    >
      {fila.cumpleanios && <Confeti />}
      <div className="tarjeta-agente-cabecera">
        {fila.cumpleanios ? <ConGorro>{icono}</ConGorro> : icono}
        {fila.cumpleanios && <ListonCumple />}
        {fila.modalidad_etiqueta ? (
          <Tooltip title={fila.modalidad}>
            <span className="tarjeta-agente-modalidad">{fila.modalidad_etiqueta}</span>
          </Tooltip>
        ) : (
          <span />
        )}
      </div>
      <Tooltip title={fila.nombre} mouseEnterDelay={0.4}>
        <Typography.Text strong className="tarjeta-agente-nombre">
          {fila.nombre_tarjeta}
        </Typography.Text>
      </Tooltip>
      {/* Siempre dos renglones: cargo + unidad corta o, sin cargo, el nombre completo de la unidad. */}
      <Tooltip title={fila.cargo ? `${fila.cargo} · ${fila.unidad}` : fila.unidad} mouseEnterDelay={0.4}>
        <div className="tarjeta-agente-detalle">
          {fila.cargo ? (
            <>
              <span className="tarjeta-agente-cargo">{fila.cargo}</span>
              <span className="tarjeta-agente-unidad">{fila.unidad_corta}</span>
            </>
          ) : (
            <span className="tarjeta-agente-unidad-completa">{fila.unidad}</span>
          )}
        </div>
      </Tooltip>
      <span className="tarjeta-agente-horario">
        <ClockCircleOutlined /> {fila.horario}
      </span>
      <div className="tarjeta-agente-estado">
        {principal ? (
          // Tamaño fijo: se muestra la licencia principal (etiqueta corta) y, si hay más, "+N"; el detalle va en el tooltip.
          <Tooltip
            title={fila.novedades.map((n) => (
              <div key={n.id}>
                {n.tipo}: {fmtFechaCorta(n.desde)} → {n.hasta ? fmtFechaCorta(n.hasta) : 'abierta'}
                {n.motivo ? ` · ${n.motivo}` : ''}
              </div>
            ))}
          >
            <div className="tarjeta-agente-novedad">
              <Badge color={principal.color} text={principal.etiqueta} />
              {fila.novedades.length > 1 && <span className="tarjeta-agente-mas">+{fila.novedades.length - 1}</span>}
              <div className="tarjeta-agente-fechas">
                {fmtFechaCorta(principal.desde)} →{' '}
                {principal.hasta ? (
                  fmtFechaCorta(principal.hasta)
                ) : (
                  <Tag color="red" bordered={false} style={{ fontSize: 10, marginInlineEnd: 0, lineHeight: '16px' }}>
                    abierta
                  </Tag>
                )}
              </div>
            </div>
          </Tooltip>
        ) : inactivo ? (
          <Tooltip title={fila.revista_inactivo ? 'Situación de revista: Inactivo' : `Fuera de su horario (${fila.horario})`}>
            <Badge color={COLOR_INACTIVO} text="Inactivo" />
          </Tooltip>
        ) : (
          <Badge color={COLOR_ACTIVO} text="Activo" />
        )}
      </div>
    </div>
  );
}

/**
 * Orden de las columnas: la Dirección General al centro y sus direcciones
 * repartidas a ambos lados, respetando el orden configurado en la estructura
 * (con dos direcciones: Desarrollo a la izquierda, Infraestructura a la derecha).
 */
function centrarDireccionGeneral<T extends { tipo: string }>(grupos: T[]): T[] {
  const generales = grupos.filter((g) => g.tipo === 'Dirección General');
  const direcciones = grupos.filter((g) => g.tipo !== 'Dirección General');
  const mitad = Math.ceil(direcciones.length / 2);
  return [...direcciones.slice(0, mitad), ...generales, ...direcciones.slice(mitad)];
}

/** Grilla de tarjetas de un grupo de agentes. */
function Tarjetas({ filas, ordenArticulos }: { filas: FilaEstado[]; ordenArticulos: number[] }) {
  return (
    <div className="columna-direccion-tarjetas">
      {filas.length ? (
        ordenarAgentes(filas, ordenArticulos).map((f) => <TarjetaAgente key={f.id} fila={f} />)
      ) : (
        <Typography.Text type="secondary" style={{ padding: '0 2px' }}>
          Sin agentes
        </Typography.Text>
      )}
    </div>
  );
}

/** Conteo "trabajando / total" de un grupo de agentes. */
function Conteo({ filas, tooltip }: { filas: FilaEstado[]; tooltip: string }) {
  return (
    <Tooltip title={tooltip}>
      <span className="columna-direccion-conteo">
        <span style={{ color: COLOR_ACTIVO, fontWeight: 600 }}>{filas.filter(estaTrabajando).length}</span> / {filas.length}
      </span>
    </Tooltip>
  );
}

/**
 * Vista del Inicio: una columna por dirección y una tarjeta por agente. Las
 * subdirecciones van dentro de la columna de su dirección, debajo, separadas por una línea.
 */
export default function TarjetasPorDireccion({ datos, filas, ocultarVacias }: Props) {
  const ordenArticulos = datos.resumen.por_tipo.map((t) => t.id);
  const porGrupo = new Map<number | null, FilaEstado[]>();
  filas.forEach((f) => porGrupo.set(f.direccion_id, [...(porGrupo.get(f.direccion_id) ?? []), f]));

  const grupos = centrarDireccionGeneral(datos.grupos.filter((g) => !ocultarVacias || porGrupo.has(g.id)));
  // Personal sin dirección asignable (no debería ocurrir, pero no se pierde de vista).
  const sinGrupo = filas.filter((f) => !datos.grupos.some((g) => g.id === f.direccion_id));

  if (!filas.length) return <Empty description="Sin empleados para los filtros seleccionados" />;

  const columnas = [
    ...grupos.map((g) => ({ clave: String(g.id), titulo: g.nombre, filas: porGrupo.get(g.id) ?? [], subdirecciones: g.subdirecciones })),
    ...(sinGrupo.length ? [{ clave: 'sin', titulo: 'Sin dirección', filas: sinGrupo, subdirecciones: [] }] : []),
  ];
  const tooltip = datos.es_hoy ? 'Trabajando ahora / total' : datos.es_un_dia ? 'Sin licencias / total' : 'Sin ausencias en el período / total';

  return (
    <div className="columnas-direccion" style={{ gridTemplateColumns: `repeat(${columnas.length}, minmax(260px, 1fr))` }}>
      {columnas.map((c) => {
        const propias = c.filas.filter((f) => !c.subdirecciones.some((s) => s.id === f.subdireccion_id));
        const secciones = c.subdirecciones
          .map((s) => ({ ...s, filas: c.filas.filter((f) => f.subdireccion_id === s.id) }))
          .filter((s) => !ocultarVacias || s.filas.length);
        return (
          <section key={c.clave} className="columna-direccion">
            <header>
              <Typography.Text strong>{c.titulo}</Typography.Text>
              <Conteo filas={c.filas} tooltip={tooltip} />
            </header>
            {(propias.length > 0 || !secciones.length) && <Tarjetas filas={propias} ordenArticulos={ordenArticulos} />}
            {secciones.map((s) => (
              <div key={s.id} className="columna-subdireccion">
                <div className="columna-subdireccion-titulo">
                  <Typography.Text strong>{s.nombre}</Typography.Text>
                  <Conteo filas={s.filas} tooltip={tooltip} />
                </div>
                <Tarjetas filas={s.filas} ordenArticulos={ordenArticulos} />
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
