import { useMemo, useState } from 'react';
import { Segmented, Spin, Switch, Tooltip } from 'antd';
import { AppstoreOutlined, UnorderedListOutlined } from '@ant-design/icons';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import esLocale from '@fullcalendar/core/locales/es';
import type { EventInput } from '@fullcalendar/core';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import type { Params } from '@/core/api/types';
import { tiposNovedadApi } from '@/shared/api/catalogos';
import { COLOR_EVENTO, useEventosCalendario } from './api';
import CeldaDia from './CeldaDia';
import DetalleDiaDrawer from './DetalleDiaDrawer';
import EventoFormModal from './EventoFormModal';
import type { EventoAgenda } from './api';
import { construirDias, type InfoDia } from './dias';

export type VistaCalendario = 'mes' | 'lista';

/** El interruptor "Mostrar licencias" se recuerda en este navegador. */
const CLAVE_PREFERENCIA = 'shugo.calendario.licencias';
function leerPreferencia(): boolean {
  try {
    return localStorage.getItem(CLAVE_PREFERENCIA) !== 'no';
  } catch {
    return true;
  }
}
function guardarPreferencia(valor: boolean) {
  try {
    localStorage.setItem(CLAVE_PREFERENCIA, valor ? 'si' : 'no');
  } catch {
    /* sin almacenamiento: sólo dura la sesión */
  }
}

interface Props {
  /** Filtros del Inicio (unidad, modalidad, empleado) y artículos de licencia elegidos. */
  filtros: Params & { tipo?: string };
  /** Primer día del mes que se muestra. */
  mes: dayjs.Dayjs;
  onCambiarMes: (mes: dayjs.Dayjs) => void;
  vista: VistaCalendario;
  onCambiarVista: (vista: VistaCalendario) => void;
}

/**
 * Pestaña Calendario del Inicio:
 * - Mes: cada día muestra quiénes no están (con el color de su licencia) y se
 *   tiñe según la proporción de ausentes.
 * - Lista: listado cronológico del mes.
 * El cronograma agente × día es la pestaña "Vista por período".
 */
