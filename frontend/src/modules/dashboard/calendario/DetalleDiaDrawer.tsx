import { Link } from 'react-router-dom';
import { Alert, App, Badge, Button, Divider, Drawer, Empty, List, Popconfirm, Space, Statistic, Tag, Typography } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { mensajeError } from '@/core/api/client';
import { usePermiso } from '@/core/auth/AuthContext';
import { eventosApi } from '@/shared/api/catalogos';
import dayjs from 'dayjs';
import { fmtFecha } from '@/core/utils/format';
import { COLOR_ACTIVO } from '@/app/theme';
import IconoPersona from '@/shared/components/IconoPersona';
import { COLOR_CUMPLEANIOS, colorEvento, type EventoAgenda, type EventoNovedad } from './api';
import type { InfoDia } from './dias';

interface Props {
  info: InfoDia | null;
  total: number;
  ordenArticulos: number[];
  /** Apagado: sólo se muestran el feriado y los eventos del día. */
  mostrarLicencias: boolean;
  onClose: () => void;
  /** Agendar un evento ese día, o editar uno existente. */
  onEvento: (datos: { fecha?: string; evento?: EventoAgenda }) => void;
}

/** Quiénes no están un día determinado, agrupados por artículo de licencia. */
export default function DetalleDiaDrawer({ info, total, ordenArticulos, mostrarLicencias, onClose, onEvento }: Props) {
  const { message } = App.useApp();
  const puedeAgregar = usePermiso('calendario.add_evento');
  const puedeEditar = usePermiso('calendario.change_evento');
  const puedeEliminar = usePermiso('calendario.delete_evento');
  const eliminar = eventosApi.useEliminar();
  const grupos = new Map<number, EventoNovedad[]>();
  (mostrarLicencias ? info?.novedades ?? [] : []).forEach((n) => grupos.set(n.tipo_id, [...(grupos.get(n.tipo_id) ?? []), n]));
  const ordenados = [...grupos.entries()].sort(([a], [b]) => ordenArticulos.indexOf(a) - ordenArticulos.indexOf(b));
  const fecha = info ? dayjs(info.fecha).format('dddd D [de] MMMM [de] YYYY') : '';
  const titulo = fecha.charAt(0).toUpperCase() + fecha.slice(1);

  return (
    <Drawer
      open={!!info}
      onClose={onClose}
      width={440}
      title={titulo}
      extra={
        puedeAgregar &&
        info && (
          <Button size="small" icon={<PlusOutlined />} onClick={() => onEvento({ fecha: info.fecha })}>
            Agregar evento
          </Button>
        )
      }
    >
      {info && (
        <>
          {info.noLaborable && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message={`${info.noLaborable.tipo_display}: ${info.noLaborable.motivo}`}
              description={info.noLaborable.norma || undefined}
            />
          )}
          {!info.laborable && !info.noLaborable && <Alert type="info" showIcon message="Fin de semana" style={{ marginBottom: 16 }} />}
          {info.eventos.map((e) => (
            <Alert
              key={`${e.id}-${e.fecha_desde}`}
              type="info"
              showIcon
              style={{ marginBottom: 12, borderColor: `${colorEvento(e)}55`, background: `${colorEvento(e)}0d` }}
              message={e.motivo}
              description={
                [
                  e.finalizacion_servicio ? 'Finalización de un servicio tercerizado (se modifica desde Servicios › Tercerizados)' : '',
                  e.fecha_desde !== e.fecha_hasta ? `Del ${fmtFecha(e.fecha_desde)} al ${fmtFecha(e.fecha_hasta)}` : '',
                  e.repetir === 'MENSUAL' ? 'Se repite todos los meses' : e.repetir === 'ANUAL' ? 'Se repite todos los años' : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || undefined
              }
              action={
                // La finalización de un tercerizado se sincroniza con el servicio: no se edita acá.
                !e.finalizacion_servicio && (
                  <Space size={0}>
                    {puedeEditar && <Button type="text" size="small" icon={<EditOutlined />} onClick={() => onEvento({ evento: e })} />}
                    {puedeEliminar && (
                      <Popconfirm
                        title={e.repetir ? '¿Eliminar el evento y todas sus repeticiones?' : '¿Eliminar el evento?'}
                        onConfirm={() => eliminar.mutateAsync(e.id).catch((err) => message.error(mensajeError(err)))}
                      >
                        <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    )}
                  </Space>
                )
              }
            />
          ))}
          {info.cumpleanios.length > 0 && (
            <Alert
              showIcon
              icon={<span style={{ fontSize: 18 }}>🎂</span>}
              style={{ marginBottom: 12, borderColor: `${COLOR_CUMPLEANIOS}55`, background: `${COLOR_CUMPLEANIOS}0d` }}
              message={info.cumpleanios.length === 1 ? 'Cumpleaños' : `Cumpleaños (${info.cumpleanios.length})`}
              description={info.cumpleanios.map((c) => (
                <div key={c.empleado_id}>
                  <Link to={`/personal/${c.empleado_id}`}>{c.empleado}</Link> · {c.edad} años
                </div>
              ))}
            />
          )}
          {mostrarLicencias && info.laborable && (
            <div style={{ display: 'flex', gap: 32, marginBottom: 8 }}>
              <Statistic title="Trabajando" value={total - info.ausentes} suffix={`/ ${total}`} valueStyle={{ color: COLOR_ACTIVO }} />
              <Statistic title="Ausentes" value={info.ausentes} valueStyle={{ color: info.ausentes ? '#f5222d' : undefined }} />
            </div>
          )}
          {mostrarLicencias && info.laborable && !info.novedades.length && <Empty description="Todo el personal está disponible" />}
          {mostrarLicencias && !info.laborable && info.novedades.length > 0 && (
            <Typography.Text type="secondary">Licencias en curso ese día ({info.novedades.length}):</Typography.Text>
          )}
          {ordenados.map(([tipoId, novedades]) => (
            <div key={tipoId}>
              <Divider orientation="left" plain style={{ margin: '12px 0 4px' }}>
                <Badge color={novedades[0].color} text={`${novedades[0].tipo} (${novedades.length})`} />
              </Divider>
              <List
                size="small"
                dataSource={[...novedades].sort((a, b) => a.empleado.localeCompare(b.empleado))}
                renderItem={(n) => (
                  <List.Item>
                    <List.Item.Meta
                      avatar={<IconoPersona color={n.color} tamanio={40} />}
                      title={<Link to={`/personal/${n.empleado_id}`}>{n.empleado}</Link>}
                      description={
                        <>
                          <div>{n.unidad}</div>
                          <div>
                            <Typography.Text type="secondary">
                              {fmtFecha(n.desde)} → {n.hasta ? fmtFecha(n.hasta) : <Tag color="red" bordered={false}>abierta</Tag>}
                            </Typography.Text>
                          </div>
                          {n.motivo && <Typography.Text type="secondary">{n.motivo}</Typography.Text>}
                        </>
                      }
                    />
                  </List.Item>
                )}
              />
            </div>
          ))}
        </>
      )}
    </Drawer>
  );
}
