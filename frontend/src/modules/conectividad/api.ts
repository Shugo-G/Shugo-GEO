import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/core/api/client';

export type EstadoConexion = 'CON_CONEXION' | 'SIN_CONEXION' | 'SIN_IP' | 'PENDIENTE';

export interface Sitio {
  id: number;
  sitio: string;
  direccion: string;
  proveedor: string;
  estado_servicio: string;
  ip: string;
  latitud: number | null;
  longitud: number | null;
  estado: EstadoConexion;
  estado_display: string;
  /** Desde cuándo está en el estado actual. */
  desde: string | null;
  latencia_ms: number | null;
  perdida: number | null;
  ultimo_chequeo: string | null;
  /** % con conexión en los últimos días (o desde que se monitorea la IP). */
  disponibilidad: number | null;
  cortes_recientes: number;
}

export interface EstadoMapa {
  sitios: Sitio[];
  resumen: Record<EstadoConexion, number>;
  ultimo_chequeo: string | null;
  intervalo: number;
  monitor_detenido: boolean;
  dias_disponibilidad: number;
}

export interface Corte {
  id: number;
  servicio: number;
  sitio: string;
  ip: string;
  inicio: string;
  fin: string | null;
  en_curso: boolean;
  duracion_segundos: number;
}

const REFRESCO_MS = 30_000;

export function useEstadoMapa() {
  return useQuery({
    queryKey: ['conectividad', 'sitios'],
    queryFn: async () => (await api.get<EstadoMapa>('/conectividad/sitios/')).data,
    refetchInterval: REFRESCO_MS,
    placeholderData: keepPreviousData,
  });
}

export function useCortes(params: { servicio?: number; dias: number }) {
  return useQuery({
    queryKey: ['conectividad', 'cortes', params],
    queryFn: async () => (await api.get<Corte[]>('/conectividad/cortes/', { params })).data,
    refetchInterval: REFRESCO_MS,
    placeholderData: keepPreviousData,
  });
}

/** Colores de cada estado (pines, agrupaciones y etiquetas). */
export const COLORES: Record<EstadoConexion, string> = {
  CON_CONEXION: '#52c41a',
  SIN_CONEXION: '#f5222d',
  SIN_IP: '#8c8c8c',
  PENDIENTE: '#bfbfbf',
};

export const ETIQUETAS: Record<EstadoConexion, string> = {
  CON_CONEXION: 'Con conexión',
  SIN_CONEXION: 'Sin conexión',
  SIN_IP: 'Sin IP pública',
  PENDIENTE: 'Sin datos aún',
};

/** "2 d 3 h", "45 min", "30 s". */
export function fmtDuracion(segundos: number) {
  const d = Math.floor(segundos / 86400);
  const h = Math.floor((segundos % 86400) / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  if (d) return `${d} d ${h} h`;
  if (h) return `${h} h ${m} min`;
  if (m) return `${m} min`;
  return `${segundos} s`;
}
