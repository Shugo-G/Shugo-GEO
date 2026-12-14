import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import L from '../leaflet';
import 'leaflet.markercluster';
import { COLORES, ETIQUETAS, type EstadoConexion, type Sitio } from '../api';
import { fmtHace } from '../tiempo';

/** Vista inicial: la ciudad de Ushuaia. */
export const LIMITES_USHUAIA: L.LatLngBoundsExpression = [
  [-54.835, -68.4],
  [-54.775, -68.23],
];

/** Color de un grupo: rojo si alguno está sin conexión; si no, verde si alguno responde; si no, gris. */
const PRIORIDAD: EstadoConexion[] = ['SIN_CONEXION', 'CON_CONEXION', 'PENDIENTE', 'SIN_IP'];

type MarcadorSitio = L.Marker & { sitio: Sitio };

export interface MapaHandle {
  /** Acerca el mapa hasta el pin del sitio y abre su ficha. */
  enfocar: (id: number) => void;
  /** Vuelve a la vista de la ciudad. */
  restablecer: () => void;
}

interface Props {
  sitios: Sitio[];
  onVerHistorial: (id: number) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, clase?: string, texto?: string) {
  const nodo = document.createElement(tag);
  if (clase) nodo.className = clase;
  if (texto !== undefined) nodo.textContent = texto;
  return nodo;
}

const punto = (estado: EstadoConexion) => {
  const nodo = el('span', 'conect-punto');
  nodo.style.background = COLORES[estado];
  return nodo;
};

/** Pin en forma de gota (con borde oscuro y sombra para que se vea también sobre zonas grises). */
// Casi del alto de los círculos de los grupos (34 px). El dibujo escala desde 28×40.
const ANCHO_PIN = 23;
const ALTO_PIN = 33;
function iconoSitio(estado: EstadoConexion) {
  const svg =
    `<svg width="${ANCHO_PIN}" height="${ALTO_PIN}" viewBox="0 0 28 40" aria-hidden="true">` +
    `<path d="M14 1.2C7 1.2 1.2 6.8 1.2 13.9c0 9.6 12.8 24.6 12.8 24.6s12.8-15 12.8-24.6C26.8 6.8 21 1.2 14 1.2z" ` +
    `fill="${COLORES[estado]}" stroke="rgba(0,0,0,0.55)" stroke-width="1.6"/>` +
    `<circle cx="14" cy="14" r="5.2" fill="#fff"/></svg>`;
  return L.divIcon({
    className: '',
    // El caído suma un pulso rojo en la punta del pin.
    html: `<div class="conect-marcador">${estado === 'SIN_CONEXION' ? '<span class="conect-marcador-pulso"></span>' : ''}${svg}</div>`,
    iconSize: [ANCHO_PIN, ALTO_PIN],
    iconAnchor: [ANCHO_PIN / 2, ALTO_PIN - 1],
    popupAnchor: [0, -ALTO_PIN + 4],
    tooltipAnchor: [ANCHO_PIN / 2, -ALTO_PIN / 2],
  });
}

function iconoGrupo(cluster: L.MarkerCluster) {
  const sitios = cluster.getAllChildMarkers().map((m) => (m as MarcadorSitio).sitio);
  const estado = PRIORIDAD.find((e) => sitios.some((s) => s.estado === e)) ?? 'SIN_IP';
  const caidos = sitios.filter((s) => s.estado === 'SIN_CONEXION').length;
  const tamanio = sitios.length < 10 ? 34 : sitios.length < 30 ? 40 : 46;
  return L.divIcon({
    className: '',
    html:
      `<div class="conect-grupo conect-pin-${estado}" style="background:${COLORES[estado]};width:${tamanio}px;height:${tamanio}px">` +
      `<span>${sitios.length}</span>${caidos ? `<b class="conect-grupo-caidos">${caidos}</b>` : ''}</div>`,
    iconSize: [tamanio, tamanio],
  });
}

