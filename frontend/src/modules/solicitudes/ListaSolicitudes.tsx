import { useState } from 'react';
import { App, Badge, Button, Empty, Form, Input, Modal, Popconfirm, Space, Tag, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { fmtFecha, fmtFechaHora } from '@/core/utils/format';
import CampoPeriodo, { datosPeriodo } from './CampoPeriodo';
import { COLOR_ESTADO, useAccionesSolicitud, useArticulos, type SolicitudLicencia } from './api';
import { textoError } from './utils';

const claveDe = (s: SolicitudLicencia) => (s.anio_saldo ? `${s.tipo}-${s.anio_saldo}` : String(s.tipo));
const articuloDe = (s: SolicitudLicencia) => `${s.tipo_nombre}${s.anio_saldo ? ` ${s.anio_saldo}` : ''}`;

interface Props {
  solicitudes: SolicitudLicencia[];
  /** Quien mira puede registrar o rechazar. */
  resolver?: boolean;
  /** Lista de las propias: muestra "Nuevo" en las que cambiaron y permite cancelar. */
  propias?: boolean;
  vacio: string;
}

export default function ListaSolicitudes({ solicitudes, resolver, propias, vacio }: Props) {
  const [registrando, setRegistrando] = useState<SolicitudLicencia | null>(null);
  const [rechazando, setRechazando] = useState<SolicitudLicencia | null>(null);
  const { cancelar } = useAccionesSolicitud();
  const { message } = App.useApp();

  if (!solicitudes.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={vacio} />;

  return (
    <>
      <div className="solicitudes-lista">
        {solicitudes.map((s) => {
          const nueva = propias && !s.vista_por_solicitante;
          const pendiente = s.estado === 'PENDIENTE';
          return (
            <div key={s.id} className={`solicitud-item${nueva ? ' nueva' : ''}`}>
              <div className="solicitud-cabecera">
                <Typography.Text strong>{s.empleado_nombre}</Typography.Text>
                <span>
                  {nueva && <Tag color="blue">Nuevo</Tag>}
                  <Tag color={COLOR_ESTADO[s.estado]} style={{ marginInlineEnd: 0 }}>
                    {s.estado_display}
                  </Tag>
                </span>
              </div>
              <div className="solicitud-detalle">
                <Badge color={s.color} text={articuloDe(s)} />
                <span>
                  {s.fecha_desde === s.fecha_hasta ? fmtFecha(s.fecha_desde) : `${fmtFecha(s.fecha_desde)} al ${fmtFecha(s.fecha_hasta)}`} ·{' '}
                  {s.dias} {s.dias === 1 ? 'día' : 'días'}
                </span>
              </div>
              {s.descripcion && <div className="solicitud-descripcion">{s.descripcion}</div>}
              <div className="solicitud-pie">
                Pedida por {s.solicitante_nombre ?? '—'} el {fmtFechaHora(s.creado)}
                {s.fecha_resolucion && s.estado !== 'CANCELADA' && (
                  <>
                    <br />
                    {s.estado_display} por {s.resuelta_por_nombre ?? '—'} el {fmtFechaHora(s.fecha_resolucion)}
                  </>
                )}
                {s.estado === 'CANCELADA' && s.fecha_resolucion && (
                  <>
                    <br />
                    Cancelada el {fmtFechaHora(s.fecha_resolucion)}
                  </>
                )}
              </div>
              {s.comentario && <div className="solicitud-comentario">«{s.comentario}»</div>}
              {pendiente && (resolver || propias) && (
                <Space className="solicitud-acciones" size={8}>
                  {resolver && (
                    <>
                      <Button size="small" type="primary" onClick={() => setRegistrando(s)}>
                        Registrar
                      </Button>
                      <Button size="small" danger onClick={() => setRechazando(s)}>
                        Rechazar
                      </Button>
                    </>
                  )}
                  {propias && (
                    <Popconfirm
                      title="¿Cancelar la solicitud?"
                      okText="Cancelar solicitud"
                      cancelText="Volver"
                      onConfirm={() =>
                        cancelar.mutateAsync(s.id).then(
                          () => message.success('Solicitud cancelada'),
                          (e) => message.error(textoError(e)),
                        )
                      }
                    >
                      <Button size="small">Cancelar</Button>
                    </Popconfirm>
                  )}
                </Space>
              )}
            </div>
          );
        })}
      </div>
      {registrando && <RegistrarModal solicitud={registrando} onClose={() => setRegistrando(null)} />}
      {rechazando && <RechazarModal solicitud={rechazando} onClose={() => setRechazando(null)} />}
    </>
  );
}

/** Registrar la licencia pedida; se pueden ajustar artículo, año y fechas. */
function RegistrarModal({ solicitud, onClose }: { solicitud: SolicitudLicencia; onClose: () => void }) {
  const [form] = Form.useForm();
  const { message } = App.useApp();
  const { registrar } = useAccionesSolicitud();
  const { data: articulos } = useArticulos(solicitud.empleado);
  const actual = { tipo: solicitud.tipo, anio_saldo: solicitud.anio_saldo, clave: claveDe(solicitud) };

  const guardar = async () => {
    const valores = (await form.validateFields()) as { articulo: string; fechas: [Dayjs, Dayjs]; comentario?: string };
    try {
      await registrar.mutateAsync({
        id: solicitud.id,
        ...datosPeriodo(articulos, valores.articulo, valores.fechas, actual),
        comentario: valores.comentario ?? '',
      });
      message.success('Licencia registrada');
      onClose();
    } catch (e) {
      message.error(textoError(e));
    }
  };

  return (
    <Modal
      open
      title={`Registrar licencia de ${solicitud.empleado_nombre}`}
      okText="Registrar"
      onOk={guardar}
      onCancel={onClose}
      confirmLoading={registrar.isPending}
      destroyOnHidden
    >
      <Typography.Paragraph type="secondary">
        Se registra la licencia con estos datos (puede ajustarlos) y aparece en el calendario. Quien la pidió ve el cambio de estado.
      </Typography.Paragraph>
      <Form
        form={form}
        layout="vertical"
        requiredMark="optional"
        initialValues={{ articulo: actual.clave, fechas: [dayjs(solicitud.fecha_desde), dayjs(solicitud.fecha_hasta)] }}
      >
        <CampoPeriodo empleado={solicitud.empleado} articuloActual={{ clave: actual.clave, etiqueta: articuloDe(solicitud) }} />
        {solicitud.descripcion && (
          <Form.Item label="Descripción de la solicitud">
            <Typography.Text>{solicitud.descripcion}</Typography.Text>
          </Form.Item>
        )}
        <Form.Item name="comentario" label="Comentario">
          <Input.TextArea rows={2} maxLength={1000} placeholder="Opcional: lo ve quien hizo la solicitud" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

function RechazarModal({ solicitud, onClose }: { solicitud: SolicitudLicencia; onClose: () => void }) {
  const [comentario, setComentario] = useState('');
  const { message } = App.useApp();
  const { rechazar } = useAccionesSolicitud();
  const guardar = async () => {
    try {
      await rechazar.mutateAsync({ id: solicitud.id, comentario });
      message.success('Solicitud rechazada');
      onClose();
    } catch (e) {
      message.error(textoError(e));
    }
  };
  return (
    <Modal
      open
      title={`Rechazar la solicitud de ${solicitud.empleado_nombre}`}
      okText="Rechazar"
      okButtonProps={{ danger: true }}
      onOk={guardar}
      onCancel={onClose}
      confirmLoading={rechazar.isPending}
    >
      <Typography.Paragraph type="secondary">
        {articuloDe(solicitud)}: {fmtFecha(solicitud.fecha_desde)} al {fmtFecha(solicitud.fecha_hasta)}.
      </Typography.Paragraph>
      <Input.TextArea
        rows={3}
        maxLength={1000}
        value={comentario}
        onChange={(e) => setComentario(e.target.value)}
        placeholder="Motivo del rechazo (opcional, lo ve quien hizo la solicitud)"
      />
    </Modal>
  );
}
