import { useMemo, useState } from 'react';
import { Segmented, Spin } from 'antd';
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
import { COLOR_CUMPLEANIOS, colorEvento, useEventosCalendario } from './api';
import CeldaDia from './CeldaDia';
import DetalleDiaDrawer from './DetalleDiaDrawer';
import EventoFormModal from './EventoFormModal';
import { InterruptoresCalendario, useFiltrosCalendario } from './preferencias';
import type { EventoAgenda } from './api';
import { diasSegunFiltros, type InfoDia } from './dias';

export type VistaCalendario = 'mes' | 'lista';

interface Props {
  /** Filtros del Inicio (unidad, modalidad, empleado) y artículos de licencia elegidos. */
  filtros: Params & { tipo?: string };
  /** Primer día del mes que se muestra. */
  mes: dayjs.Dayjs;
  onCambiarMes: (mes: dayjs.Dayjs) => void;
  vista: VistaCalendario;
  onCambiarVista: (vista: VistaCalendario) => void;
}

/** Máximo de barras por día en la vista mensual; el resto queda en "+N más" (abre el detalle del día). */
const MAX_POR_DIA = 3;

/** "Fernández, Lucía" → "Fernández, L." */
function nombreCorto(nombreCompleto: string): string {
  const [apellido, nombre = ''] = nombreCompleto.split(',').map((s) => s.trim());
  return nombre ? `${apellido}, ${nombre.charAt(0)}.` : apellido;
}

/**
 * Pestaña Calendario del Inicio:
 * - Mes: como una agenda, cada licencia, evento o cumpleaños es una barra que abarca
 *   sus días; hasta 3 por día y el resto en "+N más".
 * - Lista: listado cronológico del mes.
 * El cronograma agente × día es la pestaña "Vista por período".
 */
