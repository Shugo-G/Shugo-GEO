import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Checkbox, Modal, Segmented, Space, Spin, Typography } from 'antd';
import { ApartmentOutlined, PrinterOutlined, UnorderedListOutlined } from '@ant-design/icons';
import { useInfoSistema } from '@/core/auth/LoginPage';
import { cargosApi, type NodoUnidad } from '@/shared/api/catalogos';
import { empleadosApi } from '@/shared/api/empleados';
import { UnidadSelect } from '@/shared/components/Selects';
import Organigrama, { ListaAgentes, type AgentesDeUnidad, type OpcionesTarjeta } from './Organigrama';

type Modo = 'arbol' | 'lista';
type Hoja = 'A4' | 'A3';

interface Opciones {
  modo: Modo;
  hoja: Hoja;
  /** Imprimir sólo esta unidad y sus dependientes. */
  unidad?: number;
  inactivas: boolean;
  acto: boolean;
  cantidad: boolean;
  agentes: boolean;
}

/** Ancho y alto útiles de la hoja apaisada (márgenes de 10 mm), en píxeles CSS (1 mm ≈ 3,78 px). */
const HOJA_APAISADA: Record<Hoja, { ancho: number; alto: number }> = {
  A4: { ancho: 1040, alto: 712 },
  A3: { ancho: 1505, alto: 1040 },
};
/** Un árbol chico se agranda hasta este límite para aprovechar la hoja. */
const ESCALA_MAXIMA = 1.5;

/** El árbol sin las unidades inactivas (ni lo que depende de ellas) y, si se eligió, desde una unidad. */
function filtrarArbol(arbol: NodoUnidad[], { inactivas, unidad }: Opciones): NodoUnidad[] {
  const podar = (nodos: NodoUnidad[]): NodoUnidad[] =>
    nodos.filter((n) => inactivas || n.activo).map((n) => ({ ...n, children: podar(n.children) }));
  const buscar = (nodos: NodoUnidad[]): NodoUnidad | undefined => {
    for (const n of nodos) {
      if (n.id === unidad) return n;
      const encontrado = buscar(n.children);
      if (encontrado) return encontrado;
    }
  };
  const raiz = unidad ? buscar(arbol) : undefined;
  return podar(raiz ? [raiz] : arbol);
}

