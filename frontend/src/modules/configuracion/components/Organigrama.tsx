import type { MouseEvent } from 'react';
import { Button, Dropdown, Tag, Tooltip, Typography } from 'antd';
import { CheckCircleFilled, PlusOutlined } from '@ant-design/icons';
import { TIPOS_UNIDAD, type NodoUnidad, type TipoUnidad } from '@/shared/api/catalogos';

interface Props {
  arbol: NodoUnidad[];
  /** Clic en una unidad (p. ej. para editarla). */
  onElegir?: (nodo: NodoUnidad) => void;
  /** Botón "+" de cada unidad: agregar una dependiente del tipo elegido. Sin esto, no se muestra. */
  onAgregar?: (padre: NodoUnidad, tipo: TipoUnidad) => void;
}

const COLORES: Record<TipoUnidad, string> = {
  DIRECCION_GENERAL: '#1f4e79',
  SUBDIRECCION_GENERAL: '#722ed1',
  DIRECCION: '#1677ff',
  SUBDIRECCION: '#722ed1',
  DEPARTAMENTO: '#13c2c2',
  DIVISION: '#faad14',
};

/** Subdirección que va dentro de la misma tarjeta de la unidad (apilada debajo). */
const UNIDA_A: Partial<Record<TipoUnidad, TipoUnidad>> = {
  DIRECCION_GENERAL: 'SUBDIRECCION_GENERAL',
  DIRECCION: 'SUBDIRECCION',
};

/** Tipo de dependiente más habitual de cada nivel: va primero en el menú del "+". */
const HIJO_HABITUAL: Partial<Record<TipoUnidad, TipoUnidad>> = {
  DIRECCION_GENERAL: 'DIRECCION',
  SUBDIRECCION_GENERAL: 'DIRECCION',
  DIRECCION: 'DEPARTAMENTO',
  SUBDIRECCION: 'DEPARTAMENTO',
};

const nivel = (tipo: TipoUnidad) => TIPOS_UNIDAD.findIndex((t) => t.value === tipo);

/** Tipos que pueden depender de una unidad (los de menor nivel), con el más habitual primero. */
function tiposHijos(tipo: TipoUnidad) {
  const menores = TIPOS_UNIDAD.filter((t) => nivel(t.value) > nivel(tipo));
  const habitual = HIJO_HABITUAL[tipo];
  return [...menores.filter((t) => t.value === habitual), ...menores.filter((t) => t.value !== habitual)];
}

/** "DIRECCIÓN DE SISTEMAS" → ["DIRECCIÓN", "DE SISTEMAS"]: el nombre se parte antes del primer "de". */
function enDosRenglones(nombre: string): [string, string?] {
  const partes = nombre.trim().match(/^(.+?)\s+(de\s.+)$/i);
  return partes ? [partes[1], partes[2]] : [nombre];
}

/**
 * Las unidades que dependen directo del padre (sin ser direcciones) van al medio
 * y las direcciones se reparten hacia las puntas, respetando su orden.
 */
function ordenarHijos(hijos: NodoUnidad[]): NodoUnidad[] {
  const direcciones = hijos.filter((h) => h.tipo === 'DIRECCION');
  const directas = hijos.filter((h) => h.tipo !== 'DIRECCION');
  if (!direcciones.length || !directas.length) return hijos;
  const mitad = Math.ceil(direcciones.length / 2);
  return [...direcciones.slice(0, mitad), ...directas, ...direcciones.slice(mitad)];
}

/** Botón "+": con un solo tipo posible agrega directo; con varios, se elige en un menú. */
function BotonAgregar({ nodo, onAgregar }: { nodo: NodoUnidad; onAgregar: NonNullable<Props['onAgregar']> }) {
  const tipos = tiposHijos(nodo.tipo);
  if (!tipos.length) return null;
  const detener = (e: MouseEvent) => e.stopPropagation();
  const boton = (
    <Button
      className="organigrama-agregar"
      size="small"
      shape="circle"
      icon={<PlusOutlined />}
      onClick={(e) => {
        // Con varios tipos el clic sigue hasta el menú (que lo frena antes de llegar a la tarjeta).
        if (tipos.length > 1) return;
        detener(e);
        onAgregar(nodo, tipos[0].value);
      }}
    />
  );
  if (tipos.length === 1) return <Tooltip title={`Agregar ${tipos[0].label.toLowerCase()} dependiente`}>{boton}</Tooltip>;
  return (
    <Dropdown
      trigger={['click']}
      menu={{
        items: tipos.map((t) => ({ key: t.value, label: `Agregar ${t.label.toLowerCase()}` })),
        onClick: ({ key, domEvent }) => {
          domEvent.stopPropagation();
          onAgregar(nodo, key as TipoUnidad);
        },
      }}
    >
      <span onClick={detener}>
        <Tooltip title="Agregar unidad dependiente">{boton}</Tooltip>
      </span>
    </Dropdown>
  );
}