/** Ficha del sitio (popup del pin). Se arma con nodos para no interpretar texto como HTML. */
function fichaSitio(sitio: Sitio, onVerHistorial: (id: number) => void) {
  const raiz = el('div', 'conect-ficha');
  raiz.append(el('div', 'conect-ficha-titulo', sitio.sitio));
  const estado = el('div', 'conect-ficha-estado');
  estado.append(punto(sitio.estado), el('span', '', ETIQUETAS[sitio.estado]));
  if (sitio.desde && sitio.estado !== 'PENDIENTE') estado.append(el('span', 'conect-tenue', ` · ${fmtHace(sitio.desde, 'desde hace')}`));
  raiz.append(estado);
  const filas: [string, string | null][] = [
    ['Proveedor', sitio.proveedor],
    ['Dirección', sitio.direccion || null],
    ['IP pública', sitio.ip || null],
    ['Latencia', sitio.latencia_ms != null ? `${sitio.latencia_ms} ms` : null],
    ['Pérdida', sitio.perdida ? `${sitio.perdida} %` : null],
    ['Disponibilidad (7 días)', sitio.disponibilidad != null ? `${sitio.disponibilidad} %` : null],
    ['Cortes (7 días)', sitio.ip ? String(sitio.cortes_recientes) : null],
    ['Último chequeo', sitio.ultimo_chequeo ? fmtHace(sitio.ultimo_chequeo) : null],
  ];
  const tabla = el('table');
  for (const [etiqueta, valor] of filas) {
    if (!valor) continue;
    const tr = el('tr');
    tr.append(el('td', 'conect-tenue', etiqueta), el('td', '', valor));
    tabla.append(tr);
  }
  raiz.append(tabla);
  if (sitio.ip) {
    const boton = el('button', 'conect-boton', 'Ver historial');
    boton.type = 'button';
    boton.addEventListener('click', () => onVerHistorial(sitio.id));
    raiz.append(boton);
  }
  return raiz;
}

/** Lista de los sitios de un grupo, los caídos primero. */
function listaGrupo(cluster: L.MarkerCluster, alElegir?: (marcador: MarcadorSitio) => void) {
  const marcadores = (cluster.getAllChildMarkers() as MarcadorSitio[]).sort(
    (a, b) => PRIORIDAD.indexOf(a.sitio.estado) - PRIORIDAD.indexOf(b.sitio.estado) || a.sitio.sitio.localeCompare(b.sitio.sitio),
  );
  const raiz = el('div', 'conect-lista');
  raiz.append(el('div', 'conect-lista-titulo', `${marcadores.length} sitios`));
  // En la vista previa (tooltip) no se puede desplazar: se muestran los primeros.
  const visibles = alElegir ? marcadores : marcadores.slice(0, 8);
  for (const marcador of visibles) {
    const fila = el(alElegir ? 'button' : 'div', 'conect-lista-fila');
    fila.append(punto(marcador.sitio.estado), el('span', 'conect-lista-nombre', marcador.sitio.sitio), el('span', 'conect-tenue', ETIQUETAS[marcador.sitio.estado]));
    if (alElegir) fila.addEventListener('click', () => alElegir(marcador));
    raiz.append(fila);
  }
  if (!alElegir) {
    const resto = marcadores.length - visibles.length;
    if (resto > 0) raiz.append(el('div', 'conect-tenue', `y ${resto} más…`));
    raiz.append(el('div', 'conect-tenue conect-lista-ayuda', 'Clic para ver la lista completa y elegir un sitio'));
  }
  return raiz;
}

