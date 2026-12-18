import { useState } from 'react';
import { Switch } from 'antd';

/**
 * Interruptores de los calendarios (mensual y anual): "Mostrar licencias", "Mostrar eventos",
 * "Mostrar finalización de servicios" y "Mostrar cumpleaños". Arrancan encendidos
 * y se recuerdan en este navegador (los mismos para los dos calendarios).
 */
const CLAVES = {
  licencias: 'shugo.calendario.licencias',
  eventos: 'shugo.calendario.eventos',
  finalizaciones: 'shugo.calendario.finalizaciones',
  cumpleanios: 'shugo.calendario.cumpleanios',
} as const;

export type FiltroCalendario = keyof typeof CLAVES;
export type FiltrosCalendario = Record<FiltroCalendario, boolean>;

const ETIQUETAS: Record<FiltroCalendario, string> = {
  licencias: 'Mostrar licencias',
  eventos: 'Mostrar eventos',
  finalizaciones: 'Mostrar finalización de servicios',
  cumpleanios: 'Mostrar cumpleaños',
};

function leer(filtro: FiltroCalendario): boolean {
  try {
    return localStorage.getItem(CLAVES[filtro]) !== 'no';
  } catch {
    return true;
  }
}

function guardar(filtro: FiltroCalendario, valor: boolean) {
  try {
    localStorage.setItem(CLAVES[filtro], valor ? 'si' : 'no');
  } catch {
    /* sin almacenamiento: sólo dura la sesión */
  }
}

export function useFiltrosCalendario() {
  const [filtros, setFiltros] = useState<FiltrosCalendario>(() => ({
    licencias: leer('licencias'),
    eventos: leer('eventos'),
    finalizaciones: leer('finalizaciones'),
    cumpleanios: leer('cumpleanios'),
  }));
  const cambiar = (filtro: FiltroCalendario, valor: boolean) => {
    guardar(filtro, valor);
    setFiltros((f) => ({ ...f, [filtro]: valor }));
  };
  return [filtros, cambiar] as const;
}

/** Los interruptores, en fila. */
export function InterruptoresCalendario({ filtros, onCambiar }: { filtros: FiltrosCalendario; onCambiar: (filtro: FiltroCalendario, valor: boolean) => void }) {
  return (
    <>
      {(Object.keys(ETIQUETAS) as FiltroCalendario[]).map((filtro) => (
        <label key={filtro} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', whiteSpace: 'nowrap' }}>
          <Switch size="small" checked={filtros[filtro]} onChange={(v) => onCambiar(filtro, v)} />
          {ETIQUETAS[filtro]}
        </label>
      ))}
    </>
  );
}
