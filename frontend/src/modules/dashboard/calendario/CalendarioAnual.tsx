import { useMemo, useState } from 'react';
import { Button, Spin, Switch, Tooltip } from 'antd';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { Params } from '@/core/api/types';
import { tiposNovedadApi } from '@/shared/api/catalogos';
import { useEventosCalendario, type EventoAgenda } from './api';
import DetalleDiaDrawer from './DetalleDiaDrawer';
import EventoFormModal from './EventoFormModal';
import { construirDias, type InfoDia } from './dias';
import { guardarPreferenciaLicencias, leerPreferenciaLicencias } from './preferencias';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS_SEMANA = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sa'];

interface Props {
  /** Filtros del Inicio (unidad, modalidad, empleado) y artículos de licencia elegidos. */
  filtros: Params & { tipo?: string };
  anio: number;
  onCambiarAnio: (anio: number) => void;
}

/** Texto del tooltip de un día: feriado, eventos y quiénes no están. */
function detalleDia(info: InfoDia, mostrarLicencias: boolean, total: number) {
  const lineas: string[] = [];
  if (info.noLaborable) lineas.push(`${info.noLaborable.tipo_display}: ${info.noLaborable.motivo}`);
  info.eventos.forEach((e) => lineas.push(`Evento: ${e.motivo}`));
  if (mostrarLicencias && info.ausentes) {
    const nombres = info.novedades.slice(0, 6).map((n) => `${n.empleado} (${n.tipo})`);
    lineas.push(`${info.ausentes} ausente(s) de ${total}: ${nombres.join(', ')}${info.novedades.length > 6 ? '…' : ''}`);
  }
  return lineas;
}

/**
 * Pestaña "Calendario Anual" del Inicio: los doce meses del año, con feriados,
 * eventos y (si "Mostrar licencias" está encendido) el tinte de ausencias de cada día.
 * Un clic en un día abre su detalle, desde donde se agregan eventos.
 */
export default function CalendarioAnual({ filtros, anio, onCambiarAnio }: Props) {
  const [mostrarLicencias, setMostrarLicencias] = useState(leerPreferenciaLicencias);
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string | null>(null);
  const [eventoAbierto, setEventoAbierto] = useState<{ fecha?: string; evento?: EventoAgenda } | null>(null);
  const { data: articulos = [] } = tiposNovedadApi.useTodos({ activo: true });

  const { data, isFetching } = useEventosCalendario({ desde: `${anio}-01-01`, hasta: `${anio}-12-31`, ...filtros }, true);
  const dias = useMemo(
    () => (data ? construirDias(data.desde, data.hasta, data.novedades, data.no_laborables, data.eventos) : new Map<string, InfoDia>()),
    [data],
  );
  const total = data?.total_empleados ?? 0;
  const ordenArticulos = articulos.map((t) => t.id);
  const hoy = dayjs().format('YYYY-MM-DD');
  const diaSeleccionado = fechaSeleccionada ? dias.get(fechaSeleccionada) ?? null : null;

  const celda = (fecha: dayjs.Dayjs) => {
    const clave = fecha.format('YYYY-MM-DD');
    const info = dias.get(clave);
    const finDeSemana = fecha.day() === 0 || fecha.day() === 6;
    const proporcion = info && total && mostrarLicencias && info.laborable ? info.ausentes / total : 0;
    // Prioridad del fondo: feriado > evento > tinte de ausencias.
    const clase = ['anual-dia', finDeSemana && 'fin-de-semana', info?.noLaborable && 'feriado', info?.eventos.length && 'evento', clave === hoy && 'hoy']
      .filter(Boolean)
      .join(' ');
    const fondo = !info?.noLaborable && !info?.eventos.length && proporcion > 0 ? `rgba(245, 34, 45, ${Math.min(0.08 + proporcion * 0.6, 0.45)})` : undefined;
    const lineas = info ? detalleDia(info, mostrarLicencias, total) : [];
    const boton = (
      <button type="button" className={clase} style={{ background: fondo }} onClick={() => info && setFechaSeleccionada(clave)}>
        {fecha.date()}
        {/* Evento en un feriado o un día con ausencias: se marca con un punto. */}
        {!!info?.eventos.length && info.noLaborable && <span className="anual-punto" />}
      </button>
    );
    return lineas.length ? (
      <Tooltip key={clave} title={lineas.map((l) => <div key={l}>{l}</div>)} mouseEnterDelay={0.2}>
        {boton}
      </Tooltip>
    ) : (
      <span key={clave}>{boton}</span>
    );
  };

  return (
    <>
      <div className="anual-barra">
        <div className="anual-anios">
          <Button type="text" icon={<LeftOutlined />} onClick={() => onCambiarAnio(anio - 1)} aria-label="Año anterior" />
          {[anio - 2, anio - 1, anio, anio + 1, anio + 2].map((a) => (
            <button key={a} type="button" className={`anual-anio ${a === anio ? 'activo' : ''}`} onClick={() => onCambiarAnio(a)}>
              {a}
            </button>
          ))}
          <Button type="text" icon={<RightOutlined />} onClick={() => onCambiarAnio(anio + 1)} aria-label="Año siguiente" />
          {anio !== dayjs().year() && (
            <Button size="small" onClick={() => onCambiarAnio(dayjs().year())}>
              Año actual
            </Button>
          )}
        </div>
        <div className="anual-referencias">
          <span>
            <i className="anual-ref feriado" /> Feriado / no laborable
          </span>
          <span>
            <i className="anual-ref evento" /> Evento
          </span>
          {mostrarLicencias && (
            <span>
              <i className="anual-ref ausencias" /> Días con ausencias
            </span>
          )}
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <Switch
              size="small"
              checked={mostrarLicencias}
              onChange={(v) => {
                setMostrarLicencias(v);
                guardarPreferenciaLicencias(v);
              }}
            />
            Mostrar licencias
          </label>
        </div>
      </div>

      <Spin spinning={isFetching}>
        <div className="anual-meses">
          {MESES.map((nombre, m) => {
            const primero = dayjs(new Date(anio, m, 1));
            const vacios = primero.day(); // la semana empieza en domingo
            return (
              <section key={nombre} className="anual-mes">
                <header>{nombre}</header>
                <div className="anual-grilla">
                  {DIAS_SEMANA.map((d) => (
                    <span key={d} className="anual-cabecera">
                      {d}
                    </span>
                  ))}
                  {Array.from({ length: vacios }, (_, i) => (
                    <span key={`v${i}`} />
                  ))}
                  {Array.from({ length: primero.daysInMonth() }, (_, i) => celda(primero.add(i, 'day')))}
                </div>
              </section>
            );
          })}
        </div>
      </Spin>

      <DetalleDiaDrawer
        info={diaSeleccionado}
        total={total}
        ordenArticulos={ordenArticulos}
        mostrarLicencias={mostrarLicencias}
        onClose={() => setFechaSeleccionada(null)}
        onEvento={setEventoAbierto}
      />
      <EventoFormModal abierto={eventoAbierto} onClose={() => setEventoAbierto(null)} />
    </>
  );
}
