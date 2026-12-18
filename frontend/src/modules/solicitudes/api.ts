import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/core/api/client';

const BASE = '/solicitudes/licencias/';
const CLAVE = ['solicitudes'];

export type EstadoSolicitud = 'PENDIENTE' | 'REGISTRADA' | 'RECHAZADA' | 'CANCELADA';

export interface SolicitudLicencia {
  id: number;
  empleado: number;
  empleado_nombre: string;
  tipo: number;
  tipo_nombre: string;
  color: string;
  anio_saldo: number | null;
  fecha_desde: string;
  fecha_hasta: string;
  dias: number;
  descripcion: string;
  estado: EstadoSolicitud;
  estado_display: string;
  solicitante: number | null;
  solicitante_nombre: string | null;
  creado: string;
  resuelta_por_nombre: string | null;
  fecha_resolucion: string | null;
  comentario: string;
  novedad: number | null;
  /** false = cambió el estado y quien la pidió todavía no lo vio. */
  vista_por_solicitante: boolean;
}

export interface ResumenSolicitudes {
  /** Pendientes de resolver (sólo para quienes registran licencias). */
  pendientes: number;
  /** Solicitudes propias que cambiaron de estado y no se vieron. */
  actualizadas: number;
  total: number;
  puede_resolver: boolean;
  puede_solicitar: boolean;
}

/** Artículo que puede pedirse para el agente (con días disponibles; por año si corresponde). */
export interface ArticuloDisponible {
  clave: string;
  tipo_id: number;
  tipo: string;
  anio: number | null;
  disponible: number;
  computo: string;
}

export const COLOR_ESTADO: Record<EstadoSolicitud, string> = {
  PENDIENTE: 'gold',
  REGISTRADA: 'green',
  RECHAZADA: 'red',
  CANCELADA: 'default',
};

export function useResumen(enabled: boolean) {
  return useQuery({
    queryKey: [...CLAVE, 'resumen'],
    queryFn: async () => (await api.get<ResumenSolicitudes>(`${BASE}resumen/`)).data,
    enabled,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function useSolicitudes(enabled: boolean) {
  return useQuery({
    queryKey: [...CLAVE, 'lista'],
    queryFn: async () => (await api.get<SolicitudLicencia[]>(BASE)).data,
    enabled,
    refetchInterval: enabled ? 60_000 : false,
  });
}

export function useEmpleados(enabled: boolean) {
  return useQuery({
    queryKey: [...CLAVE, 'empleados'],
    queryFn: async () => (await api.get<{ id: number; nombre: string }[]>(`${BASE}empleados/`)).data,
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useArticulos(empleado?: number) {
  return useQuery({
    queryKey: [...CLAVE, 'articulos', empleado],
    queryFn: async () => (await api.get<ArticuloDisponible[]>(`${BASE}articulos/`, { params: { empleado } })).data,
    enabled: !!empleado,
  });
}

export function useDiasPeriodo(tipo?: number, desde?: string, hasta?: string) {
  return useQuery({
    queryKey: [...CLAVE, 'dias', tipo, desde, hasta],
    queryFn: async () => (await api.get<{ dias: number }>(`${BASE}calcular-dias/`, { params: { tipo, desde, hasta } })).data.dias,
    enabled: !!tipo && !!desde && !!hasta,
  });
}

export function useAccionesSolicitud() {
  const queryClient = useQueryClient();
  const refrescar = (registrada = false) =>
    // Al registrar, la licencia nueva aparece en Inicio, calendarios, licencias y saldos.
    registrada ? queryClient.invalidateQueries() : queryClient.invalidateQueries({ queryKey: CLAVE });
  return {
    crear: useMutation({
      mutationFn: async (datos: Record<string, unknown>) => (await api.post<SolicitudLicencia>(BASE, datos)).data,
      onSuccess: () => refrescar(),
    }),
    registrar: useMutation({
      mutationFn: async ({ id, ...datos }: { id: number } & Record<string, unknown>) =>
        (await api.post<SolicitudLicencia>(`${BASE}${id}/registrar/`, datos)).data,
      onSuccess: () => refrescar(true),
    }),
    rechazar: useMutation({
      mutationFn: async ({ id, comentario }: { id: number; comentario: string }) =>
        (await api.post<SolicitudLicencia>(`${BASE}${id}/rechazar/`, { comentario })).data,
      onSuccess: () => refrescar(),
    }),
    cancelar: useMutation({
      mutationFn: async (id: number) => (await api.post<SolicitudLicencia>(`${BASE}${id}/cancelar/`)).data,
      onSuccess: () => refrescar(),
    }),
    marcarVistas: async () => {
      await api.post(`${BASE}marcar-vistas/`);
      // Sólo el aviso: la lista abierta conserva la marca "Nuevo" hasta que se vuelva a abrir.
      await queryClient.invalidateQueries({ queryKey: [...CLAVE, 'resumen'] });
    },
  };
}

/** "Licencia vacaciones 2025 · 10 días disponibles" */
export const etiquetaArticulo = (a: ArticuloDisponible) =>
  `${a.tipo}${a.anio ? ` ${a.anio}` : ''} · ${a.disponible} ${a.disponible === 1 ? 'día disponible' : 'días disponibles'}`;