export default function CalendarioMensual({ filtros, mes, onCambiarMes, vista, onCambiarVista }: Props) {
  const navigate = useNavigate();
  const [rangoVisible, setRangoVisible] = useState<{ desde: string; hasta: string } | null>(null);
  // Se guarda la fecha (no el contenido): así el detalle se actualiza al agregar o borrar un evento.
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string | null>(null);
  const [eventoAbierto, setEventoAbierto] = useState<{ fecha?: string; evento?: EventoAgenda } | null>(null);
  const [interruptores, cambiarInterruptor] = useFiltrosCalendario();
  const mostrarLicencias = interruptores.licencias;
  const { data: articulos = [] } = tiposNovedadApi.useTodos({ activo: true });

  // La vista mensual incluye los días de los meses vecinos que muestra la cuadrícula.
  const rango =
    vista === 'mes' && rangoVisible
      ? rangoVisible
      : { desde: mes.startOf('month').format('YYYY-MM-DD'), hasta: mes.endOf('month').format('YYYY-MM-DD') };
  const { data, isFetching } = useEventosCalendario({ ...rango, ...filtros }, true);

  const dias = useMemo(() => diasSegunFiltros(data, interruptores), [data, interruptores]);
  const total = data?.total_empleados ?? 0;
  const enMes = vista === 'mes';
  const diaSeleccionado: InfoDia | null = fechaSeleccionada ? dias.get(fechaSeleccionada) ?? null : null;
  const ordenArticulos = articulos.map((t) => t.id);

  // Mismos datos para las dos vistas; en el mes los títulos son cortos (el completo va en el tooltip).
  // `orden`: eventos, finalizaciones, cumpleaños y después las licencias por artículo y apellido.
  const eventosCalendario = useMemo<EventInput[]>(() => {
    if (!data) return [];
    const hoy = dayjs().format('YYYY-MM-DD');
    const agenda: EventInput[] = data.eventos
      .filter((e) => (e.finalizacion_servicio ? interruptores.finalizaciones : interruptores.eventos))
      .map((e) => {
        const completo = `${e.finalizacion_servicio ? 'Finalización de servicio' : 'Evento'} · ${e.motivo}`;
        return {
          id: `e${e.id}-${e.fecha_desde}`,
          title: enMes ? e.motivo : completo,
          start: e.fecha_desde,
          end: dayjs(e.fecha_hasta).add(1, 'day').format('YYYY-MM-DD'),
          allDay: true,
          backgroundColor: colorEvento(e),
          borderColor: colorEvento(e),
          extendedProps: { orden: e.finalizacion_servicio ? 1 : 0, completo, fecha: e.fecha_desde },
        };
      });
    if (interruptores.cumpleanios) {
      agenda.push(
        ...data.cumpleanios.map((c) => ({
          id: `c${c.empleado_id}-${c.fecha}`,
          title: enMes ? `🎂 ${c.nombre_tarjeta}` : `🎂 Cumpleaños · ${c.empleado} (${c.edad} años)`,
          start: c.fecha,
          allDay: true,
          backgroundColor: COLOR_CUMPLEANIOS,
          borderColor: COLOR_CUMPLEANIOS,
          extendedProps: { empleadoId: c.empleado_id, orden: 2, completo: `Cumpleaños de ${c.empleado} (${c.edad} años)` },
        })),
      );
    }
    if (!mostrarLicencias) return agenda;
    const ordenArticulo = (tipo: number) => {
      const i = ordenArticulos.indexOf(tipo);
      return 3 + (i === -1 ? ordenArticulos.length : i);
    };
    return [...agenda, ...data.novedades.map((n) => {
      // Las abiertas se muestran hasta hoy (su fin es desconocido).
      const fin = n.hasta ?? (n.desde > hoy ? n.desde : hoy);
      const completo = `${n.empleado} · ${n.tipo}${n.abierta ? ' (abierta)' : ''}`;
      return {
        id: String(n.id),
        title: enMes ? `${nombreCorto(n.empleado)} · ${n.tipo}` : completo,
        start: n.desde,
        end: dayjs(fin).add(1, 'day').format('YYYY-MM-DD'),
        allDay: true,
        backgroundColor: n.color,
        borderColor: n.color,
        extendedProps: { empleadoId: n.empleado_id, orden: ordenArticulo(n.tipo_id), completo },
      };
    })];
  }, [data, mostrarLicencias, interruptores, enMes, ordenArticulos.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const alCambiarFechas = (inicio: Date, fin: Date, inicioMes: Date) => {
    setRangoVisible({ desde: dayjs(inicio).format('YYYY-MM-DD'), hasta: dayjs(fin).subtract(1, 'day').format('YYYY-MM-DD') });
    const nuevoMes = dayjs(inicioMes);
    if (!nuevoMes.isSame(mes, 'month')) onCambiarMes(nuevoMes);
  };

  return (
    <>
      {/* Las tarjetas de estado son las del Inicio (arriba de las pestañas); acá sólo la vista y la referencia del tinte. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 16, margin: '4px 0 12px' }}>
        <InterruptoresCalendario filtros={interruptores} onCambiar={cambiarInterruptor} />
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
        {/* "+N más" abre el detalle del día: el clic se corta antes de que FullCalendar abra su popover. */}
        <div
          onClickCapture={(e) => {
            const enlace = (e.target as HTMLElement).closest('.fc-daygrid-more-link');
            if (!enlace) return;
            e.stopPropagation();
            e.preventDefault();
            const fecha = enlace.closest('[data-date]')?.getAttribute('data-date');
            if (fecha && dias.has(fecha)) setFechaSeleccionada(fecha);
          }}
        >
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
          events={eventosCalendario}
          dayMaxEvents={MAX_POR_DIA}
          eventOrder="orden,start,-duration,title"
          eventDisplay="block"
          moreLinkContent={(arg) => `+${arg.num} más`}
          eventDidMount={(arg) => {
            arg.el.title = arg.event.extendedProps.completo ?? arg.event.title;
          }}
          dayCellClassNames={(arg) => (dias.get(dayjs(arg.date).format('YYYY-MM-DD'))?.laborable === false ? ['dia-no-laborable'] : [])}
          noEventsContent={mostrarLicencias ? 'Sin licencias ni eventos en el mes' : 'Sin eventos en el mes'}
          datesSet={(info) => alCambiarFechas(info.start, info.end, info.view.currentStart)}
          dayCellContent={
            enMes
              ? (arg) => <CeldaDia numero={arg.dayNumberText} info={dias.get(dayjs(arg.date).format('YYYY-MM-DD'))} esHoy={arg.isToday} />
              : undefined
          }
          dateClick={(arg) => {
            const fecha = dayjs(arg.date).format('YYYY-MM-DD');
            if (dias.has(fecha)) setFechaSeleccionada(fecha);
          }}
          eventClick={(info) => {
            const { empleadoId, fecha } = info.event.extendedProps;
            if (empleadoId) navigate(`/personal/${empleadoId}`);
            // Un evento abre el detalle de su primer día visible (desde ahí se edita).
            else if (fecha) {
              const desde = rango.desde > fecha ? rango.desde : fecha;
              if (dias.has(desde)) setFechaSeleccionada(desde);
            }
          }}
        />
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
