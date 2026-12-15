'use client';
/* eslint-disable @next/next/no-img-element -- logo PNG aprobado, se muestra tal cual */

import { useEffect, useId, useRef, useState } from 'react';
import { IconoAviso } from '@/components/Iconos';
import { ErrorApi, post } from '@/lib/api';

type Paso = 'clave' | 'nueva-clave' | 'mfa' | 'alta' | 'codigos';

interface Alta {
  secreto: string;
  qrSvg: string;
  email: string;
}

function Aviso({ children }: { children: React.ReactNode }) {
  return (
    <div className="aviso" role="alert">
      <IconoAviso />
      <span>{children}</span>
    </div>
  );
}

const mensajeDe = (e: unknown) => (e instanceof ErrorApi ? e.message : 'No pudimos conectar con el servidor. Probá de nuevo.');

/** Desde la app instalada se entra a Mi día (si la persona no hace visitas, esa página la lleva al panel). */
const irA = (destino: string) => window.location.assign(destino === '/panel' && window.matchMedia('(display-mode: standalone)').matches ? '/hoy' : destino);

export type Continuar = 'cambiar-clave' | 'mfa' | 'alta-mfa';

/**
 * `continuar`: la contraseña ya se aceptó en otra pantalla (el ingreso del portal con datos del equipo)
 * y el ingreso sigue en ese paso. Si el paso venció, el servidor responde paso_vencido y se vuelve al inicio.
 */
