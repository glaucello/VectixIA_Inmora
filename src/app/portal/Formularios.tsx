'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { IconoAviso } from '@/components/Iconos';
import { ErrorApi, post } from '@/lib/api';

// Formularios de la cuenta del portal. Hablan solo con /api/v1/portal/*.

const mensajeDe = (e: unknown) => (e instanceof ErrorApi ? e.message : 'No pudimos conectar con el servidor. Probá de nuevo.');
const texto = (f: FormData, k: string) => String(f.get(k) ?? '');
const enviarA = <T,>(url: string, cuerpo: unknown) => post<T>(url, cuerpo, { sinRenovar: true });

function useEnvio() {
  const [error, setError] = useState<{ mensaje: string; codigo: string; campos?: Record<string, string> } | null>(null);
  const [enviando, setEnviando] = useState(false);
  async function accion(fn: () => Promise<void>) {
    setError(null);
    setEnviando(true);
    try {
      await fn();
    } catch (e) {
      setError({
        mensaje: mensajeDe(e),
        codigo: e instanceof ErrorApi ? e.codigo : 'red',
        campos: e instanceof ErrorApi && e.campos ? Object.fromEntries(e.campos.map((c) => [c.campo, c.mensaje])) : undefined,
      });
    } finally {
      setEnviando(false);
    }
  }
  return { error, enviando, accion };
}

function Aviso({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <div className="aviso" role="alert" id={id}>
      <IconoAviso />
      <span>{children}</span>
    </div>
  );
}

function Hecho({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => h.current?.focus(), []);
  return (
    <>
      <h1 ref={h} tabIndex={-1}>
        {titulo}
      </h1>
      {children}
    </>
  );
}

/**
 * Token del enlace del correo: viene en el fragmento (#t=...), que el navegador nunca manda al
 * servidor. Se lee una vez y se borra de la barra de direcciones (no queda en el historial).
 * undefined mientras se arma en el servidor; null si el enlace no lo trae.
 */
let tokenCapturado: string | null = null;
function leerToken(): string | null {
  const t = new URLSearchParams(window.location.hash.slice(1)).get('t');
  if (t) {
    tokenCapturado = t;
    window.history.replaceState(null, '', window.location.pathname);
  }
  return tokenCapturado;
}
const sinSuscripcion = () => () => {};
const useTokenDelEnlace = () => useSyncExternalStore(sinSuscripcion, leerToken, () => undefined);

function Campo({ etiqueta, error, ayuda, ...props }: { etiqueta: string; error?: string; ayuda?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const desc = [error && `${id}-e`, ayuda && !error && `${id}-a`].filter(Boolean).join(' ') || undefined;
  return (
    <label className="fld">
      {etiqueta}
      <input {...props} aria-invalid={error ? true : undefined} aria-describedby={desc} />
      {ayuda && !error && (
        <span className="ayuda" id={`${id}-a`}>
          {ayuda}
        </span>
      )}
      {error && (
        <span className="error" id={`${id}-e`}>
          {error}
        </span>
      )}
    </label>
  );
}

export function Ingresar() {
  const router = useRouter();
  const { error, enviando, accion } = useEnvio();
  const [email, setEmail] = useState('');
  const [reenviado, setReenviado] = useState(false);

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    setEmail(texto(f, 'email'));
    setReenviado(false);
    void accion(async () => {
      await enviarA('/api/v1/portal/ingresar', { email: texto(f, 'email'), clave: texto(f, 'clave') });
      router.replace('/portal/mi-cuenta');
      router.refresh();
    });
  };
  const reenviar = () =>
    void accion(async () => {
      await enviarA('/api/v1/portal/reenviar', { email });
      setReenviado(true);
    });

  return (
    <>
      <h1>Ingresá a tu cuenta</h1>
      {error && (
        <Aviso>
          {error.mensaje}
          {error.codigo === 'email_sin_verificar' && (
            <>
              {' '}
              <button type="button" className="enlace" onClick={reenviar} disabled={enviando}>
                Mandarme otro enlace
              </button>
            </>
          )}
        </Aviso>
      )}
      {reenviado && <p className="aviso-ok" role="status">Listo: si tu cuenta está pendiente, te llega un enlace nuevo en unos minutos.</p>}
      <form method="post" onSubmit={enviar} noValidate>
        <Campo etiqueta="Correo" name="email" type="email" autoComplete="email" required autoFocus />
        <Campo etiqueta="Contraseña" name="clave" type="password" autoComplete="current-password" required />
        <button className="btn p" type="submit" disabled={enviando}>
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
      <p className="pie">
        <Link href="/portal/recuperar">Olvidé mi contraseña</Link>
        <span>
          ¿No tenés cuenta? <Link href="/portal/registro">Creala acá</Link>
        </span>
      </p>
    </>
  );
}