/** Tarjeta de una unidad (nombre en dos renglones, agentes, acto administrativo). */
function Tarjeta({ nodo, onElegir, onAgregar, unida }: Omit<Props, 'arbol'> & { nodo: NodoUnidad; unida?: boolean }) {
  const [renglon1, renglon2] = enDosRenglones(nodo.nombre);
  return (
    <div
      className={`organigrama-nodo ${unida ? 'unida' : ''} ${nodo.activo ? '' : 'inactiva'} ${onElegir ? 'elegible' : ''}`}
      style={{ borderTopColor: COLORES[nodo.tipo] }}
      onClick={() => onElegir?.(nodo)}
      role={onElegir ? 'button' : undefined}
      tabIndex={onElegir ? 0 : undefined}
      onKeyDown={(e) => e.key === 'Enter' && onElegir?.(nodo)}
    >
      {onAgregar && <BotonAgregar nodo={nodo} onAgregar={onAgregar} />}
      <Typography.Text strong className="organigrama-nombre">
        {renglon1}
        {renglon2 && (
          <>
            <br />
            {renglon2}
          </>
        )}
      </Typography.Text>
      <div className="organigrama-detalle">
        <Tooltip title="Agentes en funciones directos / incluyendo sus dependientes">
          <span>
            <b>{nodo.empleados}</b>
            <Typography.Text type="secondary"> / {nodo.empleados_total}</Typography.Text>
          </span>
        </Tooltip>
      </div>
      {nodo.creada && (
        <div className="organigrama-acto">
          <CheckCircleFilled style={{ color: '#52c41a' }} /> {nodo.acto_administrativo}
        </div>
      )}
      {!nodo.activo && <Tag style={{ marginTop: 4 }}>Inactiva</Tag>}
    </div>
  );
}

/**
 * Una unidad y sus dependientes. La Subdirección General va dentro de la tarjeta de la
 * Dirección General y las Subdirecciones dentro de la de su Dirección (apiladas debajo);
 * lo que depende de ellas cuelga junto con lo de la unidad, marcado en violeta.
 */
function Nodo({ nodo, onElegir, onAgregar, deSubdireccion }: Omit<Props, 'arbol'> & { nodo: NodoUnidad; deSubdireccion?: boolean }) {
  const unida = UNIDA_A[nodo.tipo];
  const subdirecciones = unida ? nodo.children.filter((h) => h.tipo === unida) : [];
  const deSub = new Set(subdirecciones.flatMap((s) => s.children.map((h) => h.id)));
  const hijos = ordenarHijos([
    ...nodo.children.filter((h) => !subdirecciones.includes(h)),
    ...subdirecciones.flatMap((s) => s.children),
  ]).map((h) => ({ nodo: h, deSub: deSub.has(h.id) }));
  return (
    <li>
      <div className={`organigrama-pila ${deSubdireccion ? 'de-subdireccion' : ''}`}>
        <Tarjeta nodo={nodo} onElegir={onElegir} onAgregar={onAgregar} />
        {subdirecciones.map((s) => (
          <Tarjeta key={s.id} nodo={s} onElegir={onElegir} onAgregar={onAgregar} unida />
        ))}
      </div>
      {hijos.length > 0 && (
        <ul>
          {hijos.map(({ nodo: h, deSub }) => (
            <Nodo key={h.id} nodo={h} onElegir={onElegir} onAgregar={onAgregar} deSubdireccion={deSub} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Estructura organizativa dibujada como organigrama (árbol de arriba hacia abajo). */
export default function Organigrama({ arbol, onElegir, onAgregar }: Props) {
  return (
    <div className="organigrama">
      <ul>
        {arbol.map((raiz) => (
          <Nodo key={raiz.id} nodo={raiz} onElegir={onElegir} onAgregar={onAgregar} />
        ))}
      </ul>
    </div>
  );
}