export function FlujoAcceso({ logo, marca, continuar }: { logo: string; marca: string; continuar?: Continuar }) {
  const [paso, setPaso] = useState<Paso>(continuar === 'mfa' ? 'mfa' : continuar === 'cambiar-clave' ? 'nueva-clave' : 'clave');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [alta, setAlta] = useState<Alta | null>(null);
  const [codigos, setCodigos] = useState<string[]>([]);
  const [destino, setDestino] = useState('/panel');
  const [usarRecuperacion, setUsarRecuperacion] = useState(false);
  const idError = useId();
  const titulo = useRef<HTMLHeadingElement>(null);

  // Al cambiar de paso, el foco va al título: los lectores de pantalla anuncian el paso nuevo.
  // Al cargar se respeta el foco del primer campo (correo, o el código si se llega con la contraseña ya aceptada).
  const pasoAnterior = useRef(paso);
  useEffect(() => {
    if (pasoAnterior.current === paso) return;
    pasoAnterior.current = paso;
    titulo.current?.focus();
  }, [paso]);

  useEffect(() => {
    if (!continuar) return;
    window.history.replaceState(null, '', '/login'); // al recargar, empieza de nuevo
    if (continuar === 'alta-mfa') void accion(() => seguir('alta-mfa'));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar
  }, []);

  async function accion(fn: () => Promise<void>) {
    setError(null);
    setEnviando(true);
    try {
      await fn();
    } catch (e) {
      if (e instanceof ErrorApi && e.codigo === 'paso_vencido') {
        setPaso('clave');
        setUsarRecuperacion(false);
      }
      setError(mensajeDe(e));
    } finally {
      setEnviando(false);
    }
  }

  const enviarClave = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    void accion(async () => {
      const r = await post<{ siguiente: 'cambiar-clave' | 'mfa' | 'alta-mfa' }>(
        '/api/v1/auth/login',
        { email: String(f.get('email') ?? ''), clave: String(f.get('clave') ?? '') },
        { sinRenovar: true },
      );
      await seguir(r.siguiente);
    });
  };

  async function seguir(siguiente: 'cambiar-clave' | 'mfa' | 'alta-mfa') {
    if (siguiente === 'cambiar-clave') setPaso('nueva-clave');
    else if (siguiente === 'mfa') setPaso('mfa');
    else {
      setAlta(await post<Alta>('/api/v1/auth/mfa/alta', undefined, { sinRenovar: true }));
      setPaso('alta');
    }
  }

  // Primer ingreso con contraseña temporal: elegir la propia (PLAN.md 4.20).
  const elegirClave = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const nueva = String(f.get('nueva') ?? '');
    if (nueva !== String(f.get('repetida') ?? '')) {
      setError('Las dos contraseñas no coinciden.');
      return;
    }
    void accion(async () => {
      const r = await post<{ siguiente: 'mfa' | 'alta-mfa' }>('/api/v1/auth/clave', { nueva }, { sinRenovar: true });
      await seguir(r.siguiente);
    });
  };

  const enviarCodigo = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const cuerpo = usarRecuperacion
      ? { codigoRecuperacion: String(f.get('recuperacion') ?? '') }
      : { codigo: String(f.get('codigo') ?? '').replace(/\s/g, '') };
    void accion(async () => {
      const r = await post<{ destino: string }>('/api/v1/auth/mfa', cuerpo, { sinRenovar: true });
      irA(r.destino);
    });
  };

  const confirmarAlta = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    void accion(async () => {
      const r = await post<{ codigosRecuperacion: string[]; destino: string }>(
        '/api/v1/auth/mfa/alta/confirmar',
        { codigo: String(f.get('codigo') ?? '').replace(/\s/g, '') },
        { sinRenovar: true },
      );
      setCodigos(r.codigosRecuperacion);
      setDestino(r.destino);
      setPaso('codigos');
    });
  };

  const campoError = error ? { 'aria-invalid': true as const, 'aria-describedby': idError } : {};
  const avisoError = error ? (
    <div id={idError}>
      <Aviso>{error}</Aviso>
    </div>
  ) : null;

  return (
    <section className="card" aria-live="polite">
      <img className="logo" src={logo} alt={marca} />

      {paso === 'clave' && (
        <>
          <h1 ref={titulo} tabIndex={-1}>
            Iniciá sesión en el backoffice
          </h1>
          {avisoError}
          <form method="post" onSubmit={enviarClave} noValidate>
            <label className="fld">
              Correo
              <input name="email" type="email" autoComplete="username" required autoFocus {...campoError} />
            </label>
            <label className="fld">
              Contraseña
              <input name="clave" type="password" autoComplete="current-password" required {...campoError} />
            </label>
            <button className="btn p" type="submit" disabled={enviando}>
              {enviando ? 'Verificando…' : 'Continuar'}
            </button>
          </form>
          <p className="pie">
            <a href="/login/recuperar">Olvidé mi contraseña</a>
          </p>
        </>
      )}

      {paso === 'nueva-clave' && (
        <>
          <h1 ref={titulo} tabIndex={-1}>
            Elegí tu contraseña
          </h1>
          <p className="note">Entraste con una contraseña temporal. Elegí una propia de al menos 12 caracteres; después vas a configurar la verificación en dos pasos.</p>
          {avisoError}
          <form method="post" onSubmit={elegirClave} noValidate>
            <label className="fld">
              Contraseña nueva
              <input name="nueva" type="password" autoComplete="new-password" minLength={12} required autoFocus {...campoError} />
            </label>
            <label className="fld">
              Repetí la contraseña
              <input name="repetida" type="password" autoComplete="new-password" minLength={12} required {...campoError} />
            </label>
            <button className="btn p" type="submit" disabled={enviando}>
              {enviando ? 'Guardando…' : 'Guardar y continuar'}
            </button>
          </form>
        </>
      )}

      {paso === 'mfa' && (
        <>
          <ol className="pasos" aria-label="Pasos">
            <li>1. Contraseña</li>
            <li className="on" aria-current="step">
              2. Código
            </li>
          </ol>
          <h1 ref={titulo} tabIndex={-1}>
            Verificación en dos pasos
          </h1>
          {avisoError}
          <form method="post" onSubmit={enviarCodigo} noValidate>
            {usarRecuperacion ? (
              <label className="fld">
                Código de recuperación
                <input name="recuperacion" autoComplete="off" placeholder="XXXXX-XXXXX" required autoFocus {...campoError} />
              </label>
            ) : (
              <label className="fld">
                Código de 6 números de tu app de autenticación
                <input
                  className="codigo"
                  name="codigo"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={7}
                  required
                  autoFocus
                  {...campoError}
                />
              </label>
            )}
            <button className="btn p" type="submit" disabled={enviando}>
              {enviando ? 'Verificando…' : 'Ingresar'}
            </button>
          </form>
          <button
            type="button"
            className="linkbtn"
            onClick={() => {
              setUsarRecuperacion(!usarRecuperacion);
              setError(null);
            }}
          >
            {usarRecuperacion ? 'Usar el código de la app' : 'No tengo el teléfono: usar un código de recuperación'}
          </button>
        </>
      )}

      {paso === 'alta' && alta && (
        <>
          <ol className="pasos" aria-label="Pasos">
            <li>1. Contraseña</li>
            <li className="on" aria-current="step">
              2. Configurar
            </li>
            <li>3. Códigos</li>
          </ol>
          <h1 ref={titulo} tabIndex={-1}>
            Configurá la verificación en dos pasos
          </h1>
          <p className="note">
            Es obligatoria para todos los usuarios. Escaneá el código con una app de autenticación (Google Authenticator,
            Microsoft Authenticator u otra compatible) y escribí el código de 6 números que te muestra.
          </p>
          {/* SVG generado en el servidor por la librería qrcode a partir de datos propios. */}
          <div className="qr" role="img" aria-label={`Código QR para ${alta.email}`} dangerouslySetInnerHTML={{ __html: alta.qrSvg }} />
          <details>
            <summary className="linkbtn">No puedo escanear: ver la clave para cargarla a mano</summary>
            <p className="secreto">{alta.secreto.replace(/(.{4})/g, '$1 ').trim()}</p>
          </details>
          {avisoError}
          <form method="post" onSubmit={confirmarAlta} noValidate>
            <label className="fld">
              Código de 6 números
              <input
                className="codigo"
                name="codigo"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={7}
                required
                {...campoError}
              />
            </label>
            <button className="btn p" type="submit" disabled={enviando}>
              {enviando ? 'Verificando…' : 'Activar y continuar'}
            </button>
          </form>
        </>
      )}

      {paso === 'codigos' && (
        <>
          <ol className="pasos" aria-label="Pasos">
            <li>1. Contraseña</li>
            <li>2. Configurar</li>
            <li className="on" aria-current="step">
              3. Códigos
            </li>
          </ol>
          <h1 ref={titulo} tabIndex={-1}>
            Guardá tus códigos de recuperación
          </h1>
          <p className="note">
            Sirven para entrar si perdés el teléfono. Cada código se usa una sola vez. Guardalos en un lugar seguro: no los vamos a
            volver a mostrar.
          </p>
          <ul className="codigos" aria-label="Códigos de recuperación">
            {codigos.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <div className="row">
            <button type="button" className="btn sm" onClick={() => void navigator.clipboard?.writeText(codigos.join('\n'))}>
              Copiar
            </button>
          </div>
          <button type="button" className="btn p" onClick={() => irA(destino)}>
            Ya los guardé, entrar
          </button>
        </>
      )}
    </section>
  );
}
