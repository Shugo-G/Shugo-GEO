/**
 * Pantallas de catálogos configurables. Cada una es una configuración de
 * CrudPage: para agregar un catálogo nuevo alcanza con declarar sus campos
 * y registrar la ruta en ../index.tsx.
 */
import { App, Badge, Button, InputNumber, Popover, Select, Space, Tabs, Tag, Tooltip } from 'antd';
import { CloudDownloadOutlined, FileSearchOutlined, UsergroupAddOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useState } from 'react';
import { api, mensajeError } from '@/core/api/client';
import type { Catalogo, DiaNoLaborable, Opcion } from '@/core/api/types';
import { Can } from '@/core/auth/guards';
import CrudPage, { type CampoCrud } from '@/core/components/CrudPage';
import PageHeader from '@/core/components/PageHeader';
import {
  adicionalesApi,
  cargosApi,
  eventosApi,
  modalidadesApi,
  noLaborablesApi,
  REPETICIONES,
  type Cargo,
  type Evento,
  tiposNovedadApi,
  type Modalidad,
  type TipoNovedad,
} from '@/shared/api/catalogos';
import { insumosApi } from '@/shared/api/patrimonio';
import { estadosLineaApi, proveedoresApi, tiposSimApi } from '@/shared/api/servicios';
import { TipoNovedadSelect } from '@/shared/components/Selects';
import AsignacionMasivaModal from '@/shared/components/AsignacionMasivaModal';
import UsoTipoModal from '../components/UsoTipoModal';

function camposBase<T extends Catalogo>(): CampoCrud<T>[] {
  return [
    { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true },
    { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'textarea' },
  ];
}

function camposFinales<T extends Catalogo>(): CampoCrud<T>[] {
  return [
    { nombre: 'orden', etiqueta: 'Orden', tipo: 'numero', valorInicial: 0, ayuda: 'Posición en listas y menús.' },
    { nombre: 'activo', etiqueta: 'Activo', tipo: 'switch', valorInicial: true },
  ];
}

export function TiposInsumoPage() {
  return (
    <CrudPage<Catalogo>
      titulo="Categoría de insumos"
      recurso={insumosApi}
      permiso="patrimonio.tipoinsumo"
      campos={[...camposBase(), ...camposFinales()]}
    />
  );
}

export function CargosPage() {
  return (
    <CrudPage<Cargo>
      titulo="Cargos"
      recurso={cargosApi}
      permiso="organizacion.cargo"
      campos={[
        ...camposBase<Cargo>(),
        {
          nombre: 'resaltar',
          etiqueta: 'Resaltar',
          tipo: 'switch',
          valorInicial: false,
          ayuda: 'Muestra el cargo en negrita en las tarjetas del Inicio.',
        },
        ...camposFinales<Cargo>(),
      ]}
    />
  );
}

export function AdicionalesPage() {
  return (
    <CrudPage<Catalogo>
      titulo="Adicionales"
      recurso={adicionalesApi}
      permiso="organizacion.adicional"
      campos={[...camposBase(), ...camposFinales()]}
    />
  );
}

export function ModalidadesPage() {
  return (
    <CrudPage<Modalidad>
      titulo="Modalidades de contratación"
      recurso={modalidadesApi}
      permiso="organizacion.modalidadcontratacion"
      campos={[
        ...camposBase<Modalidad>(),
        {
          nombre: 'usa_dni_como_legajo',
          etiqueta: 'Usa DNI como legajo',
          tipo: 'switch',
          valorInicial: false,
          ayuda: 'Si el agente no tiene legajo propio se completa con su DNI.',
        },
        { nombre: 'requiere_fecha_fin', etiqueta: 'Requiere fin de contrato', tipo: 'switch', valorInicial: false },
        {
          nombre: 'etiqueta',
          etiqueta: 'Etiqueta',
          tipo: 'texto',
          ayuda: 'Sigla que se muestra en la esquina de la tarjeta del Inicio (p. ej. PP, CA, CLS, PFL). Se guarda en mayúsculas.',
          renderTabla: (v) => (v ? <Tag>{String(v)}</Tag> : '—'),
        },
        ...camposFinales<Modalidad>(),
      ]}
    />
  );
}

