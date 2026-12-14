import dayjs from 'dayjs';

/** "hace 5 min", "desde hace 2 h"… (con la fecha si pasó más de un día). */
export function fmtHace(fecha: string, prefijo = 'hace') {
  const segundos = Math.max(0, dayjs().diff(dayjs(fecha), 'second'));
  if (segundos < 60) return `${prefijo} ${segundos} s`;
  if (segundos < 3600) return `${prefijo} ${Math.floor(segundos / 60)} min`;
  if (segundos < 86400) return `${prefijo} ${Math.floor(segundos / 3600)} h ${Math.floor((segundos % 3600) / 60)} min`;
  return `${prefijo} ${Math.floor(segundos / 86400)} d (${dayjs(fecha).format('DD/MM HH:mm')})`;
}
