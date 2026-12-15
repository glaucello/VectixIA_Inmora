'use client';

import { useState } from 'react';
import { EstadoChip } from '@/components/EstadoChip';
import type { SmtpConfig } from '@/dominio/correos';
import { mensajeError, post, put } from '@/lib/api';
import { Dialogo } from '../ui/Dialogo';
import { AvisoError, Campo, useEnvio } from '../ui/Formulario';
import { fechaHora } from './comun';

type Resultado = { ok: boolean; detalle: string };

/** Integraciones → Correo saliente: servidor SMTP, prueba de conexión y correo de prueba. */
export function CorreoSaliente({ inicial, emailUsuario }: { inicial: SmtpConfig; emailUsuario: string }) {
  const [smtp, setSmtp] = useState(inicial);
  const f = useEnvio();
  const p = useEnvio();
  const [guardado, setGuardado] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [probando, setProbando] = useState(false);
  const [prueba, setPrueba] = useState(false);
  const configurado = !!smtp.servidor && !!smtp.remitenteEmail;

  const guardar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const d = new FormData(ev.currentTarget);
    const clave = String(d.get('clave') ?? '');
    setGuardado(false);
    setResultado(null);
    void f.enviar(async () => {
      const r = await put<{ smtp: SmtpConfig }>('/api/v1/integraciones/smtp', {
        servidor: String(d.get('servidor') ?? ''),
        puerto: String(d.get('puerto') ?? ''),
        seguro: d.get('seguro') === 'on',
        usuario: String(d.get('usuario') ?? ''),
        ...(clave ? { clave } : {}),
        remitenteEmail: String(d.get('remitenteEmail') ?? ''),
        remitenteNombre: String(d.get('remitenteNombre') ?? ''),
      });
      setSmtp(r.smtp);
      setGuardado(true);
      (ev.target as HTMLFormElement).querySelector<HTMLInputElement>('input[name="clave"]')!.value = '';
    });
  };

  async function probar() {
    setProbando(true);
    setGuardado(false);
    setResultado(null);
    try {
      setResultado(await post<Resultado>('/api/v1/integraciones/smtp/probar'));
    } catch (e) {
      setResultado({ ok: false, detalle: mensajeError(e) });
    } finally {
      setProbando(false);
    }
  }

  const mandarPrueba = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const para = String(new FormData(ev.currentTarget).get('para') ?? '');
    void p.enviar(async () => {
      const r = await post<Resultado>('/api/v1/integraciones/smtp/prueba', { para });
      setPrueba(false);
      setGuardado(false);
      setResultado(r);
    });
  };

  // El estado guardado se refresca con cada prueba: lo mostramos como lo dejó la última.
  const estado = resultado ? (resultado.ok ? 'ok' : 'error') : smtp.ultimoEstado;

  return (
    <section className="card stk" aria-labelledby="t-smtp">
      <div className="bar">
        <h2 id="t-smtp">Correo saliente</h2>
        {!configurado ? (
          <EstadoChip tipo="pendiente">Sin configurar</EstadoChip>
        ) : estado === 'ok' ? (
          <EstadoChip tipo="positivo">Funciona</EstadoChip>
        ) : estado === 'error' ? (
          <EstadoChip tipo="negativo">Con error</EstadoChip>
        ) : (
          <EstadoChip tipo="atencion">Sin probar</EstadoChip>
        )}
      </div>
      <p className="note">
        El servidor con el que salen las confirmaciones de cuenta, los avisos al equipo y los recordatorios de visitas. Lo da tu proveedor de correo (por ejemplo Hostinger: smtp.hostinger.com, puerto 465 con SSL).
        {!configurado && ' Mientras no esté configurado, en esta PC los correos se guardan como archivos y no le llegan a nadie.'}
      </p>
      {smtp.ultimoResultado && !resultado && (
        <p className="note">
          Último resultado: {smtp.ultimoResultado}
          {smtp.ultimoIntento && ` (${fechaHora(smtp.ultimoIntento)})`}
        </p>
      )}

      <form method="post" onSubmit={guardar} noValidate className="stk">
        {f.error && <AvisoError>{f.error}</AvisoError>}
        <div className="f2">
          <Campo etiqueta="Servidor" nombre="servidor" defaultValue={smtp.servidor ?? ''} placeholder="smtp.hostinger.com" autoComplete="off" spellCheck={false} error={f.campos.servidor} />
          <Campo etiqueta="Puerto" nombre="puerto" inputMode="numeric" defaultValue={String(smtp.puerto)} error={f.campos.puerto} ayuda="465 con SSL; 587 sin SSL." />
          <Campo etiqueta="Usuario" nombre="usuario" defaultValue={smtp.usuario ?? ''} autoComplete="off" spellCheck={false} error={f.campos.usuario} ayuda="Casi siempre es la dirección de correo completa." />
          <Campo
            etiqueta="Contraseña"
            nombre="clave"
            tipo="password"
            autoComplete="new-password"
            placeholder={smtp.tieneClave ? '••••••••' : ''}
            error={f.campos.clave}
            ayuda={smtp.tieneClave ? 'Hay una guardada. Dejala vacía para no cambiarla.' : 'Se guarda cifrada y no se vuelve a mostrar.'}
          />
          <Campo etiqueta="Correo remitente" nombre="remitenteEmail" tipo="email" defaultValue={smtp.remitenteEmail ?? ''} autoComplete="off" spellCheck={false} error={f.campos.remitenteEmail} ayuda="El que ve quien recibe el correo." />
          <Campo etiqueta="Nombre remitente" nombre="remitenteNombre" defaultValue={smtp.remitenteNombre ?? ''} maxLength={120} error={f.campos.remitenteNombre} ayuda="Si lo dejás vacío, va el nombre comercial de la marca." />
        </div>
        <label className="chk">
          <input type="checkbox" name="seguro" defaultChecked={smtp.seguro} />
          Conexión segura desde el inicio (SSL, puerto 465)
        </label>
        <div className="acciones">
          <button type="submit" className="btn p" disabled={f.enviando}>
            {f.enviando ? 'Guardando…' : 'Guardar'}
          </button>
          <button type="button" className="btn" disabled={probando || !configurado} onClick={() => void probar()}>
            {probando ? 'Probando…' : 'Probar conexión'}
          </button>
          <button type="button" className="btn" disabled={!configurado} onClick={() => (p.limpiar(), setPrueba(true))}>
            Mandar correo de prueba
          </button>
        </div>
      </form>
      <div aria-live="polite">
        {guardado && <p className="aviso-ok">Guardado. Probá la conexión para confirmar que funciona.</p>}
        {resultado?.ok && <p className="aviso-ok">{resultado.detalle}</p>}
      </div>
      {resultado && !resultado.ok && <AvisoError>No funcionó: {resultado.detalle}</AvisoError>}

      <Dialogo abierto={prueba} titulo="Correo de prueba" onCerrar={() => setPrueba(false)}>
        <form method="post" onSubmit={mandarPrueba} noValidate>
          {p.error && !p.campos.para && <AvisoError>{p.error}</AvisoError>}
          <Campo etiqueta="Mandarlo a" nombre="para" tipo="email" defaultValue={emailUsuario} required autoFocus error={p.campos.para} ayuda="Sale ya mismo, con la marca aplicada." />
          <div className="acciones">
            <button type="button" className="btn" onClick={() => setPrueba(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn p" disabled={p.enviando}>
              {p.enviando ? 'Mandando…' : 'Mandar'}
            </button>
          </div>
        </form>
      </Dialogo>
    </section>
  );
}
