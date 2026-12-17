import { contexto, respuestaPdf, ruta } from '@/server/http';
import { esDelEquipo } from '@/server/portal-http';
import { ErrorApp } from '@/server/servicios/errores';
import { fichaPdfPublica } from '@/server/servicios/ficha-pdf';

type Ctx = { params: Promise<{ codigo: string }> };

// Ficha de una propiedad publicada en PDF, sin sesión.
export const GET = ruta<Ctx>(async (req, ctx) => {
  const { codigo } = await ctx.params;
  if (!/^P-\d{4,10}$/.test(codigo)) throw new ErrorApp(404, 'no_encontrado', 'No encontramos esa propiedad.');
  return respuestaPdf(await fichaPdfPublica(codigo, contexto(req), !(await esDelEquipo(req))));
});