export function Registro() {
  const { error, enviando, accion } = useEnvio();
  const [enviadoA, setEnviadoA] = useState<string | null>(null);
  const c = error?.campos ?? {};

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    void accion(async () => {
      await enviarA('/api/v1/portal/registro', {
        nombre: texto(f, 'nombre'),
        apellido: texto(f, 'apellido') || null,
        email: texto(f, 'email'),
        clave: texto(f, 'clave'),
        aceptaPolitica: f.get('politica') === 'on',
        aceptaComunicaciones: f.get('comunicaciones') === 'on',
      });
      setEnviadoA(texto(f, 'email'));
    });
  };

  if (enviadoA)
    return (
      <Hecho titulo="Revisá tu correo">
        <p>
          Te mandamos un enlace a <strong>{enviadoA}</strong> para confirmar la cuenta. Vence en 24 horas.
        </p>
        <p className="note">Si no aparece en unos minutos, mirá en la carpeta de correo no deseado.</p>
        <Link className="btn" href="/portal/ingresar">
          Ir a ingresar
        </Link>
      </Hecho>
    );

  return (
    <>
      <h1>Creá tu cuenta</h1>
      <p className="note">Guardá búsquedas y propiedades, y seguí tus consultas.</p>
      {error && <Aviso>{error.mensaje}</Aviso>}
      <form method="post" onSubmit={enviar} noValidate>
        <div className="fila-2">
          <Campo etiqueta="Nombre" name="nombre" autoComplete="given-name" required autoFocus error={c.nombre} />
          <Campo etiqueta="Apellido (opcional)" name="apellido" autoComplete="family-name" error={c.apellido} />
        </div>
        <Campo etiqueta="Correo" name="email" type="email" autoComplete="email" required error={c.email} />
        <Campo etiqueta="Contraseña" name="clave" type="password" autoComplete="new-password" minLength={10} required ayuda="Al menos 10 caracteres." error={c.clave} />
        <label className="check">
          <input type="checkbox" name="politica" required aria-invalid={c.aceptaPolitica ? true : undefined} />
          <span>Acepto la política de privacidad y el tratamiento de mis datos para gestionar mi cuenta y mis consultas.</span>
        </label>
        {c.aceptaPolitica && <span className="error-campo">{c.aceptaPolitica}</span>}
        <label className="check">
          <input type="checkbox" name="comunicaciones" />
          <span>Quiero recibir novedades y propiedades por correo (opcional).</span>
        </label>
        <button className="btn p" type="submit" disabled={enviando}>
          {enviando ? 'Creando…' : 'Crear cuenta'}
        </button>
      </form>
      <p className="pie">
        <span>
          ¿Ya tenés cuenta? <Link href="/portal/ingresar">Ingresá</Link>
        </span>
      </p>
    </>
  );
}

export function Verificar() {
  const router = useRouter();
  const token = useTokenDelEnlace();
  const [fallo, setFallo] = useState<string | null>(null);
  const usado = useRef(false);

  useEffect(() => {
    if (!token || usado.current) return;
    usado.current = true; // un solo intento: el enlace es de un solo uso
    enviarA('/api/v1/portal/verificar', { token })
      .then(() => {
        router.replace('/portal/mi-cuenta?bienvenida=1');
        router.refresh();
      })
      .catch((e) => setFallo(mensajeDe(e)));
  }, [token, router]);

  const mensaje = token === null ? 'Al enlace le falta una parte. Abrilo de nuevo desde el correo.' : fallo;
  if (!mensaje) return <h1 aria-live="polite">Confirmando tu correo…</h1>;
  return (
    <Hecho titulo="No pudimos confirmar el correo">
      <Aviso>{mensaje}</Aviso>
      <p className="note">Ingresá con tu correo y contraseña: si la cuenta sigue pendiente, vas a poder pedir otro enlace.</p>
      <Link className="btn p" href="/portal/ingresar">
        Ir a ingresar
      </Link>
    </Hecho>
  );
}

