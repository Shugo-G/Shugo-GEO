import { useEffect } from 'react';
import { App, DatePicker, Form, Input, Modal, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { api, erroresDeCampos, mensajeError } from '@/core/api/client';
import { FORMATO_FECHA } from '@/core/utils/format';
import { REPETICIONES, eventosApi, type Evento, type RepeticionEvento } from '@/shared/api/catalogos';
import type { EventoAgenda } from './api';

interface Props {
  /** Día en que se hizo clic (alta) o evento a editar. null = cerrado. */
  abierto: { fecha?: string; evento?: Evento | EventoAgenda } | null;
  onClose: () => void;
}

interface Valores {
  periodo: [Dayjs, Dayjs];
  motivo: string;
  repetir: RepeticionEvento;
  repetir_hasta?: Dayjs | null;
}

/** Alta o edición de un evento agendado desde el calendario. */
export default function EventoFormModal({ abierto, onClose }: Props) {
  const [form] = Form.useForm<Valores>();
  const { message } = App.useApp();
  const guardar = eventosApi.useGuardar();
  const repetir = Form.useWatch('repetir', form);

  useEffect(() => {
    if (!abierto) return;
    form.resetFields();
    const { evento, fecha } = abierto;
    const cargar = (e: Evento) =>
      form.setFieldsValue({
        periodo: [dayjs(e.fecha_desde), dayjs(e.fecha_hasta)],
        motivo: e.motivo,
        repetir: e.repetir ?? '',
        repetir_hasta: e.repetir_hasta ? dayjs(e.repetir_hasta) : null,
      });
    if (!evento) form.setFieldsValue({ periodo: [dayjs(fecha), dayjs(fecha)], repetir: '' });
    else if (evento.repetir) {
      // Desde el calendario llega una ocurrencia: se edita el evento original (todas las repeticiones).
      api
        .get<Evento>(`/calendario/agenda/${evento.id}/`)
        .then((r) => cargar(r.data))
        .catch((e) => message.error(mensajeError(e)));
    } else cargar(evento as Evento);
  }, [abierto, form, message]);

  const onGuardar = async () => {
    const v = await form.validateFields();
    try {
      await guardar.mutateAsync({
        id: abierto?.evento?.id,
        fecha_desde: v.periodo[0].format('YYYY-MM-DD'),
        fecha_hasta: v.periodo[1].format('YYYY-MM-DD'),
        motivo: v.motivo,
        repetir: v.repetir ?? '',
        repetir_hasta: v.repetir && v.repetir_hasta ? v.repetir_hasta.format('YYYY-MM-DD') : null,
      });
      message.success(abierto?.evento ? 'Evento actualizado' : 'Evento agendado');
      onClose();
    } catch (e) {
      const campos = erroresDeCampos(e);
      if (campos.length) form.setFields(campos as never);
      else message.error(mensajeError(e));
    }
  };

  return (
    <Modal
      open={!!abierto}
      title={abierto?.evento ? 'Editar evento' : 'Nuevo evento'}
      onCancel={onClose}
      onOk={onGuardar}
      okText="Guardar"
      confirmLoading={guardar.isPending}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" requiredMark="optional">
        <Form.Item name="periodo" label="Fecha" rules={[{ required: true, message: 'Indique la fecha' }]} extra="Para un solo día, la misma fecha de inicio y fin.">
          <DatePicker.RangePicker format={FORMATO_FECHA} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="motivo" label="Motivo" rules={[{ required: true, whitespace: true, message: 'Indique el motivo' }]} extra="Se guarda en mayúsculas.">
          <Input maxLength={255} placeholder="Por ejemplo: VENCIMIENTO DE CERTIFICADOS USHUAIA.GOB.AR" />
        </Form.Item>
        <Form.Item
          name="repetir"
          label="Repetir"
          extra={abierto?.evento?.repetir ? 'Los cambios se aplican a todas las repeticiones.' : undefined}
        >
          <Select options={REPETICIONES} />
        </Form.Item>
        {repetir && (
          <Form.Item name="repetir_hasta" label="Repetir hasta" extra="Vacío = se repite sin fin.">
            <DatePicker format={FORMATO_FECHA} style={{ width: '100%' }} />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
}
