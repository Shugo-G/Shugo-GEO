import { Input, Select, Table, Tag, Tooltip } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/core/api/client';
import { crearRecurso } from '@/core/api/crud';
import CrudPage from '@/core/components/CrudPage';
import { fmtFechaHora } from '@/core/utils/format';

interface UsuarioSistema {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  is_active: boolean;
  roles: number[];
  roles_nombres: string[];
  password?: string;
  /** Ajuste del acceso por módulo ({módulo: nivel}); los que no figuran usan lo que da el rol. */
  accesos: Record<string, NivelAcceso>;
  last_login: string | null;
}

type NivelAcceso = 'ninguno' | 'lectura' | 'escritura';

interface ModulosAcceso {
  modulos: { clave: string; nombre: string }[];
  niveles: { value: NivelAcceso; label: string }[];
}

function useModulos() {
  return useQuery({
    queryKey: ['auth/usuarios', 'modulos'],
    queryFn: async () => (await api.get<ModulosAcceso>('/auth/usuarios/modulos/')).data,
    staleTime: Infinity,
  });
}

const COLOR_NIVEL: Record<NivelAcceso, string> = { ninguno: 'red', lectura: 'blue', escritura: 'green' };

/** Matriz módulo × nivel. "Según el rol" quita el ajuste de ese módulo. */
function AccesosEditor({ value = {}, onChange }: { value?: Record<string, NivelAcceso>; onChange?: (v: Record<string, NivelAcceso>) => void }) {
  const { data } = useModulos();
  const cambiar = (modulo: string, nivel?: NivelAcceso) => {
    const nuevo = { ...value };
    if (nivel) nuevo[modulo] = nivel;
    else delete nuevo[modulo];
    onChange?.(nuevo);
  };
  return (
    <Table
      size="small"
      rowKey="clave"
      pagination={false}
      dataSource={data?.modulos ?? []}
      columns={[
        { title: 'Módulo', dataIndex: 'nombre' },
        {
          title: 'Acceso',
          width: 210,
          render: (_, m) => (
            <Select
              size="small"
              style={{ width: '100%' }}
              value={value[m.clave] ?? ''}
              onChange={(v) => cambiar(m.clave, (v || undefined) as NivelAcceso | undefined)}
              options={[{ value: '', label: 'Según el rol' }, ...(data?.niveles ?? [])]}
            />
          ),
        },
      ]}
    />
  );
}

/** Resumen de los ajustes en la tabla de usuarios. */
function AccesosResumen({ accesos }: { accesos: Record<string, NivelAcceso> }) {
  const { data } = useModulos();
  const claves = Object.keys(accesos ?? {});
  if (!claves.length) return <>Según el rol</>;
  return (
    <>
      {claves.map((c) => (
        <Tooltip key={c} title={data?.niveles.find((n) => n.value === accesos[c])?.label}>
          <Tag color={COLOR_NIVEL[accesos[c]]} bordered={false}>
            {data?.modulos.find((m) => m.clave === c)?.nombre.split(' ')[0] ?? c}
          </Tag>
        </Tooltip>
      ))}
    </>
  );
}

const usuariosApi = crearRecurso<UsuarioSistema>('auth/usuarios');

function RolesSelect(props: { value?: number[]; onChange?: (v: number[]) => void }) {
  const { data = [] } = useQuery({
    queryKey: ['auth/roles'],
    queryFn: async () => (await api.get<{ id: number; name: string }[]>('/auth/roles/')).data,
  });
  return <Select mode="multiple" options={data.map((r) => ({ value: r.id, label: r.name }))} placeholder="Seleccione uno o más roles" {...props} />;
}

export default function UsuariosPage() {
  return (
    <CrudPage<UsuarioSistema>
      titulo="Usuarios"
      recurso={usuariosApi}
      permiso="accounts.user"
      anchoModal={680}
      campos={[
        { nombre: 'username', etiqueta: 'Usuario', tipo: 'texto', requerido: true },
        { nombre: 'first_name', etiqueta: 'Nombre', tipo: 'texto' },
        { nombre: 'last_name', etiqueta: 'Apellido', tipo: 'texto' },
        { nombre: 'email', etiqueta: 'Email', tipo: 'texto', enTabla: false },
        {
          nombre: 'roles',
          etiqueta: 'Roles',
          tipo: 'select',
          requerido: true,
          componente: <RolesSelect />,
          renderTabla: (_, u) => u.roles_nombres.map((r) => <Tag key={r}>{r}</Tag>),
        },
        {
          nombre: 'password',
          etiqueta: 'Contraseña',
          tipo: 'texto',
          enTabla: false,
          componente: <Input.Password autoComplete="new-password" />,
          ayuda: 'Obligatoria al crear. Al editar, dejar vacía para no modificarla.',
        },
        {
          nombre: 'accesos',
          etiqueta: 'Acceso por módulo',
          tipo: 'select',
          valorInicial: {},
          componente: <AccesosEditor />,
          ayuda: 'Ajusta, sólo para este usuario, el acceso a cada módulo: reemplaza lo que da el rol en ese módulo (Sin acceso, Lectura o Lectura y escritura).',
          renderTabla: (_, u) => <AccesosResumen accesos={u.accesos} />,
        },
        { nombre: 'is_active', etiqueta: 'Activo', tipo: 'switch', valorInicial: true },
        {
          nombre: 'last_login',
          etiqueta: 'Último ingreso',
          tipo: 'texto',
          soloTabla: true,
          renderTabla: (v) => fmtFechaHora(v as string | null),
        },
      ]}
    />
  );
}
