import { App, Button, Form, Input, Select } from 'antd';
import type { Dayjs } from 'dayjs';
import CampoPeriodo, { datosPeriodo } from './CampoPeriodo';
import { useAccionesSolicitud, useArticulos, useEmpleados } from './api';
import { textoError } from './utils';

export default function NuevaSolicitud({ onCreada }: { onCreada: () => void }) {
  const [form] = Form.useForm();
  const { message } = App.useApp();
  const empleado = Form.useWatch('empleado', form) as number | undefined;
  const { data: empleados = [], isLoading } = useEmpleados(true);
  const { data: articulos } = useArticulos(empleado);
  const { crear } = useAccionesSolicitud();

  const enviar = async (valores: { empleado: number; articulo: string; fechas: [Dayjs, Dayjs]; descripcion?: string }) => {
    try {
      await crear.mutateAsync({
        empleado: valores.empleado,
        ...datosPeriodo(articulos, valores.articulo, valores.fechas),
        descripcion: valores.descripcion ?? '',
      });
      message.success('Solicitud enviada: queda pendiente hasta que se registre.');
      form.resetFields();
      onCreada();
    } catch (e) {
      message.error(textoError(e));
    }
  };

  return (
    <Form form={form} layout="vertical" requiredMark="optional" onFinish={enviar}>
      <Form.Item name="empleado" label="Agente" rules={[{ required: true, message: 'Elija el agente' }]}>
        <Select
          showSearch
          optionFilterProp="label"
          loading={isLoading}
          placeholder="Buscar agente"
          options={empleados.map((e) => ({ value: e.id, label: e.nombre }))}
          onChange={() => form.setFieldsValue({ articulo: undefined })}
        />
      </Form.Item>
      <CampoPeriodo empleado={empleado} />
      <Form.Item name="descripcion" label="Descripción">
        <Input.TextArea rows={3} maxLength={1000} placeholder="Opcional" />
      </Form.Item>
      <Button type="primary" htmlType="submit" loading={crear.isPending} block>
        Enviar solicitud
      </Button>
    </Form>
  );
}