const Mapa = forwardRef<MapaHandle, Props>(function Mapa({ sitios, onVerHistorial }, ref) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map>();
  const grupo = useRef<L.MarkerClusterGroup>();
  const marcadores = useRef(new Map<number, MarcadorSitio>());
  const verHistorial = useRef(onVerHistorial);
  verHistorial.current = onVerHistorial;

  useImperativeHandle(ref, () => ({
    enfocar: (id) => {
      const marcador = marcadores.current.get(id);
      if (marcador && grupo.current) grupo.current.zoomToShowLayer(marcador, () => marcador.openPopup());
    },
    restablecer: () => mapa.current?.fitBounds(LIMITES_USHUAIA),
  }));

  // Mapa y capa de agrupación (una sola vez).
  useEffect(() => {
    const m = L.map(contenedor.current!, { zoomSnap: 0.5 });
    m.fitBounds(LIMITES_USHUAIA);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    const g = L.markerClusterGroup({
      iconCreateFunction: iconoGrupo,
      showCoverageOnHover: false,
      zoomToBoundsOnClick: false,
      spiderfyOnMaxZoom: true,
      maxClusterRadius: 45,
    });
    g.on('clustermouseover', (e) => {
      const cluster = (e as L.LeafletEvent & { layer: L.MarkerCluster }).layer;
      if (!m.hasLayer(clusterPopup)) cluster.bindTooltip(listaGrupo(cluster), { direction: 'auto', className: 'conect-tooltip', offset: [14, 0] }).openTooltip();
    });
    g.on('clustermouseout', (e) => (e as L.LeafletEvent & { layer: L.MarkerCluster }).layer.unbindTooltip());
    const clusterPopup = L.popup({ maxWidth: 320, className: 'conect-popup' });
    g.on('clusterclick', (e) => {
      const cluster = (e as L.LeafletEvent & { layer: L.MarkerCluster }).layer;
      cluster.unbindTooltip();
      const contenido = listaGrupo(cluster, (marcador) => {
        m.closePopup(clusterPopup);
        g.zoomToShowLayer(marcador, () => marcador.openPopup());
      });
      const acercar = el('button', 'conect-boton', 'Acercar');
      acercar.type = 'button';
      acercar.addEventListener('click', () => {
        m.closePopup(clusterPopup);
        cluster.zoomToBounds({ padding: [40, 40] });
      });
      contenido.append(acercar);
      clusterPopup.setLatLng(cluster.getLatLng()).setContent(contenido).openOn(m);
    });
    m.addLayer(g);
    mapa.current = m;
    grupo.current = g;
    // El contenedor puede cambiar de ancho (panel lateral): Leaflet necesita enterarse.
    const observador = new ResizeObserver(() => m.invalidateSize());
    observador.observe(contenedor.current!);
    const lista = marcadores.current;
    return () => {
      observador.disconnect();
      m.remove();
      lista.clear();
    };
  }, []);

  // Pines: se actualizan en el lugar para no cerrar la ficha abierta al refrescar.
  useEffect(() => {
    const g = grupo.current;
    if (!g) return;
    const vigentes = new Set<number>();
    const nuevos: MarcadorSitio[] = [];
    const cambiados: MarcadorSitio[] = [];
    for (const sitio of sitios) {
      if (sitio.latitud == null || sitio.longitud == null) continue;
      vigentes.add(sitio.id);
      let marcador = marcadores.current.get(sitio.id);
      const posicion = L.latLng(sitio.latitud, sitio.longitud);
      if (marcador && !marcador.getLatLng().equals(posicion)) {
        g.removeLayer(marcador);
        marcadores.current.delete(sitio.id);
        marcador = undefined;
      }
      if (!marcador) {
        marcador = Object.assign(L.marker(posicion, { icon: iconoSitio(sitio.estado), riseOnHover: true }), { sitio });
        marcador.bindTooltip('', { direction: 'right', className: 'conect-tooltip' });
        marcador.bindPopup('', { maxWidth: 320, className: 'conect-popup' });
        marcadores.current.set(sitio.id, marcador);
        nuevos.push(marcador);
      } else if (marcador.sitio.estado !== sitio.estado) {
        marcador.setIcon(iconoSitio(sitio.estado));
        cambiados.push(marcador);
      }
      marcador.sitio = sitio;
      marcador.setTooltipContent(`${sitio.sitio.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)}`);
      marcador.setPopupContent(fichaSitio(sitio, (id) => verHistorial.current(id)));
    }
    for (const [id, marcador] of marcadores.current) {
      if (!vigentes.has(id)) {
        g.removeLayer(marcador);
        marcadores.current.delete(id);
      }
    }
    if (nuevos.length) g.addLayers(nuevos);
    if (cambiados.length) g.refreshClusters(cambiados);
  }, [sitios]);

  return <div ref={contenedor} className="conect-mapa" />;
});

export default Mapa;
