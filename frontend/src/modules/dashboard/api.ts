import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/core/api/client';
import { limpiarParams } from '@/core/api/crud';
import type { DiaNoLaborable, NovedadResumen, Params } from '@/core/api/types';

export interface FilaEstado {
  id: number;
  legajo: string;
  nombre: string;
  /** Nombre corto para la tarjeta (etiqueta o primer apellido y primer nombre). */
  nombre_tarjeta: string;
  cargo: string;
  /** El cargo tiene marcado "Resaltar": se muestra en negrita. */
  cargo_resaltado: boolean;
  /** Nombre corto de la unidad (sin el prefijo \u201cDEPARTAMENTO DE\u201d). El completo es `unidad`. */
  unidad_corta: string;
  /** "08:00 a 15:00" */
  horario: string;
  /** Sólo al mirar hoy: está dentro de su horario en un día hábil. null = no aplica. */
  en_horario: boolean | null;
  unidad_id: number;
  unidad: string;
  unidad_tipo: string;
  unidad_ruta: string;
  /** Dirección a la que pertenece (o la Dirección General si depende de ella). */
  direccion_id: number | null;
  direccion: string;
  modalidad_id: number;
  modalidad: string;
  /** Sigla de la modalidad para la esquina de la tarjeta (PP, CA...). */
  modalidad_etiqueta: string;
  /** Orden de la modalidad en el catálogo: las tarjetas se ordenan por modalidad. */
  modalidad_orden: number;
  /** Situación de revista Inactivo: figura Inactivo todo el día. */
  revista_inactivo: boolean;
  /** Sin licencias y en funciones (puede estar fuera de horario: ver `inactivo`). */
  trabajando: boolean;
  /** Sin licencias pero no trabajando: fuera de su horario (sólo hoy) o con revista Inactivo. */
  inactivo: boolean;
  /** Tiene el adicional GUARDIA PASIVA: estando inactivo, el ícono de la tarjeta queda en verde. */
  guardia_pasiva: boolean;
  /** Cumple años el día consultado (sólo al mirar un día). */
  cumpleanios: boolean;
  novedades: NovedadResumen[];
}

/** Cantidad de agentes con cada artículo de licencia vigente. */
export interface ResumenArticulo {
  id: number;
  nombre: string;
  color: string;
  cantidad: number;
}

export interface EstadoPersonal {
  desde: string;
  hasta: string;
  es_un_dia: boolean;
  es_hoy: boolean;
  dia_habil: boolean;
  /** `inactivos`: todos los que no están trabajando (fuera de horario, revista Inactivo o con licencia). */
  resumen: { total: number; trabajando: number; inactivos: number; por_tipo: ResumenArticulo[] };
  empleados: FilaEstado[];
  /** Columnas de la vista por dirección (Dirección General y sus direcciones), en orden. */
  grupos: { id: number; nombre: string; tipo: string }[];
  no_laborables: DiaNoLaborable[];
  /** Eventos agendados del período y de los próximos 7 días. */
  eventos: EventoProximo[];
}

export interface EventoProximo {
  id: number;
  desde: string;
  hasta: string;
  motivo: string;
  /** Abarca el día (o período) consultado; si no, es próximo. */
  en_curso: boolean;
}

/** Intervalo de actualización automática del Inicio ("tiempo real"). */
const REFRESCO_MS = 60_000;

export function useEstadoPersonal(params: Params) {
  return useQuery({
    queryKey: ['dashboard', 'estado', params],
    queryFn: async () => (await api.get<EstadoPersonal>('/dashboard/estado/', { params: limpiarParams(params) })).data,
    refetchInterval: REFRESCO_MS,
    placeholderData: keepPreviousData,
  });
}

/** Sin licencias pero no trabajando: fuera de su horario (sólo hoy) o con situación de revista Inactivo. */
export const esInactivo = (fila: Pick<FilaEstado, 'inactivo'>) => fila.inactivo;

/** Trabajando ahora: sin licencias y no inactivo. */
export const estaTrabajando = (fila: Pick<FilaEstado, 'trabajando' | 'inactivo'>) => fila.trabajando && !fila.inactivo;
