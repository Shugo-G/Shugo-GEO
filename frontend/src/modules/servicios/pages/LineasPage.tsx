import { AutoComplete, Select } from 'antd';
import { useState } from 'react';
import CrudPage from '@/core/components/CrudPage';
import { lineasApi, proveedoresApi, tiposSimApi, usePlanesLinea, estadosLineaApi, type LineaMovil } from '@/shared/api/servicios';
import { CatalogoSelect, EstadoFiltro, EstadoTag, paramsEstado, type FiltroEstado } from '../components';

/** Plan: texto libre, con sugerencias de los planes ya cargados. */
function PlanInput(props: { value?: string; onChange?: (v: string) => void }) {
  const { data: planes = [] } = usePlanesLinea();
  return (
    <AutoComplete
      {...props}
      options={planes.map((p) => ({ value: p }))}
      filterOption={(texto, opcion) => String(opcion?.value ?? '').toLowerCase().includes(texto.toLowerCase())}
      placeholder="Por ejemplo: Abono 10 GB"
      maxLength={120}
    />
  );
}

export default function LineasPage() {
  const [filtro, setFiltro] = useState<{ proveedor?: number; estado?: FiltroEstado; plan?: string }>({});
  const { data: planes = [] } = usePlanesLinea();
  return (
    <CrudPage<LineaMovil>
      titulo="Líneas móviles"
      recurso={lineasApi}
      permiso="servicios.lineamovil"
      params={{ ...filtro, ...paramsEstado(filtro.estado), ordering: 'numero' }}
      anchoModal={680}
      textoTotal={(n) => `${n} ${n === 1 ? 'línea móvil' : 'líneas móviles'}`}
      filtrosExtra={
        <>
          <CatalogoSelect recurso={proveedoresApi} placeholder="Proveedor" allowClear style={{ width: 170 }} value={filtro.proveedor} onChange={(proveedor) => setFiltro((f) => ({ ...f, proveedor }))} />
          <Select
            placeholder="Plan"
            allowClear
            showSearch
            style={{ width: 170 }}
            value={filtro.plan}
            onChange={(plan) => setFiltro((f) => ({ ...f, plan }))}
            options={planes.map((p) => ({ value: p, label: p }))}
          />
          <EstadoFiltro style={{ width: 230 }} value={filtro.estado} onChange={(estado) => setFiltro((f) => ({ ...f, estado }))} />
        </>
      }
      campos={[
        { nombre: 'numero', etiqueta: 'Número de línea', tipo: 'texto', requerido: true, orden: 'numero' },
        { nombre: 'numero_sim', etiqueta: 'Número de SIM', tipo: 'texto' },
        {
          nombre: 'tipo_sim',
          etiqueta: 'SIM',
          tipo: 'select',
          componente: <CatalogoSelect recurso={tiposSimApi} placeholder="Físico, virtual..." allowClear />,
          renderTabla: (_, f) => f.tipo_sim_nombre ?? '—',
          orden: 'tipo_sim__nombre',
        },
        {
          nombre: 'plan',
          etiqueta: 'Plan',
          tipo: 'texto',
          componente: <PlanInput />,
          ayuda: 'Tipo de plan de la línea.',
          orden: 'plan',
          renderTabla: (v) => (v as string) || '—',
        },
        {
          nombre: 'proveedor',
          etiqueta: 'Proveedor',
          tipo: 'select',
          requerido: true,
          componente: <CatalogoSelect recurso={proveedoresApi} />,
          renderTabla: (_, f) => f.proveedor_nombre,
          orden: 'proveedor__nombre',
        },
        {
          nombre: 'estado',
          etiqueta: 'Estado de la línea',
          tipo: 'select',
          requerido: true,
          componente: <CatalogoSelect recurso={estadosLineaApi} />,
          renderTabla: (_, f) => <EstadoTag nombre={f.estado_nombre} id={f.estado} />,
          orden: 'estado__nombre',
        },
        { nombre: 'responsable', etiqueta: 'Responsable', tipo: 'texto', orden: 'responsable' },
        { nombre: 'area', etiqueta: 'Área', tipo: 'texto', orden: 'area' },
        { nombre: 'secretaria', etiqueta: 'Secretaría', tipo: 'texto', orden: 'secretaria' },
        { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'textarea' },
      ]}
    />
  );
}