/** Lista con sangría por nivel. */
function Lista({ arbol, opciones, agentes }: { arbol: NodoUnidad[]; opciones: Opciones; agentes?: Map<number, AgentesDeUnidad> }) {
  const filas: { nodo: NodoUnidad; nivel: number }[] = [];
  const recorrer = (nodos: NodoUnidad[], nivel: number) =>
    nodos.forEach((n) => {
      filas.push({ nodo: n, nivel });
      recorrer(n.children, nivel + 1);
    });
  recorrer(arbol, 0);
  return (
    <table className="impresion-lista">
      <thead>
        <tr>
          <th>Unidad</th>
          <th>Tipo</th>
          {opciones.cantidad && <th className="numero">Agentes</th>}
          {opciones.acto && <th>Acto administrativo</th>}
        </tr>
      </thead>
      <tbody>
        {filas.map(({ nodo, nivel }) => (
          <tr key={nodo.id} className={nodo.activo ? '' : 'inactiva'}>
            <td style={{ paddingLeft: 6 + nivel * 18 }}>
              <span className={nivel === 0 ? 'raiz' : ''}>{nodo.nombre}</span>
              {!nodo.activo && <span className="impresion-marca"> (inactiva)</span>}
              <ListaAgentes agentes={agentes?.get(nodo.id)} className="en-lista" />
            </td>
            <td>{nodo.tipo_display}</td>
            {opciones.cantidad && (
              <td className="numero">
                {nodo.empleados} / {nodo.empleados_total}
              </td>
            )}
            {opciones.acto && <td>{nodo.creada ? nodo.acto_administrativo : ''}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Hoja a imprimir: encabezado y la estructura en lista o en árbol. */
function HojaImpresa({
  arbol,
  opciones,
  agentes,
  escala = 1,
  apilar = false,
}: {
  arbol: NodoUnidad[];
  opciones: Opciones;
  agentes?: Map<number, AgentesDeUnidad>;
  /** Escala del árbol para que ocupe la hoja (el encabezado no se escala). */
  escala?: number;
  /** Unidades sin dependientes apiladas (se elige lo que deje el árbol más grande). */
  apilar?: boolean;
}) {
  const { data: info } = useInfoSistema();
  const tarjeta: OpcionesTarjeta = { acto: opciones.acto, cantidad: opciones.cantidad, agentes };
  return (
    <div className={`impresion-hoja ${opciones.modo}`}>
      <header className="impresion-encabezado">
        <div>
          <div className="impresion-titulo">Estructura organizativa</div>
          {info && (
            <div className="impresion-organismo">
              {info.municipio} · {info.organismo}
            </div>
          )}
        </div>
      </header>
      {opciones.modo === 'lista' ? <Lista arbol={arbol} opciones={opciones} agentes={agentes} /> : (
        <div className="impresion-arbol" style={{ zoom: escala }}>
          <Organigrama arbol={arbol} opciones={tarjeta} compacto apilar={apilar} />
        </div>
      )}
    </div>
  );
}

/**
 * Impresión de la estructura organizativa en lista o en árbol, con opciones y vista previa.
 * La hoja se imprime desde el navegador (también sirve para guardarla como PDF): mientras
 * el modal está abierto se copia en una zona propia, la única visible al imprimir.
 */
export default function ImprimirEstructura({ arbol, abierto, onClose, modoInicial }: { arbol: NodoUnidad[]; abierto: boolean; onClose: () => void; modoInicial: Modo }) {
  const [opciones, setOpciones] = useState<Opciones>({ modo: modoInicial, hoja: 'A4', inactivas: false, acto: true, cantidad: true, agentes: false });
  const cambiar = (cambios: Partial<Opciones>) => setOpciones((o) => ({ ...o, ...cambios }));
  const { data: empleados, isFetching } = empleadosApi.useTodos({ ordering: 'apellido,nombre' }, abierto && opciones.agentes);
  const { data: cargos = [] } = cargosApi.useTodos(undefined, abierto && opciones.agentes);

  const filtrado = useMemo(() => filtrarArbol(arbol, opciones), [arbol, opciones]);
  const agentes = useMemo(() => {
    if (!opciones.agentes || !empleados) return undefined;
    // Los cargos van en el orden del catálogo (Configuración › Cargos); el resto, por apellido.
    const orden = new Map(cargos.map((c, i) => [c.id, i]));
    const resaltado = new Set(cargos.filter((c) => c.resaltar).map((c) => c.id));
    const mapa = new Map<number, AgentesDeUnidad>();
    const posicion = new Map<number, number>(); // agente → posición de su cargo en el catálogo
    for (const e of empleados) {
      if (e.situacion_revista === 'BAJA') continue;
      const unidad = mapa.get(e.unidad) ?? { conCargo: [], resto: [] };
      if (e.cargo && e.cargo_nombre) {
        unidad.conCargo.push({ id: e.id, cargo: e.cargo_nombre, resaltado: resaltado.has(e.cargo), nombre: e.nombre_completo });
        posicion.set(e.id, orden.get(e.cargo) ?? cargos.length);
      } else {
        unidad.resto.push({ id: e.id, nombre: e.nombre_completo });
      }
      mapa.set(e.unidad, unidad);
    }
    for (const unidad of mapa.values()) unidad.conCargo.sort((a, b) => posicion.get(a.id)! - posicion.get(b.id)!);
    return mapa;
  }, [opciones.agentes, empleados, cargos]);

  // El árbol se ajusta al ancho y al alto de la hoja apaisada (en la vista previa y al imprimir).
  // Se mide una copia sin escala y del ancho de su contenido: medir la que tiene escala
  // daría el ancho del contenedor (que crece al achicarla) y el árbol saldría cada vez más chico.
  // Se miden dos variantes (en fila y con las unidades sin dependientes apiladas) y se usa la
  // que deja el árbol más grande: apilar ahorra ancho pero suma alto.
  const medida = useRef<HTMLDivElement>(null);
  const [ajuste, setAjuste] = useState({ escala: 1, apilar: false });
  const { escala, apilar } = ajuste;
  useLayoutEffect(() => {
    const variantes = [...(medida.current?.querySelectorAll<HTMLElement>('.impresion-hoja') ?? [])];
    if (opciones.modo !== 'arbol' || variantes.length !== 2) return setAjuste({ escala: 1, apilar: false });
    const { ancho, alto } = HOJA_APAISADA[opciones.hoja];
    const escalas = variantes.map((hojaMedida) => {
      const arbolMedido = hojaMedida.querySelector<HTMLElement>('.impresion-arbol')!;
      const encabezado = hojaMedida.querySelector<HTMLElement>('.impresion-encabezado')!;
      // Alto disponible: la hoja menos el encabezado, su margen (14 px) y un resto de seguridad.
      const disponible = alto - encabezado.offsetHeight - 20;
      return Math.min(ESCALA_MAXIMA, ancho / arbolMedido.offsetWidth, disponible / arbolMedido.offsetHeight);
    });
    setAjuste(escalas[1] > escalas[0] ? { escala: escalas[1], apilar: true } : { escala: escalas[0], apilar: false });
  }, [opciones.modo, opciones.hoja, filtrado, agentes, opciones.acto, opciones.cantidad, abierto]);

  const imprimir = () => {
    // Orientación de la hoja según el modo. Sin margen de página, el navegador no agrega su
    // encabezado ni su pie (título, fecha, numeración y dirección); el margen lo pone la zona de impresión.
    const estilo = document.createElement('style');
    estilo.textContent = `@page { size: ${opciones.hoja} ${opciones.modo === 'arbol' ? 'landscape' : 'portrait'}; margin: 0; }`;
    document.head.appendChild(estilo);
    document.body.classList.add('imprimiendo');
    window.print();
    document.body.classList.remove('imprimiendo');
    estilo.remove();
  };

  const hoja = <HojaImpresa arbol={filtrado} opciones={opciones} agentes={agentes} escala={escala} apilar={apilar} />;

  return (
    <>
      <Modal
        open={abierto}
        onCancel={onClose}
        width={1140}
        title="Imprimir estructura organizativa"
        footer={
          <Space>
            <Button onClick={onClose}>Cerrar</Button>
            <Button type="primary" icon={<PrinterOutlined />} onClick={imprimir} disabled={!filtrado.length || (opciones.agentes && isFetching)}>
              Imprimir
            </Button>
          </Space>
        }
      >
        <div className="impresion-opciones">
          <Segmented
            value={opciones.modo}
            onChange={(v) => cambiar({ modo: v as Modo })}
            options={[
              { label: 'Árbol', value: 'arbol', icon: <ApartmentOutlined /> },
              { label: 'Lista', value: 'lista', icon: <UnorderedListOutlined /> },
            ]}
          />
          <Segmented value={opciones.hoja} onChange={(v) => cambiar({ hoja: v as Hoja })} options={['A4', 'A3']} />
          <UnidadSelect
            allowClear
            placeholder="Toda la estructura"
            value={opciones.unidad}
            onChange={(v) => cambiar({ unidad: v as number | undefined })}
            style={{ width: 300 }}
          />
          <Checkbox checked={opciones.cantidad} onChange={(e) => cambiar({ cantidad: e.target.checked })}>
            Cantidad de agentes
          </Checkbox>
          <Checkbox checked={opciones.acto} onChange={(e) => cambiar({ acto: e.target.checked })}>
            Acto administrativo
          </Checkbox>
          <Checkbox checked={opciones.agentes} onChange={(e) => cambiar({ agentes: e.target.checked })}>
            Agentes de cada unidad
          </Checkbox>
          <Checkbox checked={opciones.inactivas} onChange={(e) => cambiar({ inactivas: e.target.checked })}>
            Incluir unidades inactivas
          </Checkbox>
        </div>
        <Typography.Text type="secondary" className="impresion-ayuda">
          Vista previa · hoja {opciones.hoja} {opciones.modo === 'arbol' ? 'apaisada' : 'vertical'}
          {opciones.modo === 'arbol' && ` · el árbol se ajusta a la hoja (${Math.round(escala * 100)} %)`}. Desde la ventana de impresión también se
          puede guardar como PDF.
        </Typography.Text>
        <Spin spinning={opciones.agentes && isFetching}>
          <div className={`impresion-previa ${opciones.modo}`}>
            {hoja}
          </div>
          {/* Copia invisible, sin escala, para medir el árbol. */}
          {opciones.modo === 'arbol' && (
            <div ref={medida} className="impresion-medida" aria-hidden>
              <HojaImpresa arbol={filtrado} opciones={opciones} agentes={agentes} />
              <HojaImpresa arbol={filtrado} opciones={opciones} agentes={agentes} apilar />
            </div>
          )}
        </Spin>
      </Modal>
      {abierto &&
        createPortal(
          <div className="zona-impresion">
            {/* El encabezado y el pie vacíos de la tabla se repiten en cada hoja: son los márgenes de arriba y de abajo. */}
            <table className="impresion-paginas">
              <thead>
                <tr>
                  <td className="impresion-margen" />
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    {hoja}
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <td className="impresion-margen" />
                </tr>
              </tfoot>
            </table>
          </div>,
          document.body,
        )}
    </>
  );
}