export function PedirRecuperacion() {
  const { error, enviando, accion } = useEnvio();
  const [enviadoA, setEnviadoA] = useState<string | null>(null);

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    void accion(async () => {
      await enviarA('/api/v1/portal/recuperar', { email: texto(f, 'email') });
      setEnviadoA(texto(f, 'email'));
    });
  };

  if (enviadoA)
    return (
      <Hecho titulo="Revisá tu correo">
        <p>
          Si <strong>{enviadoA}</strong> tiene una cuenta, te llega un enlace para elegir una contraseña nueva. Vence en 60 minutos.
        </p>
        <Link className="btn" href="/portal/ingresar">
          Volver a ingresar
        </Link>
      </Hecho>
    );

  return (
    <>
      <h1>Recuperá tu contraseña</h1>
      <p className="note">Escribí el correo de tu cuenta y te mandamos un enlace para elegir una contraseña nueva.</p>
      {error && <Aviso>{error.mensaje}</Aviso>}
      <form method="post" onSubmit={enviar} noValidate>
        <Campo etiqueta="Correo" name="email" type="email" autoComplete="email" required autoFocus error={error?.campos?.email} />
        <button className="btn p" type="submit" disabled={enviando}>
          {enviando ? 'Enviando…' : 'Mandarme el enlace'}
        </button>
      </form>
      <p className="pie">
        <Link href="/portal/ingresar">Volver a ingresar</Link>
      </p>
    </>
  );
}

export function NuevaClave() {
  const router = useRouter();
  const token = useTokenDelEnlace();
  const { error, enviando, accion } = useEnvio();
  const [distintas, setDistintas] = useState(false);

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const clave = texto(f, 'clave');
    setDistintas(clave !== texto(f, 'repetida'));
    if (clave !== texto(f, 'repetida')) return;
    void accion(async () => {
      await enviarA('/api/v1/portal/recuperar/confirmar', { token, clave });
      router.replace('/portal/mi-cuenta?clave=1');
      router.refresh();
    });
  };

  if (token === undefined) return null;
  if (!token || error?.codigo === 'enlace_invalido')
    return (
      <Hecho titulo="El enlace no sirve">
        <Aviso>{error?.mensaje ?? 'Al enlace le falta una parte. Abrilo de nuevo desde el correo.'}</Aviso>
        <Link className="btn p" href="/portal/recuperar">
          Pedir un enlace nuevo
        </Link>
      </Hecho>
    );

  return (
    <>
      <h1>Elegí tu contraseña nueva</h1>
      {error && <Aviso>{error.mensaje}</Aviso>}
      <form method="post" onSubmit={enviar} noValidate>
        <Campo etiqueta="Contraseña nueva" name="clave" type="password" autoComplete="new-password" minLength={10} required autoFocus ayuda="Al menos 10 caracteres." error={error?.campos?.clave} />
        <Campo etiqueta="Repetí la contraseña" name="repetida" type="password" autoComplete="new-password" required error={distintas ? 'Las contraseñas no coinciden.' : undefined} />
        <button className="btn p" type="submit" disabled={enviando}>
          {enviando ? 'Guardando…' : 'Guardar e ingresar'}
        </button>
      </form>
    </>
  );
}

export function Salir() {
  const router = useRouter();
  const { error, enviando, accion } = useEnvio();
  return (
    <>
      {error && <Aviso>{error.mensaje}</Aviso>}
      <button
        type="button"
        className="btn"
        disabled={enviando}
        onClick={() =>
          void accion(async () => {
            await enviarA('/api/v1/portal/salir', undefined);
            router.replace('/portal/ingresar');
            router.refresh();
          })
        }
      >
        {enviando ? 'Cerrando…' : 'Cerrar sesión'}
      </button>
    </>
  );
}
