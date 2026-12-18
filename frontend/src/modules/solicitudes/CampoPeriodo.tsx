import { Alert, DatePicker, Form, Select, Typography } from 'antd';
import type { Dayjs } from 'dayjs';
import { FORMATO_FECHA, aApi } from '@/core/utils/format';
import { etiquetaArticulo, useArticulos, useDiasPeriodo, type ArticuloDisponible } from './api';

/**
 * Artículo (sólo los que tienen días disponibles para el agente) y período, con la
 * cantidad de días que se computan. Campos del formulario: `articulo` (clave) y `fechas`.
 */
export default function CampoPeriodo({ empleado, articuloActual }: { empleado?: number; articuloActual?: { clave: string; etiqueta: string } }) {
  const form = Form.useFormInstance();
  const clave = Form.useWatch('articulo', form) as string | undefined;
  const fechas = Form.useWatch('fechas', form) as [Dayjs, Dayjs] | null | undefined;
  const { data: articulos = [], isFetching } = useArticulos(empleado);
  const articulo = articulos.find((a) => a.clave === clave);
  const { data: dias } = useDiasPeriodo(articulo?.tipo_id, aApi(fechas?.[0]), aApi(fechas?.[1]));
  const excede = !!articulo && dias != null && dias > articulo.disponible;

  const opciones = articulos.map((a) => ({ value: a.clave, label: etiquetaArticulo(a) }));
  if (articuloActual && !articulos.some((a) => a.clave === articuloActual.clave)) {
    opciones.unshift({ value: articuloActual.clave, label: `${articuloActual.etiqueta} · sin días disponibles` });
  }

  return (
    <>
      <Form.Item name="articulo" label="Artículo de licencia" rules={[{ required: true, message: 'Elija el artículo' }]}>
        <Select
          placeholder={empleado ? 'Artículos con días disponibles' : 'Elija primero el agente'}
          disabled={!empleado}
          loading={isFetching}
          options={opciones}
          notFoundContent={empleado && !isFetching ? 'El agente no tiene días disponibles' : undefined}
        />
      </Form.Item>
      {empleado && !isFetching && !articulos.length && !articuloActual && (
        <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="El agente no tiene días disponibles en ningún artículo." />
      )}
      <Form.Item
        name="fechas"
        label="Período"
        rules={[{ required: true, message: 'Indique desde y hasta' }]}
        validateStatus={excede || dias === 0 ? 'error' : undefined}
        help={
          articulo && dias != null ? (
            excede ? (
              `Son ${dias} días (${articulo.computo.toLowerCase()}) y dispone de ${articulo.disponible}.`
            ) : dias === 0 ? (
              'El período no tiene días que se computen para este artículo.'
            ) : (
              <Typography.Text type="secondary">
                {dias} {dias === 1 ? 'día' : 'días'} ({articulo.computo.toLowerCase()}) de {articulo.disponible} disponibles.
              </Typography.Text>
            )
          ) : undefined
        }
      >
        <DatePicker.RangePicker format={FORMATO_FECHA} style={{ width: '100%' }} />
      </Form.Item>
    </>
  );
}

/** Datos del artículo elegido para enviar a la API. */
export function datosPeriodo(articulos: ArticuloDisponible[] | undefined, clave: string, fechas: [Dayjs, Dayjs], actual?: { tipo: number; anio_saldo: number | null; clave: string }) {
  const articulo = articulos?.find((a) => a.clave === clave);
  const tipo = articulo?.tipo_id ?? (actual?.clave === clave ? actual.tipo : undefined);
  const anio_saldo = articulo ? articulo.anio : actual?.clave === clave ? actual.anio_saldo : null;
  return { tipo, anio_saldo, fecha_desde: aApi(fechas[0]), fecha_hasta: aApi(fechas[1]) };
}
