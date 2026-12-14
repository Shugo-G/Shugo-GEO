import { useRef, useState } from 'react';
import { Alert, Button, Space, Tooltip } from 'antd';
import { AimOutlined, MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons';
import PageHeader from '@/core/components/PageHeader';
import { COLORES, ETIQUETAS, useEstadoMapa, type EstadoConexion } from '../api';
import Mapa, { type MapaHandle } from '../components/Mapa';
import PanelLateral, { type Pestania } from '../components/PanelLateral';
import { fmtHace } from '../tiempo';
import '../conectividad.css';

const ESTADOS: EstadoConexion[] = ['CON_CONEXION', 'SIN_CONEXION', 'SIN_IP', 'PENDIENTE'];

export default function MapaPage() {
  const { data, isError } = useEstadoMapa();
  const mapa = useRef<MapaHandle>(null);
  const [panelAbierto, setPanelAbierto] = useState(true);
  const [pestania, setPestania] = useState<Pestania>('sitios');
  const [servicio, setServicio] = useState<number>();
  const sitios = data?.sitios ?? [];

  const verHistorial = (id: number) => {
    setServicio(id);
    setPestania('historial');
    setPanelAbierto(true);
  };

  return (
    <div className="conect-pagina">
      <PageHeader
        titulo="Mapa de conectividad"
        subtitulo={
          data?.ultimo_chequeo
            ? `Último chequeo ${fmtHace(data.ultimo_chequeo)} · se chequea cada ${data.intervalo} s`
            : 'Estado de los servicios de internet según su IP pública'
        }
        acciones={
          <>
            <Space size={4} wrap>
              {ESTADOS.filter((e) => e !== 'PENDIENTE' || data?.resumen.PENDIENTE).map((e) => (
                <span key={e} className="conect-resumen">
                  <span className="conect-punto" style={{ background: COLORES[e] }} />
                  {ETIQUETAS[e]} <b>{data?.resumen[e] ?? 0}</b>
                </span>
              ))}
            </Space>
            <Tooltip title="Ver toda la ciudad">
              <Button icon={<AimOutlined />} onClick={() => mapa.current?.restablecer()} />
            </Tooltip>
            <Button icon={panelAbierto ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />} onClick={() => setPanelAbierto((a) => !a)}>
              {panelAbierto ? 'Ocultar panel' : 'Sitios e historial'}
            </Button>
          </>
        }
      />
      {data?.monitor_detenido && (
        <Alert
          type="warning"
          showIcon
          className="conect-aviso"
          message="El monitor de conectividad no está chequeando"
          description={
            data.ultimo_chequeo
              ? `El último chequeo fue ${fmtHace(data.ultimo_chequeo)}: los estados pueden estar desactualizados. Revisar el servicio "shugo-geo-monitor".`
              : 'Todavía no se hizo ningún chequeo. Revisar que esté corriendo el servicio "shugo-geo-monitor".'
          }
        />
      )}
      {isError && <Alert type="error" showIcon className="conect-aviso" message="No se pudo obtener el estado de los sitios." />}
      <div className="conect-cuerpo">
        <Mapa ref={mapa} sitios={sitios} onVerHistorial={verHistorial} />
        {panelAbierto && (
          <aside className="conect-panel">
            <PanelLateral
              sitios={sitios}
              pestania={pestania}
              onPestania={setPestania}
              servicio={servicio}
              onServicio={setServicio}
              onEnfocar={(id) => mapa.current?.enfocar(id)}
            />
          </aside>
        )}
      </div>
    </div>
  );
}
