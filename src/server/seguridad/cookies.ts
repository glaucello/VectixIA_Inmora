// Nombres y opciones de cookies (PLAN.md 4.6): httpOnly, Secure, SameSite=Strict.
// En desarrollo (http://localhost) Secure se apaga porque el navegador no la guardaría por http.
import { DURACION_ACCESO_S, DURACION_MFA_S, DURACION_REFRESH_S } from './tokens';

export const COOKIE_ACCESO = 'inm_acceso';
export const COOKIE_REFRESH = 'inm_refresh';
export const COOKIE_MFA = 'inm_mfa';
/** Sesión de una cuenta del portal (buscador): distinta de la del backoffice. */
export const COOKIE_PORTAL = 'inm_portal';
export const DIAS_SESION_PORTAL = 30;

const seguro = () => process.env.NODE_ENV === 'production' && process.env.COOKIES_INSEGURAS !== '1';

const base = () => ({ httpOnly: true, secure: seguro(), sameSite: 'strict' as const });

export const opcionesAcceso = () => ({ ...base(), path: '/', maxAge: DURACION_ACCESO_S });
// El refresh solo viaja a las rutas de auth: no se expone en cada pedido.
export const opcionesRefresh = () => ({ ...base(), path: '/api/v1/auth', maxAge: DURACION_REFRESH_S });
export const opcionesMfa = () => ({ ...base(), path: '/', maxAge: DURACION_MFA_S });
export const opcionesBorrar = (path: string) => ({ ...base(), path, maxAge: 0 });
// Portal: SameSite=Lax para que, al volver desde un enlace de un correo, la persona siga con su sesión.
// Las mutaciones igual exigen el origen propio (verificarOrigen), así que no abre la puerta al CSRF.
export const opcionesPortal = () => ({ ...base(), sameSite: 'lax' as const, path: '/', maxAge: DIAS_SESION_PORTAL * 86400 });

/** Estado del ingreso con Google (state, nonce y PKCE) mientras la persona está en Google: 10 minutos. */
export const COOKIE_GOOGLE = 'inm_google';
// Lax: Google vuelve con una navegación de primer nivel (GET) y la cookie tiene que viajar. Solo a la vuelta.
export const opcionesGoogle = () => ({ ...base(), sameSite: 'lax' as const, path: '/api/v1/portal/google', maxAge: 600 });
