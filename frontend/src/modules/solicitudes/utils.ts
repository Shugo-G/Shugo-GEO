import axios from 'axios';
import { mensajeError } from '@/core/api/client';

/** Mensaje de error sin el nombre del campo (los errores de validación de una solicitud se muestran juntos). */
export function textoError(error: unknown): string {
  if (axios.isAxiosError(error) && error.response?.status === 400 && error.response.data && typeof error.response.data === 'object') {
    return Object.values(error.response.data as Record<string, unknown>)
      .flatMap((v) => (Array.isArray(v) ? v : [v]))
      .map(String)
      .join(' ');
  }
  return mensajeError(error);
}