const COMPUTOS: Opcion[] = [
  { value: 'HABILES', label: 'Días hábiles' },
  { value: 'CORRIDOS', label: 'Días corridos' },
];

export function TiposNovedadPage() {
  const { modal } = App.useApp();
  const [usoDe, setUsoDe] = useState<TipoNovedad | null>(null);
  const [acreditar, setAcreditar] = useState<TipoNovedad | null>(null);
  return (
    <>
      <UsoTipoModal tipo={usoDe} onClose={() => setUsoDe(null)} />
      <AsignacionMasivaModal open={!!acreditar} tipoInicial={acreditar} onClose={() => setAcreditar(null)} />
      <CrudPage<TipoNovedad>
      accionesFila={(fila) => (
        <>
          {fila.descuenta_saldo && (
            <Can permiso="vacaciones.add_movimientosaldo">
              <Tooltip title="Acreditar días a todos los empleados (carga masiva)">
                <Button type="text" size="small" icon={<UsergroupAddOutlined />} onClick={() => setAcreditar(fila)} />
              </Tooltip>
            </Can>
          )}
          <Tooltip title="Ver quiénes lo usan">
            <Button type="text" size="small" icon={<FileSearchOutlined />} onClick={() => setUsoDe(fila)} />
          </Tooltip>
        </>
      )}
      onGuardado={(fila, creado) => {
        // Al crear un artículo con saldo (p. ej. "Licencia invierno 2027") se ofrece acreditar días a todos.
        if (creado && fila.descuenta_saldo) {
          modal.confirm({
            title: `¿Acreditar días de "${fila.nombre}" a los empleados?`,
            content: 'Puede asignar ahora la misma cantidad de días a todo el personal activo (o a algunas unidades). También puede hacerlo más tarde desde esta lista o desde Estado de licencias.',
            okText: 'Acreditar ahora',
            cancelText: 'Más tarde',
            onOk: () => setAcreditar(fila),
          });
        }
      }}
      titulo="Artículos de licencia"
      recurso={tiposNovedadApi}
      permiso="novedades.tiponovedad"
      anchoModal={640}
      campos={[
        {
          nombre: 'nombre',
          etiqueta: 'Nombre',
          tipo: 'texto',
          requerido: true,
          renderTabla: (v, fila) => <Badge color={fila.color} text={String(v)} />,
        },
        {
          nombre: 'etiqueta',
          etiqueta: 'Etiqueta',
          tipo: 'texto',
          requerido: true,
          ayuda: 'Nombre corto que se muestra en las tarjetas del Inicio (máx. 20 caracteres, p. ej. ART.36). El nombre completo se ve en la barra de estados.',
        },
        { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'textarea' },
        {
          nombre: 'color',
          etiqueta: 'Color',
          tipo: 'color',
          requerido: true,
          valorInicial: '#1677ff',
          ayuda: 'Con este color se muestra el agente en el Inicio y en el calendario.',
          enTabla: false,
        },
        { nombre: 'computo_dias', etiqueta: 'Cómputo de días', tipo: 'select', opciones: COMPUTOS, valorInicial: 'HABILES', requerido: true },
        {
          nombre: 'descuenta_saldo',
          etiqueta: 'Descuenta saldo',
          tipo: 'switch',
          valorInicial: false,
          ayuda: 'Los días se descuentan del saldo del empleado (como las vacaciones).',
        },
        {
          nombre: 'saldo_de',
          etiqueta: 'Usa el saldo de',
          tipo: 'select',
          componente: <TipoNovedadSelect soloConSaldo placeholder="Saldo propio" />,
          ayuda: 'Comparte la bolsa de días de otro artículo: sus acreditaciones suman a esa bolsa y sus licencias descuentan de ella (p. ej. Licencia invernal → Licencia vacaciones).',
          renderTabla: (_, fila) => fila.saldo_de_nombre ?? (fila.descuenta_saldo ? 'Propio' : '—'),
          orden: 'saldo_de__nombre',
        },
        {
          nombre: 'saldo_por_anio',
          etiqueta: 'Saldo por año',
          tipo: 'switch',
          valorInicial: false,
          ayuda: 'Cada año tiene su propia bolsa de días: las asignaciones (individuales o masivas) van al año indicado y al registrar una licencia se elige de qué año se descuenta. Los años no vencen. Los artículos que usan el saldo de otro heredan esta opción.',
          renderTabla: (v, fila) => (fila.saldo_anual ? <Tag color="blue">{v ? 'Por año' : 'Por año (heredado)'}</Tag> : '—'),
        },
        {
          nombre: 'mostrar_saldo',
          etiqueta: 'Mostrar saldo',
          tipo: 'switch',
          valorInicial: true,
          ayuda: 'Desmarcar para ocultar la bolsa de días de fichas, saldos y reportes (p. ej. una licencia de un año anterior ya consumida). Los datos se conservan.',
          renderTabla: (v, fila) => (fila.descuenta_saldo && !fila.saldo_de ? (v ? 'Sí' : <Tag>Oculto</Tag>) : '—'),
        },
        {
          nombre: 'cantidad_fracciones',
          etiqueta: 'Cantidad de fracciones',
          tipo: 'numero',
          ayuda: 'Máximo de licencias en que se puede tomar la bolsa de días de cada año (p. ej. 3 para la licencia anual). Vacío = sin límite. Los artículos que usan el saldo de otro comparten el límite de esa bolsa.',
          renderTabla: (v, fila) => (fila.saldo_de ? '—' : v ? String(v) : '—'),
        },
        { nombre: 'requiere_documentacion', etiqueta: 'Requiere documentación', tipo: 'switch', valorInicial: false },
        {
          nombre: 'dia_cumpleanios',
          etiqueta: 'Se toma el día del cumpleaños',
          tipo: 'switch',
          valorInicial: false,
          ayuda:
            'Al asignar días (nuevo movimiento o asignación masiva) se registra la licencia automáticamente el día del cumpleaños del agente en el año elegido.',
          renderTabla: (v) => (v ? 'Sí' : '—'),
        },
        {
          nombre: 'permite_sin_fecha_fin',
          etiqueta: 'Permite quedar abierta',
          tipo: 'switch',
          valorInicial: false,
          ayuda: 'Se puede registrar sin fecha de fin (p. ej. ausencia o licencia médica en curso).',
        },
        ...camposFinales<TipoNovedad>(),
      ]}
    />
    </>
  );
}

