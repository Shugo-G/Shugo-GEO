import { useQuery } from '@tanstack/react-query';
import { api } from '@/core/api/client';
import { crearRecurso } from '@/core/api/crud';
import type { Catalogo, DiaNoLaborable, DocumentoAdjunto } from '@/core/api/types';

export type TipoUnidad =
  | 'DIRECCION_GENERAL'
  | 'SUBDIRECCION_GENERAL'
  | 'DIRECCION'
  | 'SUBDIRECCION'
  | 'DEPARTAMENTO'
  | 'DIVISION';

/** Niveles de la estructura, de mayor a menor (mismo orden que en el backend). */
export const TIPOS_UNIDAD: { value: TipoUnidad; label: string; color: string }[] = [
  { value: 'DIRECCION_GENERAL', label: 'Dirección General', color: 'geekblue' },
  { value: 'SUBDIRECCION_GENERAL', label: 'Subdirección General', color: 'purple' },
  { value: 'DIRECCION', label: 'Dirección', color: 'blue' },
  { value: 'SUBDIRECCION', label: 'Subdirección', color: 'purple' },
  { value: 'DEPARTAMENTO', label: 'Departamento', color: 'cyan' },
  { value: 'DIVISION', label: 'División', color: 'gold' },
];

/**
 * Unidad organizativa: Dirección General › Subdirección General › Dirección ›
 * Subdirección › Departamento › División.
 */
export interface UnidadOrganizativa extends Catalogo {
  tipo: TipoUnidad;
  tipo_display: string;
  padre: number | null;
  padre_nombre: string | null;
  ruta: string;
  /** Nombre para las tarjetas del Inicio; vacío = el nombre sin "DEPARTAMENTO DE". */
  nombre_corto: string;
  nombre_tarjeta: string;
  /** Creada formalmente por un acto administrativo (resolución, decreto...). */
  creada: boolean;
  acto_administrativo: string;
  documentos_count: number;
}

/** Nodo del árbol de estructura (endpoint /organizacion/unidades/arbol/). */
export interface NodoUnidad {
  id: number;
  nombre: string;
  descripcion: string;
  tipo: TipoUnidad;
  tipo_display: string;
  padre: number | null;
  orden: number;
  activo: boolean;
  nombre_corto: string;
  creada: boolean;
  acto_administrativo: string;
  ruta: string;
  /** Agentes activos asignados directamente a la unidad. */
  empleados: number;
  /** Incluye los de las unidades dependientes. */
  empleados_total: number;
  children: NodoUnidad[];
}

export interface Modalidad extends Catalogo {
  usa_dni_como_legajo: boolean;
  requiere_fecha_fin: boolean;
  color: string;
  /** Sigla para la esquina de la tarjeta del Inicio (PP, CA, PFL...). */
  etiqueta: string;
}

/** Artículo de licencia (TipoNovedad en el backend). */
export interface TipoNovedad extends Catalogo {
  /** Nombre corto para las tarjetas del Inicio (p. ej. ART.36). */
  etiqueta: string;
  /** Color con el que se muestra en el Inicio y el calendario. */
  color: string;
  computo_dias: 'HABILES' | 'CORRIDOS';
  computo_dias_display: string;
  descuenta_saldo: boolean;
  /** Tipo cuya bolsa de días usa (null = saldo propio). */
  saldo_de: number | null;
  saldo_de_nombre: string | null;
  /** Bolsa separada por año (sólo en el dueño de la bolsa). */
  saldo_por_anio: boolean;
  /** Sus licencias eligen de qué año descuentan (propio o heredado de la bolsa compartida). */
  saldo_anual: boolean;
  /** Si es false, la bolsa no se muestra en fichas, saldos ni reportes. */
  mostrar_saldo: boolean;
  /** Máximo de licencias en que puede tomarse la bolsa de cada año (null = sin límite). */
  cantidad_fracciones: number | null;
  requiere_documentacion: boolean;
  /** Al asignar días se registra la licencia el día del cumpleaños del agente (ART. 36.E). */
  dia_cumpleanios: boolean;
  permite_sin_fecha_fin: boolean;
}

export const unidadesApi = crearRecurso<UnidadOrganizativa>('organizacion/unidades');

export function useArbolUnidades(soloActivas = false) {
  return useQuery({
    queryKey: ['organizacion/unidades', 'arbol', soloActivas],
    queryFn: async () =>
      (await api.get<NodoUnidad[]>('/organizacion/unidades/arbol/', { params: soloActivas ? { activo: true } : {} })).data,
    staleTime: 60_000,
  });
}
export const modalidadesApi = crearRecurso<Modalidad>('organizacion/modalidades');
/** Cargo del agente; `resaltar` lo muestra en negrita en las tarjetas del Inicio. */
export interface Cargo extends Catalogo {
  resaltar: boolean;
}
export const cargosApi = crearRecurso<Cargo>('organizacion/cargos');
export const adicionalesApi = crearRecurso<Catalogo>('organizacion/adicionales');
export const tiposNovedadApi = crearRecurso<TipoNovedad>('novedades/tipos');
export const noLaborablesApi = crearRecurso<DiaNoLaborable>('calendario/no-laborables');

/** Evento agendado (Configuración › Eventos): sólo se ve en el calendario y en el aviso del Inicio. */
export type RepeticionEvento = '' | 'MENSUAL' | 'ANUAL';

export const REPETICIONES: { value: RepeticionEvento; label: string }[] = [
  { value: '', label: 'No se repite' },
  { value: 'MENSUAL', label: 'Todos los meses' },
  { value: 'ANUAL', label: 'Todos los años' },
];

export interface Evento {
  id: number;
  fecha_desde: string;
  fecha_hasta: string;
  motivo: string;
  /** Se repite por mes o por año, sin fin o hasta `repetir_hasta`. */
  repetir: RepeticionEvento;
  repetir_display?: string;
  repetir_hasta: string | null;
}
export const eventosApi = crearRecurso<Evento>('calendario/agenda');

export interface DocumentoUnidad extends DocumentoAdjunto {
  unidad: number;
}

/** Adjuntos de una unidad: el acto administrativo que la crea. */
export const documentosUnidadApi = {
  listar: async (unidad: number) =>
    (await api.get<DocumentoUnidad[]>('/organizacion/documentos-unidad/', { params: { unidad } })).data,
  subir: async (unidad: number, archivo: File) => {
    const datos = new FormData();
    datos.append('unidad', String(unidad));
    datos.append('archivo', archivo);
    return (await api.post<DocumentoUnidad>('/organizacion/documentos-unidad/', datos)).data;
  },
  eliminar: async (id: number) => api.delete(`/organizacion/documentos-unidad/${id}/`),
  urlDescarga: (id: number) => `/organizacion/documentos-unidad/${id}/descargar/`,
};
