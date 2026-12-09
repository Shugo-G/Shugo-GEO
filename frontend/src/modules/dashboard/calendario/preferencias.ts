/** El interruptor "Mostrar licencias" (calendario mensual y anual) se recuerda en este navegador. */
const CLAVE_PREFERENCIA = 'shugo.calendario.licencias';

export function leerPreferenciaLicencias(): boolean {
  try {
    return localStorage.getItem(CLAVE_PREFERENCIA) !== 'no';
  } catch {
    return true;
  }
}

export function guardarPreferenciaLicencias(valor: boolean) {
  try {
    localStorage.setItem(CLAVE_PREFERENCIA, valor ? 'si' : 'no');
  } catch {
    /* sin almacenamiento: sólo dura la sesión */
  }
}
