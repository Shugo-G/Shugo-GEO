import { useQuery } from '@tanstack/react-query';
import { api } from '@/core/api/client';
import { crearRecurso } from '@/core/api/crud';
import type { Catalogo, DocumentoAdjunto } from '@/core/api/types';

export interface LineaMovil {
  id: number;
  numero: string;
  numero_sim: string;
  tipo_sim: number | null;
  tipo_sim_nombre: string | null;
  proveedor: number;
  proveedor_nombre: string;
  estado: number;
  estado_nombre: string;
  /** Tipo de plan de la línea (texto libre). */
  plan: string;
  /** Texto libre: puede ser alguien ajeno a Informática. */
  responsable: string;
  area: string;
  secretaria: string;
  descripcion: string;
}

export interface ServicioInternet {
  id: number;
  sitio: string;
  direccion: string;
  proveedor: number;
  proveedor_nombre: string;
  numero_cliente: string;
  numero_fsan: string;
  velocidad: string;
  ip_publica: string;
  /** El servicio se brinda por convenio. */
  convenio: boolean;
  estado: number;
  estado_nombre: string | null;
  /** "latitud, longitud" */
  coordenadas: string;
  descripcion: string;
}

/** Estado del servicio (líneas e internet). Los que "se ocultan" no aparecen en los listados. */
export interface EstadoServicio extends Catalogo {
  oculta: boolean;
}

export interface Tercerizado {
  id: number;
  nombre: string;
  detalle: string;
  expediente: string;
  orden_compra: string;
  fecha_inicio: string | null;
  fecha_finalizacion: string | null;
  estado: number;
  estado_nombre: string | null;
  documentos_count: number;
}

export const proveedoresApi = crearRecurso<Catalogo>('servicios/proveedores');
export const tiposSimApi = crearRecurso<Catalogo>('servicios/tipos-sim');
export const estadosLineaApi = crearRecurso<EstadoServicio>('servicios/estados-linea');
export const lineasApi = crearRecurso<LineaMovil>('servicios/lineas');
export const internetApi = crearRecurso<ServicioInternet>('servicios/internet');
export const tercerizadosApi = crearRecurso<Tercerizado>('servicios/tercerizados');

/** Planes cargados en las líneas (para el filtro). */
export function usePlanesLinea() {
  return useQuery({
    queryKey: ['servicios/lineas', 'planes'],
    queryFn: async () => (await api.get<string[]>('/servicios/lineas/planes/')).data,
  });
}

export const PERMISOS_DOCUMENTOS_TERCERIZADO = {
  ver: 'servicios.view_documentotercerizado',
  subir: 'servicios.add_documentotercerizado',
  eliminar: 'servicios.delete_documentotercerizado',
};

/** Adjuntos de un tercerizado (contrato, orden de compra...). */
export const documentosTercerizadoApi = {
  listar: async (tercerizado: number) =>
    (await api.get<DocumentoAdjunto[]>('/servicios/documentos-tercerizado/', { params: { tercerizado } })).data,
  subir: async (tercerizado: number, archivo: File) => {
    const datos = new FormData();
    datos.append('tercerizado', String(tercerizado));
    datos.append('archivo', archivo);
    return (await api.post<DocumentoAdjunto>('/servicios/documentos-tercerizado/', datos)).data;
  },
  eliminar: async (id: number) => api.delete(`/servicios/documentos-tercerizado/${id}/`),
  urlDescarga: (id: number) => `/servicios/documentos-tercerizado/${id}/descargar/`,
};
