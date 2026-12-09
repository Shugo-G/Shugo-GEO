import type { useAppProps } from 'antd/es/app/context';
import type { ResultadoLicencias } from '@/shared/api/saldos';

/**
 * Informa las licencias registradas al asignar días. Si a alguien no se le pudo
 * registrar (sin fecha de nacimiento, sin saldo, ya registrada...), se detalla en un aviso.
 */
export function avisarLicencias(
  { message, modal }: Pick<useAppProps, 'message' | 'modal'>,
  r: ResultadoLicencias,
  prefijo = '',
) {
  const texto = `${prefijo ? `${prefijo} ` : ''}Licencias registradas: ${r.registradas}.`;
  if (!r.no_registradas.length) {
    message.success(texto);
    return;
  }
  modal.warning({
    title: 'Algunas licencias no se registraron',
    width: 560,
    content: (
      <>
        <p>{texto}</p>
        <ul style={{ paddingLeft: 18, marginBottom: 0 }}>
          {r.no_registradas.map((n, i) => (
            <li key={i}>
              <b>{n.empleado}</b>: {n.motivo}
            </li>
          ))}
        </ul>
      </>
    ),
  });
}