function CargarFeriados() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [anio, setAnio] = useState(dayjs().year());
  const [cargando, setCargando] = useState(false);

  const cargar = async () => {
    setCargando(true);
    try {
      const { data } = await api.post<{ creados: number; existentes: number }>('/calendario/no-laborables/cargar-nacionales/', { anio });
      message.success(`Feriados ${anio}: ${data.creados} nuevos, ${data.existentes} ya cargados.`);
      qc.invalidateQueries();
    } catch (e) {
      message.error(mensajeError(e));
    } finally {
      setCargando(false);
    }
  };

  return (
    <Can permiso="calendario.add_dianolaborable">
      <Popover
        trigger="click"
        title="Cargar feriados nacionales"
        content={
          <Space>
            <InputNumber value={anio} min={2000} max={2100} onChange={(v) => v && setAnio(v)} />
            <Button type="primary" loading={cargando} onClick={cargar}>
              Cargar
            </Button>
          </Space>
        }
      >
        <Button icon={<CloudDownloadOutlined />}>Feriados nacionales</Button>
      </Popover>
    </Can>
  );
}

export function NoLaborablesPage() {
  const [anio, setAnio] = useState<number>(dayjs().year());
  const { data: tipos = [] } = useQuery({
    queryKey: ['calendario/no-laborables', 'tipos'],
    queryFn: async () => (await api.get<Opcion[]>('/calendario/no-laborables/tipos/')).data,
    staleTime: Infinity,
  });

  return (
    <CrudPage<DiaNoLaborable>
      titulo="Días no laborables"
      recurso={noLaborablesApi}
      permiso="calendario.dianolaborable"
      params={{ anio, ordering: 'fecha' }}
      filtrosExtra={
        <Select
          value={anio}
          onChange={setAnio}
          style={{ width: 110 }}
          options={Array.from({ length: 5 }, (_, i) => dayjs().year() + 1 - i).map((a) => ({ value: a, label: a }))}
        />
      }
      accionesExtra={<CargarFeriados />}
      campos={[
        { nombre: 'fecha', etiqueta: 'Fecha', tipo: 'fecha', requerido: true },
        {
          nombre: 'tipo',
          etiqueta: 'Tipo',
          tipo: 'select',
          opciones: tipos,
          requerido: true,
          valorInicial: 'ASUETO',
          renderTabla: (_, fila) => <Tag>{fila.tipo_display}</Tag>,
        },
        { nombre: 'motivo', etiqueta: 'Motivo', tipo: 'texto', requerido: true, ayuda: 'Se guarda en mayúsculas.' },
        { nombre: 'norma', etiqueta: 'Resolución / decreto', tipo: 'texto', ayuda: 'Número de la norma que lo otorga, si corresponde.' },
        { nombre: 'observaciones', etiqueta: 'Observaciones', tipo: 'textarea' },
      ]}
    />
  );
}

