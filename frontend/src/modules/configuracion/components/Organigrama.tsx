import { createContext, useContext, useLayoutEffect, useRef, type MouseEvent } from 'react';
import { Button, Dropdown, Tag, Tooltip, Typography } from 'antd';
import { CheckCircleFilled, PlusOutlined } from '@ant-design/icons';
import { TIPOS_UNIDAD, type NodoUnidad, type TipoUnidad } from '@/shared/api/catalogos';

/** Personal de una unidad: primero los cargos (con quien lo ocupa) y aparte el resto. */
export interface AgentesDeUnidad {
  conCargo: { id: number; cargo: string; resaltado: boolean; nombre: string }[];
  resto: { id: number; nombre: string }[];
}

/** Qué muestra cada tarjeta (la impresión permite elegirlo). */
export interface OpcionesTarjeta {
  acto: boolean;
  cantidad: boolean;
  /** Agentes de cada unidad (por id de unidad). Sin esto no se listan. */
  agentes?: Map<number, AgentesDeUnidad>;
}

/** Bloque de cargos y, separado, el resto del personal (tarjetas del árbol y lista impresa). */
export function ListaAgentes({ agentes, className = '' }: { agentes?: AgentesDeUnidad; className?: string }) {
  if (!agentes || (!agentes.conCargo.length && !agentes.resto.length)) return null;
  return (
    <div className={`agentes-unidad ${className}`}>
      {agentes.conCargo.map((a) => (
        <div key={a.id} className="agentes-cargo">
          <div className={`agentes-cargo-nombre ${a.resaltado ? 'resaltado' : ''}`}>{a.cargo}</div>
          <div>{a.nombre}</div>
        </div>
      ))}
      {agentes.resto.length > 0 && (
        <div className={`agentes-resto ${agentes.conCargo.length ? 'separado' : ''}`}>
          <div className="agentes-resto-titulo">Personal ({agentes.resto.length})</div>
          {agentes.resto.map((a) => (
            <div key={a.id}>{a.nombre}</div>
          ))}
        </div>
      )}
    </div>
  );
}
const OPCIONES_PANTALLA: OpcionesTarjeta = { acto: true, cantidad: true };
const Opciones = createContext<OpcionesTarjeta>(OPCIONES_PANTALLA);
const Compacto = createContext({ compacto: false, apilar: false });

interface Props {
  arbol: NodoUnidad[];
  opciones?: OpcionesTarjeta;
  /** Sin simetría: las ramas quedan juntas (impresión, para aprovechar la hoja). */
  compacto?: boolean;
  /** Con compacto: las dependientes sin unidades debajo van una debajo de la otra. */
  apilar?: boolean;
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
 * Reparte los hijos en tres grupos: las direcciones hacia las puntas (izquierda y
 * derecha, respetando su orden) y lo que depende directo del padre al medio.
 * Si no hay direcciones, todo va al medio.
 */
function repartirHijos<T extends { nodo: NodoUnidad }>(hijos: T[]): [T[], T[], T[]] {
  const direcciones = hijos.filter((h) => h.nodo.tipo === 'DIRECCION');
  const directas = hijos.filter((h) => h.nodo.tipo !== 'DIRECCION');
  if (!direcciones.length) return [[], hijos, []];
  const mitad = Math.ceil(direcciones.length / 2);
  return [direcciones.slice(0, mitad), directas, direcciones.slice(mitad)];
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
  const opciones = useContext(Opciones);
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
      {opciones.cantidad && (
        <div className="organigrama-detalle">
          <Tooltip title="Agentes en funciones directos / incluyendo sus dependientes">
            <span>
              <b>{nodo.empleados}</b>
              <Typography.Text type="secondary"> / {nodo.empleados_total}</Typography.Text>
            </span>
          </Tooltip>
        </div>
      )}
      {opciones.acto && nodo.creada && (
        <div className="organigrama-acto">
          <CheckCircleFilled style={{ color: '#52c41a' }} /> {nodo.acto_administrativo}
        </div>
      )}
      {!nodo.activo && <Tag style={{ marginTop: 4 }}>Inactiva</Tag>}
      <ListaAgentes agentes={opciones.agentes?.get(nodo.id)} className="en-tarjeta" />
    </div>
  );
}

