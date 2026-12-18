import { useState } from 'react';
import { Select, Switch } from 'antd';
import CrudPage from '@/core/components/CrudPage';
import { estadosLineaApi, internetApi, proveedoresApi, type ServicioInternet } from '@/shared/api/servicios';
import { BotonMapa, CatalogoSelect, EstadoFiltro, EstadoTag, paramsEstado, type FiltroEstado } from '../components';

export default function InternetPage() {
  const [filtro, setFiltro] = useState<{ proveedor?: number; estado?: FiltroEstado; convenio?: boolean }>({});
  return (
    <CrudPage<ServicioInternet>
      titulo="Internet"
      recurso={internetApi}
      permiso="servicios.serviciointernet"
      params={{ ...filtro, ...paramsEstado(filtro.estado), ordering: 'sitio' }}
      anchoModal={640}
      textoTotal={(n) => `${n} ${n === 1 ? 'sitio' : 'sitios'}`}
      accionesFila={(s) => <BotonMapa coordenadas={s.coordenadas} titulo={s.sitio} />}
      filtrosExtra={
        <>
          <CatalogoSelect recurso={proveedoresApi} placeholder="Proveedor" allowClear style={{ width: 170 }} value={filtro.proveedor} onChange={(proveedor) => setFiltro((f) => ({ ...f, proveedor }))} />
          <EstadoFiltro style={{ width: 230 }} value={filtro.estado} onChange={(estado) => setFiltro((f) => ({ ...f, estado }))} />
          <Select
            placeholder="Convenio"
            allowClear
            style={{ width: 130 }}
            value={filtro.convenio}
            onChange={(convenio?: boolean) => setFiltro((f) => ({ ...f, convenio }))}
            options={[
              { value: true, label: 'Con convenio' },
              { value: false, label: 'Sin convenio' },
            ]}
          />
        </>
      }
      campos={[
        { nombre: 'sitio', etiqueta: 'Sitio', tipo: 'texto', requerido: true, orden: 'sitio' },
        { nombre: 'direccion', etiqueta: 'Dirección', tipo: 'texto', orden: 'direccion' },
        {
          nombre: 'proveedor',
          etiqueta: 'Proveedor',
          tipo: 'select',
          requerido: true,
          componente: <CatalogoSelect recurso={proveedoresApi} />,
          renderTabla: (_, s) => s.proveedor_nombre,
          orden: 'proveedor__nombre',
        },
        {
          nombre: 'estado',
          etiqueta: 'Estado',
          tipo: 'select',
          requerido: true,
          componente: <CatalogoSelect recurso={estadosLineaApi} />,
          renderTabla: (_, s) => <EstadoTag nombre={s.estado_nombre} id={s.estado} />,
          orden: 'estado__nombre',
        },
        { nombre: 'numero_cliente', etiqueta: 'Número de cliente', tipo: 'texto', orden: 'numero_cliente' },
        { nombre: 'numero_fsan', etiqueta: 'Número de FSAN', tipo: 'texto', orden: 'numero_fsan' },
        { nombre: 'velocidad', etiqueta: 'Velocidad de internet', tipo: 'texto', ayuda: 'Por ejemplo: 300 Mbps.', orden: 'velocidad' },
        { nombre: 'ip_publica', etiqueta: 'IP pública', tipo: 'texto', orden: 'ip_publica' },
        {
          nombre: 'convenio',
          etiqueta: 'Convenio',
          tipo: 'switch',
          valorInicial: false,
          componente: <Switch checkedChildren="Sí" unCheckedChildren="No" />,
          orden: 'convenio',
        },
        {
          nombre: 'coordenadas',
          etiqueta: 'Coordenadas',
          tipo: 'texto',
          ayuda: 'Latitud, longitud. Por ejemplo: -54.8019, -68.3030 (desde Google Maps: clic derecho sobre el lugar).',
          renderTabla: (v) => (v as string) || '—',
        },
        { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'textarea' },
      ]}
    />
  );
}
