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
}

/** Color de los eventos agendados en el calendario. */
export const COLOR_EVENTO = '#722ed1';

export interface RespuestaEventos {
  desde: string;
  hasta: string;
  total_empleados: number;
  novedades: EventoNovedad[];
  no_laborables: DiaNoLaborable[];
  eventos: EventoAgenda[];
}

export function useEventosCalendario(params: Params, enabled: boolean) {
  return useQuery({
    queryKey: ['calendario', params],
    queryFn: async () => (await api.get<RespuestaEventos>('/calendario/eventos/', { params: limpiarParams(params) })).data,
    enabled,
    placeholderData: keepPreviousData,
  });
}
