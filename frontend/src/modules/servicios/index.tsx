import { lazy } from 'react';
import { WifiOutlined } from '@ant-design/icons';
import type { AppModule } from '../types';

const LINEAS = 'servicios.view_lineamovil';
const INTERNET = 'servicios.view_serviciointernet';
const TERCERIZADOS = 'servicios.view_tercerizado';

/** Servicios contratados: líneas móviles, internet y tercerizados. */
const servicios: AppModule = {
  key: 'servicios',
  orden: 47,
  menu: [
    {
      key: 'servicios',
      label: 'Servicios',
      icon: <WifiOutlined />,
      children: [
        { key: 'servicios-lineas', label: 'Líneas móviles', path: '/servicios/lineas', permiso: LINEAS },
        { key: 'servicios-internet', label: 'Internet', path: '/servicios/internet', permiso: INTERNET },
        { key: 'servicios-tercerizados', label: 'Tercerizados', path: '/servicios/tercerizados', permiso: TERCERIZADOS },
      ],
    },
  ],
  routes: [
    { path: '/servicios/lineas', component: lazy(() => import('./pages/LineasPage')), permiso: LINEAS },
    { path: '/servicios/internet', component: lazy(() => import('./pages/InternetPage')), permiso: INTERNET },
    { path: '/servicios/tercerizados', component: lazy(() => import('./pages/TercerizadosPage')), permiso: TERCERIZADOS },
  ],
};

export default servicios;
