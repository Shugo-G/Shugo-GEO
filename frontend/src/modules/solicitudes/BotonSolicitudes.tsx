import { useEffect, useState } from 'react';
import { Badge, Button, Drawer, Segmented, Tabs, Tooltip } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import { useAuth } from '@/core/auth/AuthContext';
import ListaSolicitudes from './ListaSolicitudes';
import NuevaSolicitud from './NuevaSolicitud';
import { useAccionesSolicitud, useResumen, useSolicitudes } from './api';

type Pestania = 'recibidas' | 'nueva' | 'mias';

/**
 * Ícono de solicitudes del encabezado. El aviso cuenta las pendientes (para quienes
 * registran licencias) y las propias que cambiaron de estado y todavía no se vieron.
 */
export default function BotonSolicitudes() {
  const { usuario, tienePermiso } = useAuth();
  const habilitado = tienePermiso('solicitudes.add_solicitudlicencia') || tienePermiso('novedades.add_novedad');
  const { data: resumen } = useResumen(habilitado);
  const [abierto, setAbierto] = useState(false);
  const [pestania, setPestania] = useState<Pestania>('nueva');
  const [soloPendientes, setSoloPendientes] = useState(true);
  const { data: solicitudes = [] } = useSolicitudes(abierto);
  const { marcarVistas } = useAccionesSolicitud();

  const actualizadas = resumen?.actualizadas ?? 0;
  // Al ver las propias, el aviso de cambios se da por leído.
  useEffect(() => {
    if (abierto && pestania === 'mias' && actualizadas > 0) void marcarVistas();
  }, [abierto, pestania, actualizadas]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!habilitado || !resumen) return null;

  const abrir = () => {
    setPestania(
      resumen.puede_resolver && resumen.pendientes > 0
        ? 'recibidas'
        : actualizadas > 0 || !resumen.puede_solicitar
          ? resumen.puede_solicitar
            ? 'mias'
            : 'recibidas'
          : 'nueva',
    );
    setAbierto(true);
  };

  const propias = solicitudes.filter((s) => s.solicitante === usuario?.id);
  const recibidas = soloPendientes ? solicitudes.filter((s) => s.estado === 'PENDIENTE') : solicitudes;

  const pestanias = [
    ...(resumen.puede_resolver
      ? [
          {
            key: 'recibidas',
            label: (
              <Badge count={resumen.pendientes} size="small" offset={[8, -2]}>
                Recibidas
              </Badge>
            ),
            children: (
              <>
                <Segmented
                  size="small"
                  style={{ marginBottom: 12 }}
                  value={soloPendientes ? 'pendientes' : 'todas'}
                  onChange={(v) => setSoloPendientes(v === 'pendientes')}
                  options={[
                    { value: 'pendientes', label: 'Pendientes' },
                    { value: 'todas', label: 'Todas' },
                  ]}
                />
                <ListaSolicitudes
                  solicitudes={recibidas}
                  resolver
                  vacio={soloPendientes ? 'No hay solicitudes pendientes' : 'Todavía no hay solicitudes'}
                />
              </>
            ),
          },
        ]
      : []),
    ...(resumen.puede_solicitar
      ? [
          { key: 'nueva', label: 'Nueva solicitud', children: <NuevaSolicitud onCreada={() => setPestania('mias')} /> },
          {
            key: 'mias',
            label: (
              <Badge count={actualizadas} size="small" offset={[8, -2]}>
                Mis solicitudes
              </Badge>
            ),
            children: <ListaSolicitudes solicitudes={propias} propias vacio="Todavía no hizo solicitudes" />,
          },
        ]
      : []),
  ];

  return (
    <>
      <Tooltip title="Solicitudes de licencia">
        <Badge count={resumen.total} size="small" offset={[-4, 4]}>
          <Button type="text" shape="circle" icon={<InboxOutlined style={{ fontSize: 18 }} />} onClick={abrir} aria-label="Solicitudes" />
        </Badge>
      </Tooltip>
      <Drawer title="Solicitudes de licencia" open={abierto} onClose={() => setAbierto(false)} width={520} destroyOnHidden>
        <Tabs activeKey={pestania} onChange={(k) => setPestania(k as Pestania)} items={pestanias} />
      </Drawer>
    </>
  );
}