/** Eventos agendados: sólo informativos, se ven en el calendario y en el aviso del Inicio. */
export function EventosPage() {
  const [anio, setAnio] = useState<number>(dayjs().year());
  return (
    <CrudPage<Evento>
      titulo="Eventos"
      recurso={eventosApi}
      permiso="calendario.evento"
      params={{ desde: `${anio}-01-01`, hasta: `${anio}-12-31`, ordering: 'fecha_desde' }}
      filtrosExtra={
        <Select
          value={anio}
          onChange={setAnio}
          style={{ width: 110 }}
          options={Array.from({ length: 5 }, (_, i) => dayjs().year() + 1 - i).map((a) => ({ value: a, label: a }))}
        />
      }
      campos={[
        { nombre: 'fecha_desde', etiqueta: 'Desde', tipo: 'fecha', requerido: true },
        { nombre: 'fecha_hasta', etiqueta: 'Hasta', tipo: 'fecha', requerido: true, ayuda: 'Para un solo día, la misma fecha que "Desde".' },
        {
          nombre: 'motivo',
          etiqueta: 'Motivo',
          tipo: 'texto',
          requerido: true,
          ayuda: 'Por ejemplo: VENCIMIENTO DE CERTIFICADOS USHUAIA.GOB.AR. Se guarda en mayúsculas.',
        },
        {
          nombre: 'repetir',
          etiqueta: 'Repetir',
          tipo: 'select',
          opciones: REPETICIONES,
          valorInicial: '',
          ayuda: 'Repite la fecha seleccionada todos los meses o todos los años.',
          renderTabla: (_, fila) => (fila.repetir ? <Tag color="purple">{fila.repetir_display}</Tag> : '—'),
        },
        {
          nombre: 'repetir_hasta',
          etiqueta: 'Repetir hasta',
          tipo: 'fecha',
          ayuda: 'Sólo si se repite. Vacío = se repite sin fin.',
        },
      ]}
    />
  );
}

/** Catálogos del módulo Servicios: proveedores, tipos de SIM y estados del servicio. */
export function CategoriaServiciosPage() {
  const catalogo = (titulo: string, recurso: typeof proveedoresApi, permiso: string) => (
    <CrudPage<Catalogo> embebida titulo={titulo} recurso={recurso} permiso={permiso} campos={[...camposBase(), ...camposFinales()]} />
  );
  return (
    <>
      <PageHeader titulo="Categoría de servicios" />
      <Tabs
        items={[
          { key: 'proveedores', label: 'Proveedores', children: catalogo('Proveedor', proveedoresApi, 'servicios.proveedor') },
          { key: 'sim', label: 'SIM', children: catalogo('Tipo de SIM', tiposSimApi, 'servicios.tiposim') },
          {
            key: 'estados',
            label: 'Estados del servicio',
            children: (
              <CrudPage<Catalogo & { oculta: boolean }>
                embebida
                titulo="Estado del servicio"
                recurso={estadosLineaApi as never}
                permiso="servicios.estadolinea"
                campos={[
                  ...camposBase<Catalogo & { oculta: boolean }>(),
                  {
                    nombre: 'oculta',
                    etiqueta: 'Se oculta del listado',
                    tipo: 'switch',
                    valorInicial: false,
                    ayuda: 'Las líneas móviles y sitios de internet con este estado no aparecen en los listados (p. ej. Dada de baja). Se pueden ver filtrando por el estado.',
                  },
                  ...camposFinales<Catalogo & { oculta: boolean }>(),
                ]}
              />
            ),
          },
        ]}
      />
    </>
  );
}
