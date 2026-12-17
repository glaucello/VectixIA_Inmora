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

const MENSAJES_GOOGLE: Record<string, string> = {
  google_cancelado: 'Cancelaste el ingreso con Google.',
  google_sin_email: 'Tu cuenta de Google no tiene un correo verificado. Registrate con correo y contraseña.',
  google_otra_cuenta: 'Tu correo ya está vinculado a otra cuenta de Google. Ingresá con tu contraseña.',
  cuenta_inactiva: 'Esta cuenta está desactivada. Escribinos si necesitás ayuda.',
};
export const mensajeGoogle = (codigo: string) => MENSAJES_GOOGLE[codigo] ?? 'No pudimos completar el ingreso con Google. Probá de nuevo.';

/** "Continuar con Google": un enlace común (la ruta redirige a Google y vuelve con la sesión abierta). */
function OpcionGoogle({ registro = false, siguiente }: { registro?: boolean; siguiente?: string }) {
  return (
    <>
      <a className="btn google" href={`/api/v1/portal/google${siguiente ? `?siguiente=${encodeURIComponent(siguiente)}` : ''}`}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
          <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.6 10.7l7.9-6.1z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
        </svg>
        Continuar con Google
      </a>
      <p className="note">{registro ? 'Con Google no hace falta contraseña ni confirmar el correo. ' : ''}Al continuar con Google aceptás la política de privacidad.</p>
      <div className="separador" role="separator">
        <span>o con tu correo</span>
      </div>
    </>
  );
}

export function Ingresar({ conGoogle = false, errorGoogle = null, siguiente = '/mi-cuenta' }: { conGoogle?: boolean; errorGoogle?: string | null; siguiente?: string }) {
  const router = useRouter();
  const { error, enviando, accion } = useEnvio();
  const [email, setEmail] = useState('');
  const [reenviado, setReenviado] = useState(false);

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    setEmail(texto(f, 'email'));
    setReenviado(false);
    const datos = { email: texto(f, 'email'), clave: texto(f, 'clave') };
    void accion(async () => {
      try {
        await enviarA('/api/v1/portal/ingresar', datos);
      } catch (e) {
        if (!(e instanceof ErrorApi && e.codigo === 'cuenta_equipo')) throw e;
        // Una sola puerta: son los datos de alguien del equipo, así que sigue el ingreso del panel
        // (contraseña ya aceptada) y pasa directo al código, sin volver a escribir nada.
        const r = await enviarA<{ siguiente: string }>('/api/v1/auth/login', datos);
        router.replace(`/login?continuar=${r.siguiente}`);
        await new Promise(() => {}); // el botón queda en "Ingresando…" hasta que cambia la página
      }
      router.replace(siguiente);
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
      {errorGoogle && !error && <Aviso>{mensajeGoogle(errorGoogle)}</Aviso>}
      {conGoogle && <OpcionGoogle siguiente={siguiente} />}
      {error && (
        <Aviso>
          {error.mensaje}
          {error.codigo === 'cuenta_equipo' && (
            <>
              {' '}
              <a className="enlace" href="/login">
                Ir al panel
              </a>
            </>
          )}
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
      {/* El equipo usa otra cuenta: sin esto, prueban acá con su usuario y "no existe". */}
      <p className="pie equipo">
        ¿Sos del equipo de la inmobiliaria? <a href="/login">Ingresá al panel</a>
      </p>
    </>
  );
}

export function Registro({ conGoogle = false }: { conGoogle?: boolean }) {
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
      {conGoogle && <OpcionGoogle registro />}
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
        router.replace('/mi-cuenta?bienvenida=1');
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
      <p className="pie equipo">
        ¿Sos del equipo de la inmobiliaria? <a href="/login/recuperar">Recuperá la contraseña del panel</a>
      </p>
    </>
  );
}

export function NuevaClave({ titulo = 'Elegí tu contraseña nueva', destino = '/mi-cuenta?clave=1' }: { titulo?: string; destino?: string } = {}) {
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
      router.replace(destino);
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
      <h1>{titulo}</h1>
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
