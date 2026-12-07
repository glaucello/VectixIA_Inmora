'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { EstadoChip, type TipoEstado } from '@/components/EstadoChip';
import { Dialogo } from '@/components/ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import type { Alcance } from '@/dominio/permisos';
import {
  LARGOS_USUARIO as L,
  NOMBRE_ALCANCE,
  NOMBRE_MODULO,
  conAlcance,
  type EstadoUsuario,
  type PermisoCatalogo,
  type RolGestion,
  type Sucursal,
  type UsuarioGestion,
} from '@/dominio/usuarios';
import { borrar, patch, post } from '@/lib/api';

interface Props {
  yo: number;
  usuarios: UsuarioGestion[];
  roles: RolGestion[];
  permisos: PermisoCatalogo[];
  sucursales: Sucursal[];
}

const ESTADO: Record<EstadoUsuario, [TipoEstado, string]> = {
  activo: ['positivo', 'Activo'],
  invitado: ['en-curso', 'Invitado'],
  desactivado: ['negativo', 'Desactivado'],
};

const fecha = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Nunca';

export function UsuariosRoles({ yo, usuarios, roles, permisos, sucursales }: Props) {
  const router = useRouter();
  const [pestana, setPestana] = useState<'usuarios' | 'roles'>('usuarios');
  const [aviso, setAviso] = useState<string | null>(null);
  const hecho = (m: string) => {
    setAviso(m);
    router.refresh();
  };

  return (
    <>
      <div className="bar">
        <div>
          <h1 className="pt">Usuarios y roles</h1>
          <p className="note">Quién entra al sistema y qué puede hacer cada uno. Los cambios rigen desde el próximo clic de esa persona.</p>
        </div>
      </div>

      <p className="sr-only" role="status">
        {aviso}
      </p>
      {aviso && (
        <div className="aviso-ok" aria-hidden="true">
          {aviso}
        </div>
      )}

      <div className="tabs" role="tablist" aria-label="Usuarios y roles">
        {(
          [
            ['usuarios', `Usuarios (${usuarios.length})`],
            ['roles', `Roles (${roles.length})`],
          ] as const
        ).map(([k, t]) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`tab-${k}`}
            aria-selected={pestana === k}
            aria-controls={`panel-${k}`}
            className={pestana === k ? 'on' : undefined}
            onClick={() => setPestana(k)}
          >
            {t}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${pestana}`} aria-labelledby={`tab-${pestana}`}>
        {pestana === 'usuarios' ? (
          <Usuarios yo={yo} usuarios={usuarios} roles={roles} sucursales={sucursales} hecho={hecho} />
        ) : (
          <Roles roles={roles} permisos={permisos} hecho={hecho} />
        )}
      </div>
    </>
  );
}

// ---------- Usuarios ----------

type Hecho = (m: string) => void;

function Usuarios({ yo, usuarios, roles, sucursales, hecho }: { yo: number; usuarios: UsuarioGestion[]; roles: RolGestion[]; sucursales: Sucursal[]; hecho: Hecho }) {
  const [editando, setEditando] = useState<UsuarioGestion | 'nuevo' | null>(null);
  const [clave, setClave] = useState<{ nombre: string; email: string; clave: string; motivo: 'alta' | 'restablecer' } | null>(null);
  const accion = useEnvio();
  const nombreRol = useMemo(() => new Map(roles.map((r) => [r.clave, r.nombre])), [roles]);

  const desactivar = (x: UsuarioGestion, activo: boolean) => {
    if (!activo && !window.confirm(`¿Desactivar a ${x.nombre}? Se cierran sus sesiones y no puede volver a entrar hasta que lo reactives.`)) return;
    void accion.enviar(async () => {
      await post(`/api/v1/usuarios/${x.id}/activo`, { activo });
      hecho(activo ? `${x.nombre} puede volver a entrar.` : `${x.nombre} quedó desactivado.`);
    });
  };
  const restablecer = (x: UsuarioGestion) => {
    if (!window.confirm(`¿Restablecer el acceso de ${x.nombre}? Se genera una contraseña temporal, se cierran sus sesiones y vuelve a configurar la verificación en dos pasos.`)) return;
    void accion.enviar(async () => {
      const r = await post<{ claveTemporal: string }>(`/api/v1/usuarios/${x.id}/restablecer`);
      setClave({ nombre: x.nombre, email: x.email, clave: r.claveTemporal, motivo: 'restablecer' });
      hecho(`Acceso de ${x.nombre} restablecido.`);
    });
  };

  return (
    <section className="card" aria-labelledby="tit-usuarios">
      <header>
        <h2 id="tit-usuarios">Equipo</h2>
        <button type="button" className="btn sm dk" onClick={() => setEditando('nuevo')}>
          + Invitar usuario
        </button>
      </header>
      {accion.error && <AvisoError>{accion.error}</AvisoError>}
      <div className="tw">
        <table>
          <thead>
            <tr>
              <th scope="col">Persona</th>
              <th scope="col">Roles</th>
              <th scope="col">Sucursal</th>
              <th scope="col">Estado</th>
              <th scope="col">Último ingreso</th>
              <th scope="col">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((x) => {
              const [tipo, texto] = ESTADO[x.estado];
              return (
                <tr key={x.id}>
                  <td>
                    <b className="persona">{x.nombre}</b>
                    {x.id === yo && <span className="note"> (vos)</span>}
                    <div className="note">{x.email}</div>
                    {x.esSoporte && <EstadoChip tipo="pendiente">Soporte VectixIA</EstadoChip>}
                  </td>
                  <td>{x.roles.map((r) => nombreRol.get(r) ?? r).join(', ') || <span className="note">Sin rol</span>}</td>
                  <td>{x.sucursal}</td>
                  <td>
                    <EstadoChip tipo={tipo}>{texto}</EstadoChip>
                    {x.estado === 'activo' && !x.mfaActivo && <div className="note">Sin verificación en dos pasos</div>}
                  </td>
                  <td className="note">{fecha(x.ultimoAcceso)}</td>
                  <td>
                    <div className="acciones fin">
                      {!x.esSoporte && (
                        <button type="button" className="btn sm" disabled={accion.enviando} onClick={() => setEditando(x)}>
                          Editar<span className="sr-only"> a {x.nombre}</span>
                        </button>
                      )}
                      {!x.esSoporte && x.id !== yo && x.estado !== 'desactivado' && (
                        <button type="button" className="btn sm" disabled={accion.enviando} onClick={() => restablecer(x)}>
                          Restablecer acceso<span className="sr-only"> de {x.nombre}</span>
                        </button>
                      )}
                      {x.id !== yo && (
                        <button type="button" className="btn sm" disabled={accion.enviando} onClick={() => desactivar(x, x.estado === 'desactivado')}>
                          {x.estado === 'desactivado' ? 'Reactivar' : 'Desactivar'}
                          <span className="sr-only"> a {x.nombre}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialogo abierto={editando !== null} titulo={editando === 'nuevo' ? 'Invitar usuario' : `Editar a ${editando?.nombre ?? ''}`} onCerrar={() => setEditando(null)}>
        {editando !== null && (
          <FormUsuario
            usuario={editando === 'nuevo' ? null : editando}
            esYo={editando !== 'nuevo' && editando.id === yo}
            roles={roles.filter((r) => r.asignable)}
            sucursales={sucursales}
            alCancelar={() => setEditando(null)}
            alGuardar={(r) => {
              setEditando(null);
              if (r.clave) setClave({ nombre: r.nombre, email: r.email, clave: r.clave, motivo: 'alta' });
              hecho(r.clave ? `${r.nombre} fue invitado.` : `Cambios de ${r.nombre} guardados.`);
            }}
          />
        )}
      </Dialogo>

      <Dialogo abierto={clave !== null} titulo="Contraseña temporal" onCerrar={() => setClave(null)}>
        {clave && <ClaveTemporal {...clave} alCerrar={() => setClave(null)} />}
      </Dialogo>
    </section>
  );
}

function FormUsuario(p: {
  usuario: UsuarioGestion | null;
  esYo: boolean;
  roles: RolGestion[];
  sucursales: Sucursal[];
  alCancelar: () => void;
  alGuardar: (r: { nombre: string; email: string; clave?: string }) => void;
}) {
  const f = useEnvio();
  const u = p.usuario;
  const [elegidos, setElegidos] = useState<string[]>(u?.roles ?? ['agente']);
  const conmutar = (clave: string) => setElegidos((x) => (x.includes(clave) ? x.filter((c) => c !== clave) : [...x, clave]));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        const datos = {
          nombre: String(d.get('nombre') ?? ''),
          email: String(d.get('email') ?? ''),
          telefono: String(d.get('telefono') ?? '') || null,
          matricula: String(d.get('matricula') ?? '') || null,
          sucursalId: Number(d.get('sucursalId')),
          roles: elegidos,
        };
        void f.enviar(async () => {
          if (u) {
            await patch(`/api/v1/usuarios/${u.id}`, datos);
            p.alGuardar({ nombre: datos.nombre, email: datos.email });
          } else {
            const r = await post<{ claveTemporal: string }>('/api/v1/usuarios', datos);
            p.alGuardar({ nombre: datos.nombre, email: datos.email, clave: r.claveTemporal });
          }
        });
      }}
    >
      <Campo etiqueta="Nombre y apellido" nombre="nombre" required maxLength={L.nombre} defaultValue={u?.nombre} autoComplete="off" error={f.campos.nombre} />
      <Campo
        tipo="email"
        etiqueta="Correo"
        nombre="email"
        required
        maxLength={L.email}
        defaultValue={u?.email}
        autoComplete="off"
        error={f.campos.email}
        ayuda="Es el usuario para entrar al sistema."
      />
      <div className="g2-igual">
        <Campo tipo="tel" etiqueta="Teléfono (opcional)" nombre="telefono" maxLength={L.telefono} defaultValue={u?.telefono ?? ''} error={f.campos.telefono} />
        <Campo etiqueta="Matrícula (opcional)" nombre="matricula" maxLength={L.matricula} defaultValue={u?.matricula ?? ''} error={f.campos.matricula} />
      </div>
      <Campo
        tipo="select"
        etiqueta="Sucursal"
        nombre="sucursalId"
        defaultValue={String(u?.sucursalId ?? p.sucursales[0]?.id ?? '')}
        opciones={p.sucursales.map((s) => ({ valor: String(s.id), texto: s.nombre }))}
        error={f.campos.sucursalId}
      />
      <fieldset className="grupo">
        <legend>Roles</legend>
        <ul className="ck">
          {p.roles.map((r) => {
            const bloqueado = p.esYo && r.clave === 'admin' && elegidos.includes('admin');
            return (
              <li key={r.clave}>
                <input id={`rol-${r.clave}`} type="checkbox" checked={elegidos.includes(r.clave)} disabled={bloqueado} onChange={() => conmutar(r.clave)} />
                <label htmlFor={`rol-${r.clave}`}>
                  <span>
                    {r.nombre}
                    {r.descripcion && <span className="note rol-desc">{r.descripcion}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        {p.esYo && elegidos.includes('admin') && <span className="ayuda">No podés quitarte a vos mismo el rol de administrador.</span>}
        {f.campos.roles && <span className="error">{f.campos.roles}</span>}
      </fieldset>
      {!u && <p className="note">Al guardar te mostramos una contraseña temporal. En su primer ingreso la persona elige la suya y configura la verificación en dos pasos.</p>}
      {f.error && <AvisoError>{f.error}</AvisoError>}
      <div className="acciones">
        <button type="button" className="btn" onClick={p.alCancelar}>
          Cancelar
        </button>
        <button type="submit" className="btn p" disabled={f.enviando || !elegidos.length}>
          {f.enviando ? 'Guardando…' : u ? 'Guardar cambios' : 'Invitar'}
        </button>
      </div>
    </form>
  );
}

function ClaveTemporal(p: { nombre: string; email: string; clave: string; motivo: 'alta' | 'restablecer'; alCerrar: () => void }) {
  const [copiada, setCopiada] = useState(false);
  return (
    <div className="cuerpo">
      <p>
        {p.motivo === 'alta' ? 'Pasale a' : 'Nueva contraseña temporal para'} <b>{p.nombre}</b> ({p.email}) esta contraseña por un medio seguro. <b>No se vuelve a mostrar.</b>
      </p>
      <p className="clave-temporal" translate="no">
        {p.clave}
      </p>
      <p className="note">Al entrar con ella, el sistema le pide elegir su propia contraseña y configurar la verificación en dos pasos.</p>
      <p className="sr-only" role="status">
        {copiada ? 'Contraseña copiada.' : ''}
      </p>
      <div className="acciones">
        <button
          type="button"
          className="btn"
          onClick={() =>
            void navigator.clipboard.writeText(p.clave).then(
              () => setCopiada(true),
              () => setCopiada(false),
            )
          }
        >
          {copiada ? 'Copiada' : 'Copiar'}
        </button>
        <button type="button" className="btn p" onClick={p.alCerrar}>
          Listo
        </button>
      </div>
    </div>
  );
}

// ---------- Roles ----------

function Roles({ roles, permisos, hecho }: { roles: RolGestion[]; permisos: PermisoCatalogo[]; hecho: Hecho }) {
  const [abierto, setAbierto] = useState<RolGestion | 'nuevo' | null>(null);
  const accion = useEnvio();

  return (
    <section className="card" aria-labelledby="tit-roles">
      <header>
        <h2 id="tit-roles">Roles</h2>
        <button type="button" className="btn sm dk" onClick={() => setAbierto('nuevo')}>
          + Nuevo rol
        </button>
      </header>
      <p className="note">Una persona puede tener varios roles: suma los permisos de todos. Los seis roles del sistema no se borran ni se renombran.</p>
      {accion.error && <AvisoError>{accion.error}</AvisoError>}
      <ul className="roles">
        {roles.map((r) => (
          <li key={r.id}>
            <div className="manual-txt">
              <b>{r.nombre}</b>
              {r.descripcion && <span className="note">{r.descripcion}</span>}
              <span className="note">
                {r.permisos.length} {r.permisos.length === 1 ? 'permiso' : 'permisos'} · {r.usuarios} {r.usuarios === 1 ? 'persona activa' : 'personas activas'}
              </span>
            </div>
            <span>{r.deSistema ? <EstadoChip tipo="pendiente">Del sistema</EstadoChip> : <EstadoChip tipo="en-curso">Propio</EstadoChip>}</span>
            <div className="acciones fin">
              <button type="button" className="btn sm" onClick={() => setAbierto(r)}>
                {r.permisosFijos ? 'Ver permisos' : 'Editar'}
                <span className="sr-only"> {r.nombre}</span>
              </button>
              {!r.deSistema && (
                <button
                  type="button"
                  className="btn sm"
                  disabled={accion.enviando}
                  onClick={() => {
                    if (!window.confirm(`¿Borrar el rol "${r.nombre}"?`)) return;
                    void accion.enviar(async () => {
                      await borrar(`/api/v1/roles/${r.id}`);
                      hecho(`Rol "${r.nombre}" borrado.`);
                    });
                  }}
                >
                  Borrar<span className="sr-only"> {r.nombre}</span>
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <Dialogo
        ancho
        abierto={abierto !== null}
        titulo={abierto === 'nuevo' ? 'Nuevo rol' : abierto?.permisosFijos ? `Permisos de ${abierto.nombre}` : `Editar ${abierto?.nombre ?? ''}`}
        onCerrar={() => setAbierto(null)}
      >
        {abierto !== null && (
          <FormRol
            rol={abierto === 'nuevo' ? null : abierto}
            permisos={permisos}
            alCancelar={() => setAbierto(null)}
            alGuardar={(nombre) => {
              setAbierto(null);
              hecho(abierto === 'nuevo' ? `Rol "${nombre}" creado.` : `Rol "${nombre}" guardado.`);
            }}
          />
        )}
      </Dialogo>
    </section>
  );
}

function FormRol(p: { rol: RolGestion | null; permisos: PermisoCatalogo[]; alCancelar: () => void; alGuardar: (nombre: string) => void }) {
  const f = useEnvio();
  const { rol } = p;
  const soloLectura = !!rol?.permisosFijos;
  const [elegidos, setElegidos] = useState<Map<string, Alcance>>(() => new Map((rol?.permisos ?? []).map((x) => [x.permiso, x.alcance])));
  const modulos = useMemo(() => {
    const m = new Map<string, PermisoCatalogo[]>();
    for (const x of p.permisos) m.set(x.modulo, [...(m.get(x.modulo) ?? []), x]);
    return [...m];
  }, [p.permisos]);

  const conmutar = (clave: string, alcanceInicial: Alcance) =>
    setElegidos((m) => {
      const n = new Map(m);
      if (n.has(clave)) n.delete(clave);
      else n.set(clave, alcanceInicial);
      return n;
    });
  const cambiarAlcance = (clave: string, a: Alcance) => setElegidos((m) => new Map(m).set(clave, a));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (soloLectura) return p.alCancelar();
        const d = new FormData(e.currentTarget);
        const nombre = rol?.deSistema ? rol.nombre : String(d.get('nombre') ?? '');
        void f.enviar(async () => {
          const cuerpo = {
            nombre,
            descripcion: rol?.deSistema ? rol.descripcion : String(d.get('descripcion') ?? '') || null,
            permisos: [...elegidos].map(([permiso, alcance]) => ({ permiso, alcance })),
          };
          if (rol) await patch(`/api/v1/roles/${rol.id}`, cuerpo);
          else await post('/api/v1/roles', cuerpo);
          p.alGuardar(nombre);
        });
      }}
    >
      {rol?.deSistema ? (
        <p className="note">
          {rol.descripcion}
          {soloLectura && (rol.clave === 'admin' ? ' El administrador tiene siempre todos los permisos.' : ' Los permisos de soporte los define VectixIA.')}
        </p>
      ) : (
        <div className="g2-igual">
          <Campo etiqueta="Nombre del rol" nombre="nombre" required maxLength={L.nombreRol} defaultValue={rol?.nombre} error={f.campos.nombre} placeholder="Ej.: Agente junior" />
          <Campo etiqueta="Descripción (opcional)" nombre="descripcion" maxLength={L.descripcionRol} defaultValue={rol?.descripcion ?? ''} error={f.campos.descripcion} />
        </div>
      )}
      {!soloLectura && rol?.deSistema && rol.usuarios > 0 && (
        <p className="note">
          Hay {rol.usuarios} {rol.usuarios === 1 ? 'persona' : 'personas'} con este rol: el cambio les rige desde su próximo clic.
        </p>
      )}

      <div className="permisos">
        {modulos.map(([modulo, lista]) => (
          <fieldset key={modulo} className="grupo">
            <legend>{NOMBRE_MODULO[modulo] ?? modulo}</legend>
            <ul className="ck">
              {lista.map((x) => {
                const marcado = elegidos.has(x.clave);
                const id = `perm-${x.clave}`;
                return (
                  <li key={x.clave}>
                    <input id={id} type="checkbox" checked={marcado} disabled={soloLectura} onChange={() => conmutar(x.clave, conAlcance(modulo) ? 'propios' : 'todos')} />
                    <label htmlFor={id}>{x.descripcion}</label>
                    {conAlcance(modulo) && marcado && (
                      <select
                        aria-label={`Alcance de "${x.descripcion}"`}
                        value={elegidos.get(x.clave)}
                        disabled={soloLectura}
                        onChange={(e) => cambiarAlcance(x.clave, e.currentTarget.value as Alcance)}
                      >
                        {(Object.keys(NOMBRE_ALCANCE) as Alcance[]).map((a) => (
                          <option key={a} value={a}>
                            {NOMBRE_ALCANCE[a]}
                          </option>
                        ))}
                      </select>
                    )}
                  </li>
                );
              })}
            </ul>
          </fieldset>
        ))}
      </div>

      {f.error && <AvisoError>{f.error}</AvisoError>}
      <div className="acciones">
        {soloLectura ? (
          <button type="button" className="btn p" onClick={p.alCancelar}>
            Cerrar
          </button>
        ) : (
          <>
            <button type="button" className="btn" onClick={p.alCancelar}>
              Cancelar
            </button>
            <button type="submit" className="btn p" disabled={f.enviando}>
              {f.enviando ? 'Guardando…' : rol ? 'Guardar rol' : 'Crear rol'}
            </button>
          </>
        )}
      </div>
    </form>
  );
}
