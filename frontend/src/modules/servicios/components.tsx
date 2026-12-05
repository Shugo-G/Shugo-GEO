import { Button, Modal, Select, Space, Tag, Tooltip, Typography } from 'antd';
import { EnvironmentOutlined } from '@ant-design/icons';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { Catalogo, Params } from '@/core/api/types';
import { estadosLineaApi } from '@/shared/api/servicios';

type Recurso = { useTodos: (params?: Params) => { data?: Catalogo[] } };

interface PropsSelect {
  placeholder?: string;
  value?: number;
  onChange?: (v: number) => void;
  allowClear?: boolean;
  style?: CSSProperties;
}

/** Select de un catálogo de servicios (proveedor, tipo de SIM, estado). */
export function CatalogoSelect({ recurso, ...props }: PropsSelect & { recurso: Recurso }) {
  const { data = [] } = recurso.useTodos({ activo: true });
  return <Select showSearch optionFilterProp="label" options={data.map((c) => ({ value: c.id, label: c.nombre }))} {...props} />;
}

/** Valor del filtro de estado que muestra todos, incluidos los dados de baja. */
export const TODOS_LOS_ESTADOS = 'todos';
export type FiltroEstado = number | typeof TODOS_LOS_ESTADOS | undefined;

/** Parámetros de la API según el filtro de estado (sin filtro: se ocultan los dados de baja). */
export const paramsEstado = (estado: FiltroEstado) =>
  estado === TODOS_LOS_ESTADOS ? { estado: undefined, incluir_ocultas: 'true' } : { estado };

/**
 * Filtro de estado. Sin elegir nada no se muestran los que "se ocultan del listado"
 * (Dada de baja); "Todos" los incluye.
 */
export function EstadoFiltro({ value, onChange, style }: { value?: FiltroEstado; onChange?: (v: FiltroEstado) => void; style?: CSSProperties }) {
  const { data = [] } = estadosLineaApi.useTodos();
  return (
    <Select<FiltroEstado>
      showSearch
      allowClear
      placeholder="Estado"
      optionFilterProp="label"
      style={style}
      value={value}
      onChange={onChange}
      options={[
        { value: TODOS_LOS_ESTADOS, label: 'Todos (incluye dados de baja)' },
        ...data.map((e) => ({ value: e.id, label: e.oculta ? `${e.nombre} (oculto)` : e.nombre })),
      ]}
    />
  );
}

/** Etiqueta del estado; los que se ocultan del listado se ven en rojo. */
export function EstadoTag({ nombre, id }: { nombre: string | null; id: number | null }) {
  const { data = [] } = estadosLineaApi.useTodos();
  if (!nombre) return <>—</>;
  const oculta = data.find((e) => e.id === id)?.oculta;
  return (
    <Tooltip title={oculta ? 'No aparece en el listado salvo que se filtre por este estado.' : undefined}>
      <Tag color={oculta ? 'red' : undefined}>{nombre}</Tag>
    </Tooltip>
  );
}

/** "-54.8019, -68.3030" → [lat, lon]; null si no son coordenadas válidas. */
export function parsearCoordenadas(valor: string): [number, number] | null {
  const partes = (valor || '').split(',').map((p) => Number(p.trim()));
  if (partes.length !== 2 || partes.some((n) => Number.isNaN(n))) return null;
  const [lat, lon] = partes;
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
}

/** Botón que abre un mini mapa (OpenStreetMap) con la ubicación del sitio. */
export function BotonMapa({ coordenadas, titulo }: { coordenadas: string; titulo: string }) {
  const [abierto, setAbierto] = useState(false);
  const punto = parsearCoordenadas(coordenadas);
  if (!punto) return null;
  const [lat, lon] = punto;
  const d = 0.004; // margen del recuadro (unas pocas cuadras)
  const mapa = `https://www.openstreetmap.org/export/embed.html?bbox=${lon - d},${lat - d},${lon + d},${lat + d}&layer=mapnik&marker=${lat},${lon}`;
  return (
    <>
      <Tooltip title="Ver ubicación en el mapa">
        <Button type="text" size="small" icon={<EnvironmentOutlined />} onClick={() => setAbierto(true)} />
      </Tooltip>
      <Modal open={abierto} title={`Ubicación · ${titulo}`} footer={null} onCancel={() => setAbierto(false)} width={720} destroyOnHidden>
        <iframe title={`Mapa de ${titulo}`} src={mapa} style={{ width: '100%', height: 420, border: 0, borderRadius: 8 }} loading="lazy" />
        <Space style={{ marginTop: 8, justifyContent: 'space-between', width: '100%' }}>
          <Typography.Text type="secondary">{coordenadas}</Typography.Text>
          <Space>
            <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`} target="_blank" rel="noreferrer">
              Abrir en OpenStreetMap
            </a>
            <a href={`https://www.google.com/maps?q=${lat},${lon}`} target="_blank" rel="noreferrer">
              Abrir en Google Maps
            </a>
          </Space>
        </Space>
      </Modal>
    </>
  );
}
