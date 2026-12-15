'use client';
/* eslint-disable @next/next/no-img-element -- logo PNG aprobado, se muestra tal cual */

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { AvisoError, Campo, useEnvio } from '@/components/ui/Formulario';
import { ErrorApi, post } from '@/lib/api';

// "Olvidé mi contraseña" del panel del equipo: pedir el enlace y elegir la contraseña nueva.
// El token llega en el fragmento (#t=…): se lee una vez y se borra de la barra de direcciones.

const MIN_CLAVE = 12;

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

function Tarjeta({ logo, marca, children }: { logo: string; marca: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <img className="logo" src={logo} alt={marca} />
      {children}
    </section>
  );
}

export function PedirRecuperacion({ logo, marca }: { logo: string; marca: string }) {
  const f = useEnvio();
  const [enviadoA, setEnviadoA] = useState<string | null>(null);

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const email = String(new FormData(ev.currentTarget).get('email') ?? '').trim();
    void f.enviar(async () => {
      await post('/api/v1/auth/recuperar', { email }, { sinRenovar: true });
      setEnviadoA(email);
    });
  };

  if (enviadoA)
    return (
      <Tarjeta logo={logo} marca={marca}>
        <h1>Revisá tu correo</h1>
        <p role="status">
          Si <strong>{enviadoA}</strong> es de alguien del equipo, te llega un enlace para elegir una contraseña nueva. Vence en 60 minutos. Si no aparece, mirá en correo no deseado.
        </p>
        <Link className="btn" href="/login">
          Volver a ingresar
        </Link>
      </Tarjeta>
    );

  return (
    <Tarjeta logo={logo} marca={marca}>
      <h1>Recuperá tu contraseña del panel</h1>
      <p className="note">Escribí el correo con el que entrás al panel y te mandamos un enlace para elegir una contraseña nueva.</p>
      {f.error && !f.campos.email && <AvisoError>{f.error}</AvisoError>}
      <form method="post" onSubmit={enviar} noValidate>
        <Campo etiqueta="Correo" nombre="email" tipo="email" autoComplete="username" required autoFocus error={f.campos.email} />
        <button className="btn p" type="submit" disabled={f.enviando}>
          {f.enviando ? 'Enviando…' : 'Mandarme el enlace'}
        </button>
      </form>
      <p className="pie">
        <Link href="/login">Volver a ingresar</Link>
      </p>
    </Tarjeta>
  );
}

export function NuevaClave({ logo, marca }: { logo: string; marca: string }) {
  const token = useTokenDelEnlace();
  const f = useEnvio();
  const [distintas, setDistintas] = useState(false);
  const [lista, setLista] = useState(false);
  const [vencido, setVencido] = useState<string | null>(null);

  const enviar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const nueva = String(d.get('nueva') ?? '');
    const iguales = nueva === String(d.get('repetida') ?? '');
    setDistintas(!iguales);
    if (!iguales) return;
    void f.enviar(async () => {
      try {
        await post('/api/v1/auth/recuperar/confirmar', { token, nueva }, { sinRenovar: true });
        setLista(true);
      } catch (e) {
        if (e instanceof ErrorApi && e.codigo === 'enlace_invalido') setVencido(e.message);
        else throw e;
      }
    });
  };

  if (token === undefined) return null;

  if (lista)
    return (
      <Tarjeta logo={logo} marca={marca}>
        <h1>Listo, cambiaste tu contraseña</h1>
        <p role="status">Cerramos todas tus sesiones abiertas. Ingresá con la contraseña nueva y el código de tu app de autenticación.</p>
        <Link className="btn p" href="/login">
          Ingresar
        </Link>
      </Tarjeta>
    );

  if (!token || vencido)
    return (
      <Tarjeta logo={logo} marca={marca}>
        <h1>El enlace no sirve</h1>
        <AvisoError>{vencido ?? 'Al enlace le falta una parte. Abrilo de nuevo desde el correo.'}</AvisoError>
        <Link className="btn p" href="/login/recuperar">
          Pedir un enlace nuevo
        </Link>
      </Tarjeta>
    );

  return (
    <Tarjeta logo={logo} marca={marca}>
      <h1>Elegí tu contraseña nueva</h1>
      {f.error && <AvisoError>{f.error}</AvisoError>}
      <form method="post" onSubmit={enviar} noValidate>
        <Campo etiqueta="Contraseña nueva" nombre="nueva" tipo="password" autoComplete="new-password" minLength={MIN_CLAVE} required autoFocus ayuda={`Al menos ${MIN_CLAVE} caracteres.`} error={f.campos.nueva} />
        <Campo etiqueta="Repetí la contraseña" nombre="repetida" tipo="password" autoComplete="new-password" required error={distintas ? 'Las contraseñas no coinciden.' : undefined} />
        <button className="btn p" type="submit" disabled={f.enviando}>
          {f.enviando ? 'Guardando…' : 'Guardar contraseña'}
        </button>
      </form>
    </Tarjeta>
  );
}
