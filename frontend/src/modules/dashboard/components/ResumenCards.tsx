import { Card, Col, Row, Statistic, Typography } from 'antd';
import { CheckCircleFilled, ClockCircleOutlined, TeamOutlined } from '@ant-design/icons';
import { COLOR_ACTIVO, COLOR_INACTIVO } from '@/app/theme';
import type { EstadoPersonal } from '../api';

interface Props {
  resumen: EstadoPersonal['resumen'];
  esUnDia: boolean;
  estadosActivos: string[];
  onToggleEstado: (estado: string | null) => void;
}

/** Sólo los artículos con licencias en curso, de mayor a menor cantidad (los que están en 0 no se muestran). */
function enUso<T extends { cantidad: number }>(articulos: T[]): T[] {
  return articulos
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => a.cantidad > 0)
    .sort((x, y) => y.a.cantidad - x.a.cantidad || x.i - y.i)
    .map(({ a }) => a);
}

function Punto({ color }: { color: string }) {
  return <span style={{ width: 10, height: 10, borderRadius: '50%', background: color, display: 'inline-block' }} />;
}

/**
 * Tarjetas del Inicio: total, trabajando, inactivos (todos los que no trabajan:
 * fuera de horario, situación de revista Inactivo o con alguna licencia) y una
 * por cada artículo con licencias en curso, con su color. Total = Trabajando + Inactivos.
 * Al hacer clic filtran por ese estado.
 */
export default function ResumenCards({ resumen, esUnDia, estadosActivos, onToggleEstado }: Props) {
  const porcentaje = resumen.total ? Math.round((resumen.trabajando / resumen.total) * 100) : 0;
  const estilo = (color: string) => ({ borderTopColor: color });

  return (
    <Row gutter={[12, 12]}>
      <Col xs={12} sm={8} flex="1 1 120px">
        <Card size="small" className={`kpi-card ${estadosActivos.length === 0 ? 'activa' : ''}`} style={estilo('#1F4E79')} onClick={() => onToggleEstado(null)}>
          <Statistic title={<><TeamOutlined /> TOTAL DE EMPLEADOS</>} value={resumen.total} />
        </Card>
      </Col>
      <Col xs={12} sm={8} flex="1 1 120px">
        <Card
          size="small"
          className={`kpi-card ${estadosActivos.includes('trabajando') ? 'activa' : ''}`}
          style={estilo(COLOR_ACTIVO)}
          onClick={() => onToggleEstado('trabajando')}
        >
          <Statistic
            title={
              <>
                <CheckCircleFilled style={{ color: COLOR_ACTIVO }} /> {esUnDia ? 'TRABAJANDO' : 'SIN AUSENCIAS EN EL PERÍODO'}
              </>
            }
            value={resumen.trabajando}
            valueStyle={{ color: COLOR_ACTIVO }}
            suffix={<Typography.Text type="secondary" style={{ fontSize: 13 }}>({porcentaje}%)</Typography.Text>}
          />
        </Card>
      </Col>
      <Col xs={12} sm={8} flex="1 1 120px">
        <Card
          size="small"
          className={`kpi-card ${estadosActivos.includes('inactivo') ? 'activa' : ''}`}
          style={estilo(COLOR_INACTIVO)}
          onClick={() => onToggleEstado('inactivo')}
        >
          <Statistic
            title={
              <>
                <ClockCircleOutlined style={{ color: COLOR_INACTIVO }} /> INACTIVOS
              </>
            }
            value={resumen.inactivos}
            valueStyle={{ color: resumen.inactivos ? COLOR_INACTIVO : undefined }}
          />
        </Card>
      </Col>
      {enUso(resumen.por_tipo).map((c) => (
        <Col key={c.id} xs={12} sm={8} flex="1 1 120px">
          <Card
            size="small"
            className={`kpi-card ${estadosActivos.includes(String(c.id)) ? 'activa' : ''}`}
            style={estilo(c.color)}
            onClick={() => onToggleEstado(String(c.id))}
          >
            <Statistic
              title={
                <>
                  <Punto color={c.color} /> {c.nombre}
                </>
              }
              value={c.cantidad}
              valueStyle={{ color: c.cantidad ? c.color : undefined }}
            />
          </Card>
        </Col>
      ))}
    </Row>
  );
}
