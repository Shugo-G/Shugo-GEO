import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/core/api/client';
import { limpiarParams } from '@/core/api/crud';
import type { DiaNoLaborable, Params } from '@/core/api/types';

export interface EventoNovedad {
  id: number;
  empleado_id: number;
  empleado: string;
  unidad: string;
  tipo_id: number;
  tipo: string;
  color: string;
  desde: string;
  hasta: string | null;
  abierta: boolean;
  motivo: string;
}

/** Evento agendado (Configuración › Eventos): sólo informativo. */
/** Ocurrencia de un evento agendado en el período (los repetidos vienen una vez por ocurrencia, con el mismo id). */
export interface EventoAgenda {
  id: number;
  fecha_desde: string;
  fecha_hasta: string;
  motivo: string;
  repetir: '' | 'MENSUAL' | 'ANUAL';
  /** Evento "FINALIZACIÓN <NOMBRE>" de un servicio tercerizado (se edita desde Servicios). */
  finalizacion_servicio: boolean;
}

/** Cumpleaños de un agente dentro del período. */
export interface CumpleaniosAgente {
  empleado_id: number;
  empleado: string;
  nombre_tarjeta: string;
  fecha: string;
  edad: number;
}

/** Color de los eventos agendados en el calendario. */
export const COLOR_EVENTO = '#722ed1';
/** Color de la finalización de los servicios tercerizados. */
export const COLOR_FINALIZACION = '#fa8c16';
/** Color de los cumpleaños. */
export const COLOR_CUMPLEANIOS = '#eb2f96';

export const colorEvento = (e: Pick<EventoAgenda, 'finalizacion_servicio'>) => (e.finalizacion_servicio ? COLOR_FINALIZACION : COLOR_EVENTO);

export interface RespuestaEventos {
  desde: string;
  hasta: string;
  total_empleados: number;
  novedades: EventoNovedad[];
  no_laborables: DiaNoLaborable[];
  eventos: EventoAgenda[];
  cumpleanios: CumpleaniosAgente[];
}

export function useEventosCalendario(params: Params, enabled: boolean) {
  return useQuery({
    queryKey: ['calendario', params],
    queryFn: async () => (await api.get<RespuestaEventos>('/calendario/eventos/', { params: limpiarParams(params) })).data,
    enabled,
    placeholderData: keepPreviousData,
  });
}
