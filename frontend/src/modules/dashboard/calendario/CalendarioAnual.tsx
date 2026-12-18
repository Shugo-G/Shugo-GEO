import { useMemo, useState } from 'react';
import { Button, Spin, Tooltip } from 'antd';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import type { Params } from '@/core/api/types';
import { tiposNovedadApi } from '@/shared/api/catalogos';
import { COLOR_CUMPLEANIOS, COLOR_EVENTO, COLOR_FINALIZACION, useEventosCalendario, type EventoAgenda } from './api';
import DetalleDiaDrawer from './DetalleDiaDrawer';
import EventoFormModal from './EventoFormModal';
import { diasSegunFiltros, type InfoDia } from './dias';
import { InterruptoresCalendario, useFiltrosCalendario } from './preferencias';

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
  info.eventos.forEach((e) => lineas.push(`${e.finalizacion_servicio ? 'Finalización de servicio' : 'Evento'}: ${e.motivo}`));
  info.cumpleanios.forEach((c) => lineas.push(`🎂 Cumpleaños: ${c.empleado} (${c.edad} años)`));
  if (mostrarLicencias && info.ausentes) {
    const nombres = info.novedades.slice(0, 6).map((n) => `${n.empleado} (${n.tipo})`);
    lineas.push(`${info.ausentes} ausente(s) de ${total}: ${nombres.join(', ')}${info.novedades.length > 6 ? '…' : ''}`);
  }
  return lineas;
}

/**
 * Pestaña "Calendario anual" del Inicio: los doce meses del año, con feriados,
 * eventos y (si "Mostrar licencias" está encendido) el tinte de ausencias de cada día.
 * Un clic en un día abre su detalle, desde donde se agregan eventos.
 */
export default function CalendarioAnual({ filtros, anio, onCambiarAnio }: Props) {
  const [interruptores, cambiarInterruptor] = useFiltrosCalendario();
  const mostrarLicencias = interruptores.licencias;
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string | null>(null);
  const [eventoAbierto, setEventoAbierto] = useState<{ fecha?: string; evento?: EventoAgenda } | null>(null);
  const { data: articulos = [] } = tiposNovedadApi.useTodos({ activo: true });

  const { data, isFetching } = useEventosCalendario({ desde: `${anio}-01-01`, hasta: `${anio}-12-31`, ...filtros }, true);
  const dias = useMemo(() => diasSegunFiltros(data, interruptores), [data, interruptores]);
  const total = data?.total_empleados ?? 0;
  const ordenArticulos = articulos.map((t) => t.id);
  const hoy = dayjs().format('YYYY-MM-DD');
  const diaSeleccionado = fechaSeleccionada ? dias.get(fechaSeleccionada) ?? null : null;

  const celda = (fecha: dayjs.Dayjs) => {
    const clave = fecha.format('YYYY-MM-DD');
    const info = dias.get(clave);
    const finDeSemana = fecha.day() === 0 || fecha.day() === 6;
    const proporcion = info && total && mostrarLicencias && info.laborable ? info.ausentes / total : 0;
    const eventos = info?.eventos.filter((e) => !e.finalizacion_servicio) ?? [];
    const finalizaciones = info?.eventos.filter((e) => e.finalizacion_servicio) ?? [];
    // Prioridad del fondo: feriado > evento > finalización de servicio > tinte de ausencias.
    const fondoDe = info?.noLaborable ? 'feriado' : eventos.length ? 'evento' : finalizaciones.length ? 'finalizacion' : null;
    const clase = ['anual-dia', finDeSemana && 'fin-de-semana', fondoDe, clave === hoy && 'hoy'].filter(Boolean).join(' ');
    const fondo = !fondoDe && proporcion > 0 ? `rgba(245, 34, 45, ${Math.min(0.08 + proporcion * 0.6, 0.45)})` : undefined;
    // Lo que no quedó en el fondo se marca con un punto de su color.
    const puntos = [
      eventos.length && fondoDe !== 'evento' && COLOR_EVENTO,
      finalizaciones.length && fondoDe !== 'finalizacion' && COLOR_FINALIZACION,
      info?.cumpleanios.length && COLOR_CUMPLEANIOS,
    ].filter((c): c is string => !!c);
    const lineas = info ? detalleDia(info, mostrarLicencias, total) : [];
    const boton = (
      <button type="button" className={clase} style={{ background: fondo }} onClick={() => info && setFechaSeleccionada(clave)}>
        {fecha.date()}
        {puntos.length > 0 && (
          <span className="anual-puntos">
            {puntos.map((color) => (
              <i key={color} style={{ background: color }} />
            ))}
          </span>
        )}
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
          {interruptores.eventos && (
            <span>
              <i className="anual-ref evento" /> Evento
            </span>
          )}
          {interruptores.finalizaciones && (
            <span>
              <i className="anual-ref finalizacion" /> Finalización de servicio
            </span>
          )}
          {interruptores.cumpleanios && (
            <span>
              <i className="anual-ref cumpleanios" /> Cumpleaños
            </span>
          )}
          {mostrarLicencias && (
            <span>
              <i className="anual-ref ausencias" /> Días con ausencias
            </span>
          )}
          <InterruptoresCalendario filtros={interruptores} onCambiar={cambiarInterruptor} />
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