export default function CalendarioMensual({ filtros, mes, onCambiarMes, vista, onCambiarVista }: Props) {
  const navigate = useNavigate();
  const [rangoVisible, setRangoVisible] = useState<{ desde: string; hasta: string } | null>(null);
  // Se guarda la fecha (no el contenido): así el detalle se actualiza al agregar o borrar un evento.
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string | null>(null);
  const [eventoAbierto, setEventoAbierto] = useState<{ fecha?: string; evento?: EventoAgenda } | null>(null);
  const [mostrarLicencias, setMostrarLicencias] = useState(leerPreferencia);
  const { data: articulos = [] } = tiposNovedadApi.useTodos({ activo: true });

  // La vista mensual incluye los días de los meses vecinos que muestra la cuadrícula.
  const rango =
    vista === 'mes' && rangoVisible
      ? rangoVisible
      : { desde: mes.startOf('month').format('YYYY-MM-DD'), hasta: mes.endOf('month').format('YYYY-MM-DD') };
  const { data, isFetching } = useEventosCalendario({ ...rango, ...filtros }, true);

  const dias = useMemo(
    () => (data ? construirDias(data.desde, data.hasta, data.novedades, data.no_laborables, data.eventos) : new Map<string, InfoDia>()),
    [data],
  );
  const total = data?.total_empleados ?? 0;
  const diaSeleccionado: InfoDia | null = fechaSeleccionada ? dias.get(fechaSeleccionada) ?? null : null;
  const ordenArticulos = articulos.map((t) => t.id);

  const eventosLista = useMemo<EventInput[]>(() => {
    if (!data) return [];
    const hoy = dayjs().format('YYYY-MM-DD');
    const agenda: EventInput[] = data.eventos.map((e) => ({
      id: `e${e.id}`,
      title: `Evento · ${e.motivo}`,
      start: e.fecha_desde,
      end: dayjs(e.fecha_hasta).add(1, 'day').format('YYYY-MM-DD'),
      allDay: true,
      backgroundColor: COLOR_EVENTO,
      borderColor: COLOR_EVENTO,
    }));
    if (!mostrarLicencias) return agenda;
    return [...agenda, ...data.novedades.map((n) => {
      // Las abiertas se muestran hasta hoy (su fin es desconocido).
      const fin = n.hasta ?? (n.desde > hoy ? n.desde : hoy);
      return {
        id: String(n.id),
        title: `${n.empleado} · ${n.tipo}${n.abierta ? ' (abierta)' : ''}`,
        start: n.desde,
        end: dayjs(fin).add(1, 'day').format('YYYY-MM-DD'),
        allDay: true,
        backgroundColor: n.color,
        borderColor: n.color,
        extendedProps: { empleadoId: n.empleado_id },
      };
    })];
  }, [data, mostrarLicencias]);

  const alCambiarFechas = (inicio: Date, fin: Date, inicioMes: Date) => {
    setRangoVisible({ desde: dayjs(inicio).format('YYYY-MM-DD'), hasta: dayjs(fin).subtract(1, 'day').format('YYYY-MM-DD') });
    const nuevoMes = dayjs(inicioMes);
    if (!nuevoMes.isSame(mes, 'month')) onCambiarMes(nuevoMes);
  };

  return (
    <>
      {/* Las tarjetas de estado son las del Inicio (arriba de las pestañas); acá sólo la vista y la referencia del tinte. */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 16, margin: '4px 0 12px' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <Switch
            size="small"
            checked={mostrarLicencias}
            onChange={(v) => {
              setMostrarLicencias(v);
              guardarPreferencia(v);
            }}
          />
          Mostrar licencias
        </label>
        {vista === 'mes' && mostrarLicencias && (
          <Tooltip title="El fondo de cada día se tiñe de rojo según la proporción de personal ausente.">
            <span className="leyenda-tinte-texto">
              <span className="leyenda-tinte-barra" /> Días con más ausencias
            </span>
          </Tooltip>
        )}
        <Segmented
          value={vista}
          onChange={(v) => onCambiarVista(v as VistaCalendario)}
          options={[
            { label: 'Mes', value: 'mes', icon: <AppstoreOutlined /> },
            { label: 'Lista', value: 'lista', icon: <UnorderedListOutlined /> },
          ]}
        />
      </div>

      <Spin spinning={isFetching}>
        <FullCalendar
          key={vista}
          plugins={[dayGridPlugin, listPlugin, interactionPlugin]}
          locale={esLocale}
          initialView={vista === 'mes' ? 'dayGridMonth' : 'listMonth'}
          initialDate={mes.toDate()}
          headerToolbar={{ left: 'prev,next today', center: 'title', right: '' }}
          buttonText={{ today: 'Hoy' }}
          height="auto"
          firstDay={0}
          fixedWeekCount={false}
          events={vista === 'lista' ? eventosLista : []}
          noEventsContent={mostrarLicencias ? 'Sin licencias ni eventos en el mes' : 'Sin eventos en el mes'}
          datesSet={(info) => alCambiarFechas(info.start, info.end, info.view.currentStart)}
          dayCellContent={
            vista === 'mes'
              ? (arg) => (
                  <CeldaDia
                    numero={arg.dayNumberText}
                    info={dias.get(dayjs(arg.date).format('YYYY-MM-DD'))}
                    total={total}
                    esHoy={arg.isToday}
                    ordenArticulos={ordenArticulos}
                    mostrarLicencias={mostrarLicencias}
                  />
                )
              : undefined
          }
          dateClick={(arg) => {
            const fecha = dayjs(arg.date).format('YYYY-MM-DD');
            if (dias.has(fecha)) setFechaSeleccionada(fecha);
          }}
          eventClick={(info) => info.event.extendedProps.empleadoId && navigate(`/personal/${info.event.extendedProps.empleadoId}`)}
        />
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
