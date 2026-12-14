import { lazy } from 'react';
import { GlobalOutlined } from '@ant-design/icons';
import type { AppModule } from '../types';

const PERMISO = 'conectividad.view_estadositio';

/** Mapa de conectividad: estado (ping) de los servicios de internet e historial de cortes. */
const conectividad: AppModule = {
  key: 'conectividad',
  orden: 48,
  menu: [{ key: 'conectividad', label: 'Mapa de conectividad', icon: <GlobalOutlined />, path: '/conectividad', permiso: PERMISO }],
  routes: [{ path: '/conectividad', component: lazy(() => import('./pages/MapaPage')), permiso: PERMISO }],
};

export default conectividad;
