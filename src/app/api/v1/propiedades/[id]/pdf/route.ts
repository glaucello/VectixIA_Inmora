import { idDe, requerirSesionApi, respuestaPdf, ruta, type ConId } from '@/server/http';
import { fichaPdfInterna } from '@/server/servicios/ficha-pdf';

// Ficha en PDF para el equipo: la misma del portal, sin sumar a las estadísticas.
export const GET = ruta<ConId>(async (req, ctx) => {
  const u = await requerirSesionApi(req, 'propiedades.ver');
  return respuestaPdf(await fichaPdfInterna(u, await idDe(ctx)));
});
