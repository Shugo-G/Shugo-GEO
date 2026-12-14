import { useMemo, useState } from 'react';
import { Empty, Input, List, Segmented, Select, Spin, Tabs, Tag, Tooltip, Typography } from 'antd';
import { EnvironmentOutlined, SearchOutlined } from '@ant-design/icons';
import { fmtFechaHora } from '@/core/utils/format';
import { COLORES, ETIQUETAS, fmtDuracion, useCortes, type EstadoConexion, type Sitio } from '../api';
import { fmtHace } from '../tiempo';

export type Pestania = 'sitios' | 'historial';

interface Props {
  sitios: Sitio[];
  pestania: Pestania;
  onPestania: (p: Pestania) => void;
  /** Sitio elegido para el historial (undefined = todos). */
  servicio?: number;
  onServicio: (id?: number) => void;
  onEnfocar: (id: number) => void;
}

const Punto = ({ estado }: { estado: EstadoConexion }) => <span className="conect-punto" style={{ background: COLORES[estado] }} />;

function ListaSitios({ sitios, onEnfocar, onHistorial }: { sitios: Sitio[]; onEnfocar: (id: number) => void; onHistorial: (id: number) => void }) {
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<EstadoConexion | 'TODOS'>('TODOS');
  const filtrados = useMemo(() => {
    const t = texto.trim().toLowerCase();
    return sitios
      .filter((s) => estado === 'TODOS' || s.estado === estado)
      .filter((s) => !t || `${s.sitio} ${s.ip} ${s.proveedor} ${s.direccion}`.toLowerCase().includes(t))
      .sort((a, b) => Number(b.estado === 'SIN_CONEXION') - Number(a.estado === 'SIN_CONEXION') || a.sitio.localeCompare(b.sitio));
  }, [sitios, texto, estado]);

  return (
    <div className="conect-panel-cuerpo">
      <Input allowClear prefix={<SearchOutlined />} placeholder="Buscar sitio, IP, proveedor…" value={texto} onChange={(e) => setTexto(e.target.value)} />
      <Segmented
        size="small"
        block
        value={estado}
        onChange={(v) => setEstado(v as EstadoConexion | 'TODOS')}
        options={[
          { label: 'Todos', value: 'TODOS' },
          { label: <Punto estado="CON_CONEXION" />, value: 'CON_CONEXION', title: ETIQUETAS.CON_CONEXION },
          { label: <Punto estado="SIN_CONEXION" />, value: 'SIN_CONEXION', title: ETIQUETAS.SIN_CONEXION },
          { label: <Punto estado="SIN_IP" />, value: 'SIN_IP', title: ETIQUETAS.SIN_IP },
        ]}
      />
      <List
        className="conect-panel-lista"
        size="small"
        dataSource={filtrados}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Sin sitios" /> }}
        renderItem={(s) => {
          const conUbicacion = s.latitud != null;
          return (
            <List.Item
              className="conect-sitio"
              onClick={() => (conUbicacion ? onEnfocar(s.id) : s.ip && onHistorial(s.id))}
              actions={
                s.ip
                  ? [
                      <Typography.Link key="h" onClick={(e) => (e.stopPropagation(), onHistorial(s.id))}>
                        Historial
                      </Typography.Link>,
                    ]
                  : undefined
              }
            >
              <div className="conect-sitio-datos">
                <div className="conect-sitio-nombre">
                  <Punto estado={s.estado} />
                  <span>{s.sitio}</span>
                  {!conUbicacion && (
                    <Tooltip title="Sin coordenadas: no aparece en el mapa">
                      <EnvironmentOutlined className="conect-sin-ubicacion" />
                    </Tooltip>
                  )}
                </div>
                <Typography.Text type="secondary" className="conect-sitio-detalle">
                  {s.ip || 'Sin IP pública'}
                  {s.estado === 'SIN_CONEXION' && s.desde && ` · caído ${fmtHace(s.desde)}`}
                  {s.estado === 'CON_CONEXION' && s.latencia_ms != null && ` · ${s.latencia_ms} ms`}
                  {s.disponibilidad != null && ` · ${s.disponibilidad} %`}
                </Typography.Text>
              </div>
            </List.Item>
          );
        }}
      />
    </div>
  );
}

