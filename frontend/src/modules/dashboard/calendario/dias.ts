import dayjs from 'dayjs';
import type { DiaNoLaborable } from '@/core/api/types';
import type { CumpleaniosAgente, EventoAgenda, EventoNovedad } from './api';
import type { FiltrosCalendario } from './preferencias';

export interface InfoDia {
  fecha: string;
  laborable: boolean;
  noLaborable?: DiaNoLaborable;
  /** Licencias vigentes ese día (también fines de semana y feriados, que las barras del mensual cruzan). */
  novedades: EventoNovedad[];
  /** Agentes ausentes ese día: licencias vigentes en un día laborable (en los no laborables, 0). */
  ausentes: number;
  /** Eventos agendados que abarcan el día (también fines de semana y feriados). */
  eventos: EventoAgenda[];
  /** Agentes que cumplen años ese día. */
  cumpleanios: CumpleaniosAgente[];
}

/**
 * Arma, para cada día del rango, quiénes tienen una novedad vigente.
 * - Las novedades abiertas (sin fecha de fin) se muestran sólo hasta hoy:
 *   su finalización es desconocida y no se proyectan al futuro.
 * - En fines de semana y feriados se listan las licencias pero no cuentan como ausencias.
 */
export function construirDias(
  desde: string,
  hasta: string,
  novedades: EventoNovedad[],
  noLaborables: DiaNoLaborable[],
  eventos: EventoAgenda[] = [],
  cumpleanios: CumpleaniosAgente[] = [],
): Map<string, InfoDia> {
  const hoy = dayjs().format('YYYY-MM-DD');
  const feriados = new Map(noLaborables.map((d) => [d.fecha, d]));
  const dias = new Map<string, InfoDia>();

  for (let d = dayjs(desde); !d.isAfter(hasta, 'day'); d = d.add(1, 'day')) {
    const fecha = d.format('YYYY-MM-DD');
    const noLaborable = feriados.get(fecha);
    dias.set(fecha, { fecha, noLaborable, laborable: d.day() !== 0 && d.day() !== 6 && !noLaborable, novedades: [], ausentes: 0, eventos: [], cumpleanios: [] });
  }

  for (const n of novedades) {
    const fin = n.hasta ?? (n.desde > hoy ? n.desde : hoy);
    const inicio = n.desde < desde ? desde : n.desde;
    const ultimo = fin > hasta ? hasta : fin;
    for (let d = dayjs(inicio); !d.isAfter(ultimo, 'day'); d = d.add(1, 'day')) {
      const info = dias.get(d.format('YYYY-MM-DD'));
      if (!info) continue;
      info.novedades.push(n);
      if (info.laborable) info.ausentes += 1;
    }
  }
  for (const e of eventos) {
    for (let d = dayjs(e.fecha_desde < desde ? desde : e.fecha_desde); !d.isAfter(e.fecha_hasta > hasta ? hasta : e.fecha_hasta, 'day'); d = d.add(1, 'day')) {
      dias.get(d.format('YYYY-MM-DD'))?.eventos.push(e);
    }
  }
  for (const c of cumpleanios) dias.get(c.fecha)?.cumpleanios.push(c);
  return dias;
}

/**
 * Días del calendario según los interruptores: sin eventos, finalizaciones de servicios
 * ni cumpleaños si están apagados (las licencias se ocultan al dibujar, porque
 * el tinte y el detalle dependen de ellas).
 */
export function diasSegunFiltros(
  data: { desde: string; hasta: string; novedades: EventoNovedad[]; no_laborables: DiaNoLaborable[]; eventos: EventoAgenda[]; cumpleanios?: CumpleaniosAgente[] } | undefined,
  filtros: FiltrosCalendario,
): Map<string, InfoDia> {
  if (!data) return new Map();
  const eventos = data.eventos.filter((e) => (e.finalizacion_servicio ? filtros.finalizaciones : filtros.eventos));
  return construirDias(data.desde, data.hasta, data.novedades, data.no_laborables, eventos, filtros.cumpleanios ? data.cumpleanios ?? [] : []);
}
