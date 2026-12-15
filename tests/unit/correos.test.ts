import { describe, expect, it } from 'vitest';
import { explicarErrorSmtp, faltantes, PLANTILLAS, rellenar } from '@/dominio/correos';
import { esperaReintento } from '@/server/servicios/cola';

describe('plantillas de correo', () => {
  it('rellena variables y deja vacías las que no vienen', () => {
    expect(rellenar('Hola {{nombre}}, {{ marca }} {{otra}}.', { nombre: 'Ana', marca: 'Inmora' })).toBe('Hola Ana, Inmora .');
  });
  it('informa las variables que faltan', () => {
    expect(faltantes(PLANTILLAS['portal.verificar_email'], { nombre: 'Ana' })).toEqual(['enlace', 'horas']);
  });
  it('los botones usan el enlace de la variable', () => {
    for (const p of Object.values(PLANTILLAS)) if ('boton' in p) expect(p.boton.url).toBe('{{enlace}}');
  });
});

describe('cola', () => {
  it('espera de reintento: 30 s, 1 min, 2 min… hasta 1 h', () => {
    expect([1, 2, 3, 4].map(esperaReintento)).toEqual([30, 60, 120, 240]);
    expect(esperaReintento(20)).toBe(3600);
  });
});

describe('explicarErrorSmtp', () => {
  it('traduce los errores habituales y conserva el detalle técnico', () => {
    expect(explicarErrorSmtp({ code: 'EAUTH', responseCode: 535, message: 'Invalid login: 535 5.7.8 Error: authentication failed' })).toBe('El servidor rechazó el usuario o la contraseña. (Invalid login: 535 5.7.8 Error: authentication failed)');
    expect(explicarErrorSmtp({ code: 'ESOCKET', message: 'connect ECONNREFUSED 127.0.0.1:1' })).toMatch(/^El servidor no acepta conexiones en ese puerto/);
    expect(explicarErrorSmtp({ code: 'EDNS', message: 'getaddrinfo ENOTFOUND smtp.hostingr.com' })).toMatch(/^No encontramos ese servidor/);
    expect(explicarErrorSmtp({ code: 'ETIMEDOUT', message: 'Greeting never received' })).toMatch(/^El servidor no respondió a tiempo/);
    expect(explicarErrorSmtp({ code: 'ESOCKET', message: 'ssl3_get_record:wrong version number' })).toMatch(/^No coincide la conexión segura/);
    expect(explicarErrorSmtp({ message: 'algo raro' })).toBe('algo raro');
  });
});
