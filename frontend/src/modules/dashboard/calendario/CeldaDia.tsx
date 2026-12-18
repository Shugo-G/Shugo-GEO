import { Tooltip } from 'antd';
import type { InfoDia } from './dias';

interface Props {
  numero: string;
  info?: InfoDia;
  esHoy: boolean;
}

/**
 * Encabezado de un día en la vista mensual: el feriado (si lo hay) y el número.
 * Las licencias, eventos y cumpleaños se dibujan como barras debajo (hasta 3 por día).
 */
export default function CeldaDia({ numero, info, esHoy }: Props) {
  return (
    <div className="celda-dia-cabecera">
      {info?.noLaborable ? (
        <Tooltip title={`${info.noLaborable.tipo_display}${info.noLaborable.norma ? ` · ${info.noLaborable.norma}` : ''}`}>
          <span className="celda-dia-feriado">{info.noLaborable.motivo}</span>
        </Tooltip>
      ) : (
        <span />
      )}
      <span className={`celda-dia-numero ${esHoy ? 'hoy' : ''}`}>{numero}</span>
    </div>
  );
}
