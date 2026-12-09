import { App, Badge, Button, Form, Modal, Tooltip, Typography } from 'antd';
import { PaperClipOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useState } from 'react';
import type { UploadFile } from 'antd';
import { usePermiso } from '@/core/auth/AuthContext';
import CrudPage from '@/core/components/CrudPage';
import { fmtFecha } from '@/core/utils/format';
import { PERMISOS_DOCUMENTOS_TERCERIZADO, documentosTercerizadoApi, estadosLineaApi, tercerizadosApi, type Tercerizado } from '@/shared/api/servicios';
import { CatalogoSelect, EstadoFiltro, EstadoTag, paramsEstado, type FiltroEstado } from '../components';
import ListaDocumentos, { AdjuntosPendientes, subirPendientes } from '@/shared/components/ListaDocumentos';

function Documentos({ tercerizado }: { tercerizado: number }) {
  return (
    <ListaDocumentos
      fuente={{
        clave: ['servicios/documentos-tercerizado', tercerizado],
        listar: () => documentosTercerizadoApi.listar(tercerizado),
        subir: (archivo) => documentosTercerizadoApi.subir(tercerizado, archivo),
        eliminar: documentosTercerizadoApi.eliminar,
        urlDescarga: documentosTercerizadoApi.urlDescarga,
      }}
      permisos={PERMISOS_DOCUMENTOS_TERCERIZADO}
      textoVacio="Sin archivos adjuntos."
    />
  );
}

/** Fecha de finalización: en rojo si ya pasó, en naranja si falta menos de un mes (sólo los que están activos). */
function Finalizacion({ fecha, activa }: { fecha: string | null; activa: boolean }) {
  if (!fecha) return <>—</>;
  const dias = dayjs(fecha).diff(dayjs().startOf('day'), 'day');
  const tipo = !activa ? undefined : dias < 0 ? 'danger' : dias <= 30 ? 'warning' : undefined;
  return (
    <Tooltip title={activa && dias < 0 ? 'Vencido' : activa && dias <= 30 ? `Vence en ${dias} día(s)` : undefined}>
      <Typography.Text type={tipo}>{fmtFecha(fecha)}</Typography.Text>
    </Tooltip>
  );
}

/** Servicios tercerizados (mantenimiento, soporte...) con expediente, orden de compra y adjuntos. */
export default function TercerizadosPage() {
  const { message } = App.useApp();
  const [estado, setEstado] = useState<FiltroEstado>();
  const [adjuntosDe, setAdjuntosDe] = useState<Tercerizado | null>(null);
  const puedeVer = usePermiso(PERMISOS_DOCUMENTOS_TERCERIZADO.ver);
  const puedeSubir = usePermiso(PERMISOS_DOCUMENTOS_TERCERIZADO.subir);

  return (
    <>
      <CrudPage<Tercerizado>
        titulo="Tercerizados"
        recurso={tercerizadosApi}
        permiso="servicios.tercerizado"
        params={{ ...paramsEstado(estado), ordering: 'nombre' }}
        anchoModal={640}
        textoTotal={(n) => `${n} ${n === 1 ? 'tercerizado' : 'tercerizados'}`}
        filtrosExtra={<EstadoFiltro style={{ width: 230 }} value={estado} onChange={setEstado} />}
        accionesFila={(fila) =>
          puedeVer && (
            <Tooltip title="Archivos adjuntos">
              <Badge count={fila.documentos_count} size="small" offset={[-4, 4]}>
                <Button type="text" size="small" icon={<PaperClipOutlined />} onClick={() => setAdjuntosDe(fila)} />
              </Badge>
            </Tooltip>
          )
        }
        contenidoModal={(fila) =>
          fila
            ? puedeVer && (
                <Form.Item label="Archivos adjuntos">
                  <Documentos tercerizado={fila.id} />
                </Form.Item>
              )
            : puedeSubir && (
                <Form.Item name="_adjuntos" label="Archivos adjuntos" extra="Opcional. PDF, imágenes o documentos de texto.">
                  <AdjuntosPendientes />
                </Form.Item>
              )
        }
        onGuardado={async (fila, creado, extras) => {
          const pendientes = (extras._adjuntos as UploadFile[] | undefined) ?? [];
          if (!creado || !pendientes.length) return;
          const fallidos = await subirPendientes(pendientes, (archivo) => documentosTercerizadoApi.subir(fila.id, archivo));
          if (fallidos.length) message.warning(`No se pudo adjuntar: ${fallidos.join(', ')}. Puede hacerlo desde Editar.`);
        }}
        campos={[
          { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true, orden: 'nombre' },
          { nombre: 'detalle', etiqueta: 'Detalle', tipo: 'textarea', enTabla: true, renderTabla: (v) => (v as string) || '—' },
          { nombre: 'expediente', etiqueta: 'Expediente', tipo: 'texto', orden: 'expediente', ayuda: 'Por ejemplo: E-5812-2026.' },
          { nombre: 'orden_compra', etiqueta: 'Orden de compra', tipo: 'texto', orden: 'orden_compra', ayuda: 'Por ejemplo: 337-2026.' },
          { nombre: 'fecha_inicio', etiqueta: 'Fecha de inicio', tipo: 'fecha', orden: 'fecha_inicio' },
          {
            nombre: 'fecha_finalizacion',
            etiqueta: 'Fecha de finalización',
            tipo: 'fecha',
            orden: 'fecha_finalizacion',
            ayuda: 'Se agenda en el calendario como "FINALIZACIÓN" + el nombre del servicio.',
            renderTabla: (_, f) => <Finalizacion fecha={f.fecha_finalizacion} activa={f.estado_nombre?.toLowerCase() === 'activa'} />,
          },
          {
            nombre: 'estado',
            etiqueta: 'Estado',
            tipo: 'select',
            requerido: true,
            componente: <CatalogoSelect recurso={estadosLineaApi} />,
            renderTabla: (_, f) => <EstadoTag nombre={f.estado_nombre} id={f.estado} />,
            orden: 'estado__nombre',
          },
        ]}
      />
      <Modal open={!!adjuntosDe} title={`Archivos · ${adjuntosDe?.nombre ?? ''}`} footer={null} onCancel={() => setAdjuntosDe(null)} destroyOnHidden>
        {adjuntosDe && <Documentos tercerizado={adjuntosDe.id} />}
      </Modal>
    </>
  );
}