function Historial({ sitios, servicio, onServicio, onEnfocar }: Pick<Props, 'sitios' | 'servicio' | 'onServicio' | 'onEnfocar'>) {
  const [dias, setDias] = useState(30);
  const { data: cortes = [], isFetching } = useCortes({ servicio, dias });
  const conUbicacion = useMemo(() => new Set(sitios.filter((s) => s.latitud != null).map((s) => s.id)), [sitios]);
  const totalCaido = cortes.reduce((suma, c) => suma + c.duracion_segundos, 0);

  return (
    <div className="conect-panel-cuerpo">
      <Select
        allowClear
        showSearch
        optionFilterProp="label"
        placeholder="Todos los sitios"
        value={servicio}
        onChange={(v) => onServicio(v)}
        options={sitios.filter((s) => s.ip).map((s) => ({ value: s.id, label: s.sitio }))}
      />
      <Segmented
        size="small"
        block
        value={dias}
        onChange={(v) => setDias(Number(v))}
        options={[
          { label: '7 días', value: 7 },
          { label: '30 días', value: 30 },
          { label: '90 días', value: 90 },
        ]}
      />
      {cortes.length > 0 && (
        <Typography.Text type="secondary" className="conect-historial-resumen">
          {`${cortes.length} ${cortes.length === 1 ? 'corte' : 'cortes'} · ${fmtDuracion(totalCaido)} sin conexión en total`}
        </Typography.Text>
      )}
      <Spin spinning={isFetching && cortes.length === 0}>
        <List
          className="conect-panel-lista"
          size="small"
          dataSource={cortes}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Sin cortes en el período" /> }}
          renderItem={(c) => (
            <List.Item className="conect-corte">
              <div className="conect-sitio-datos">
                <div className="conect-sitio-nombre">
                  <Punto estado={c.en_curso ? 'SIN_CONEXION' : 'CON_CONEXION'} />
                  {conUbicacion.has(c.servicio) ? <Typography.Link onClick={() => onEnfocar(c.servicio)}>{c.sitio}</Typography.Link> : <span>{c.sitio}</span>}
                  {c.en_curso && (
                    <Tag color="red" bordered={false}>
                      En curso
                    </Tag>
                  )}
                </div>
                <div className="conect-corte-linea">
                  <span className="conect-tenue">Perdió conexión</span> {fmtFechaHora(c.inicio)}
                </div>
                {c.fin && (
                  <div className="conect-corte-linea">
                    <span className="conect-tenue">Volvió</span> {fmtFechaHora(c.fin)}
                  </div>
                )}
                <Typography.Text type="secondary" className="conect-sitio-detalle">
                  {c.en_curso ? 'Lleva' : 'Duró'} {fmtDuracion(c.duracion_segundos)} · {c.ip}
                </Typography.Text>
              </div>
            </List.Item>
          )}
        />
      </Spin>
    </div>
  );
}

export default function PanelLateral({ sitios, pestania, onPestania, servicio, onServicio, onEnfocar }: Props) {
  return (
    <Tabs
      className="conect-panel-tabs"
      activeKey={pestania}
      onChange={(k) => onPestania(k as Pestania)}
      items={[
        {
          key: 'sitios',
          label: `Sitios (${sitios.length})`,
          children: (
            <ListaSitios
              sitios={sitios}
              onEnfocar={onEnfocar}
              onHistorial={(id) => {
                onServicio(id);
                onPestania('historial');
              }}
            />
          ),
        },
        { key: 'historial', label: 'Historial de cortes', children: <Historial sitios={sitios} servicio={servicio} onServicio={onServicio} onEnfocar={onEnfocar} /> },
      ]}
    />
  );
}
