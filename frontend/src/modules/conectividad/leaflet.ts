/**
 * Leaflet con el plugin de agrupación de pines.
 * leaflet.markercluster busca `L` como variable global: se publica antes de cargarlo
 * (los imports se evalúan en orden, por eso va en un módulo aparte).
 */
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';

(window as unknown as { L: typeof L }).L = L;

export default L;