/**
 * Una unidad y sus dependientes. La Subdirección General va dentro de la tarjeta de la
 * Dirección General y las Subdirecciones dentro de la de su Dirección (apiladas debajo);
 * lo que depende de ellas cuelga junto con lo de la unidad, marcado en violeta.
 */
function Nodo({
  nodo,
  onElegir,
  onAgregar,
  deSubdireccion,
  posicion = '',
}: Omit<Props, 'arbol'> & { nodo: NodoUnidad; deSubdireccion?: boolean; /** "primero" / "ultimo" entre sus hermanos (para los conectores). */ posicion?: string }) {
  const unida = UNIDA_A[nodo.tipo];
  const subdirecciones = unida ? nodo.children.filter((h) => h.tipo === unida) : [];
  const deSub = new Set(subdirecciones.flatMap((s) => s.children.map((h) => h.id)));
  const hijos = [...nodo.children.filter((h) => !subdirecciones.includes(h)), ...subdirecciones.flatMap((s) => s.children)].map((h) => ({
    nodo: h,
    deSub: deSub.has(h.id),
  }));
  const grupos = repartirHijos(hijos);
  // Compacto: si ninguna de las dependientes tiene unidades debajo (p. ej. divisiones), van una
  // debajo de la otra, colgadas de una línea al costado, en vez de en fila.
  const { compacto, apilar: apilarHojas } = useContext(Compacto);
  const apilar = compacto && apilarHojas && hijos.length > 1 && hijos.every(({ nodo: h }) => h.children.length === 0);
  const enOrden = grupos.flat();
  const posicionDe = (id: number) =>
    [id === enOrden[0]?.nodo.id && 'primero', id === enOrden[enOrden.length - 1]?.nodo.id && 'ultimo'].filter(Boolean).join(' ');
  return (
    <div className={`org-rama ${posicion}`}>
      <div className={`organigrama-pila ${deSubdireccion ? 'de-subdireccion' : ''}`}>
        <Tarjeta nodo={nodo} onElegir={onElegir} onAgregar={onAgregar} />
        {subdirecciones.map((s) => (
          <Tarjeta key={s.id} nodo={s} onElegir={onElegir} onAgregar={onAgregar} unida />
        ))}
      </div>
      {apilar && (
        <div className="org-hijos apilados">
          <div className="org-pila">
            {hijos.map(({ nodo: h, deSub }) => (
              <Nodo key={h.id} nodo={h} onElegir={onElegir} onAgregar={onAgregar} deSubdireccion={deSub} />
            ))}
          </div>
        </div>
      )}
      {hijos.length > 0 && !apilar && (
        <div className="org-hijos">
          {grupos.map((grupo, i) => (
            <div key={i} className={`org-grupo ${['izquierda', 'centro', 'derecha'][i]}`}>
              {grupo.map(({ nodo: h, deSub }) => (
                <Nodo
                  key={h.id}
                  nodo={h}
                  onElegir={onElegir}
                  onAgregar={onAgregar}
                  deSubdireccion={deSub}
                  posicion={posicionDe(h.id)}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Estructura organizativa dibujada como organigrama (árbol de arriba hacia abajo). */
export default function Organigrama({ arbol, onElegir, onAgregar, opciones = OPCIONES_PANTALLA, compacto = false, apilar = false }: Props) {
  // Si el árbol es más ancho que la pantalla, arranca centrado en la Dirección General.
  const contenedor = useRef<HTMLDivElement>(null);
  const hayDatos = arbol.length > 0;
  useLayoutEffect(() => {
    const el = contenedor.current;
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [hayDatos]);
  return (
    <Opciones.Provider value={opciones}>
      <Compacto.Provider value={{ compacto, apilar }}>
        <div className={`organigrama ${compacto ? 'compacto' : ''}`} ref={contenedor}>
          <div className="organigrama-raices">
            {arbol.map((raiz) => (
              <Nodo key={raiz.id} nodo={raiz} onElegir={onElegir} onAgregar={onAgregar} />
            ))}
          </div>
        </div>
      </Compacto.Provider>
    </Opciones.Provider>
  );
}
