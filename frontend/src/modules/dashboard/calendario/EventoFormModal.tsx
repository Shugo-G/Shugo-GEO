import { useEffect } from 'react';
import { App, DatePicker, Form, Input, Modal } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { erroresDeCampos, mensajeError } from '@/core/api/client';
import { FORMATO_FECHA } from '@/core/utils/format';
import { eventosApi, type Evento } from '@/shared/api/catalogos';

interface Props {
  /** Día en que se hizo clic (alta) o evento a editar. null = cerrado. */
  abierto: { fecha?: string; evento?: Evento } | null;
  onClose: () => void;
}

interface Valores {
  periodo: [Dayjs, Dayjs];
  motivo: string;
}

/** Alta o edición de un evento agendado desde el calendario. */
export default function EventoFormModal({ abierto, onClose }: Props) {
  const [form] = Form.useForm<Valores>();
  const { message } = App.useApp();
  const guardar = eventosApi.useGuardar();

  useEffect(() => {
    if (!abierto) return;
    form.resetFields();
    const { evento, fecha } = abierto;
    form.setFieldsValue(
      evento
        ? { periodo: [dayjs(evento.fecha_desde), dayjs(evento.fecha_hasta)], motivo: evento.motivo }
        : { periodo: [dayjs(fecha), dayjs(fecha)] },
    );
  }, [abierto, form]);

  const onGuardar = async () => {
    const v = await form.validateFields();
    try {
      await guardar.mutateAsync({
        id: abierto?.evento?.id,
        fecha_desde: v.periodo[0].format('YYYY-MM-DD'),
        fecha_hasta: v.periodo[1].format('YYYY-MM-DD'),
        motivo: v.motivo,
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
      </Form>
    </Modal>
  );
}
