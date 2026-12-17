// pnpm worker → procesa la cola de trabajos (correos, dólar MEP y matching de propiedades publicadas), avisa
// las llaves que no volvieron a tiempo y las autorizaciones por vencer, vigila el plazo de primera respuesta de las consultas (SLA) y
// recuerda las visitas al interesado. También manda las alertas por correo de los buscadores registrados
// y consolida las estadísticas diarias de cada propiedad en el sitio, con su termómetro.
// En el servidor corre en su propio contenedor, al lado de la app. Se corta con Ctrl+C o SIGTERM:
// termina el trabajo en curso y sale.
import { existsSync } from 'node:fs';

for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f); // .env.local manda

const ESPERA_SIN_TRABAJO_MS = 2000;
const RESCATE_CADA_MS = 60_000;
const PROGRAMAR_CADA_MS = 60_000;
const ESTADISTICAS_CADA_MS = 10 * 60_000;

async function main() {
  const { procesarUno, rescatarVencidos } = await import('../src/server/servicios/cola');
  const { MANEJADORES } = await import('../src/server/servicios/manejadores');
  const { programarMep } = await import('../src/server/servicios/cotizaciones');
  const { avisarVencidas } = await import('../src/server/servicios/llaves');
  const { avisarVencimientos } = await import('../src/server/servicios/autorizaciones');
  const { calcularPendientes } = await import('../src/server/servicios/matching');
  const { revisarAlertas } = await import('../src/server/servicios/cuenta-buscador');
  const estadisticas = await import('../src/server/servicios/estadisticas');
  const termometro = await import('../src/server/servicios/termometro');
  const { DIAS_AL_ARRANCAR, DIAS_RECALCULO } = await import('../src/dominio/estadisticas');
  const { vigilarSla } = await import('../src/server/servicios/crm');
  const { recordarVisitas } = await import('../src/server/servicios/visitas');
  const { limpiarIdempotencia } = await import('../src/server/repos/entrada');
  const { pool } = await import('../src/server/db');
  const { cerrarPool } = await import('../src/server/db');

  let seguir = true;
  const parar = () => {
    if (!seguir) process.exit(1); // segundo Ctrl+C: salir ya
    seguir = false;
    console.log('[worker] cerrando: termino el trabajo en curso…');
  };
  process.on('SIGINT', parar);
  process.on('SIGTERM', parar);

  console.log(`[worker] en marcha. Tipos: ${Object.keys(MANEJADORES).join(', ')}`);
  let ultimoRescate = 0;
  let ultimaProgramacion = 0;
  // Estadísticas: al arrancar se rehacen los últimos 90 días (por si estuvo apagado); después, hoy y
  // ayer cada 10 minutos. Borrar y volver a insertar el día hace que repetir no sume dos veces.
  let ultimasEstadisticas = 0;
  let diasEstadisticas = DIAS_AL_ARRANCAR;
  while (seguir) {
    try {
      if (Date.now() - ultimoRescate > RESCATE_CADA_MS) {
        const n = await rescatarVencidos();
        if (n) console.log(`[worker] ${n} trabajo(s) interrumpido(s) vuelven a la cola`);
        ultimoRescate = Date.now();
      }
      // Tareas por horario (dólar MEP en días hábiles después de las 18:30). Cada una se encola con
      // una clave por día, así que con varios workers o reinicios no se duplica.
      if (Date.now() - ultimaProgramacion > PROGRAMAR_CADA_MS) {
        ultimaProgramacion = Date.now();
        await programarMep();
        // Llaves que no volvieron en el plazo: un aviso por retiro (la marca en la base evita repetirlo).
        const llaves = await avisarVencidas();
        if (llaves) console.log(`[worker] ${llaves} aviso(s) de llave vencida`);
        // Autorizaciones: aviso a 30, 15 y 5 días del vencimiento y, al pasar la fecha, vencida.
        const autorizaciones = await avisarVencimientos();
        if (autorizaciones) console.log(`[worker] ${autorizaciones} aviso(s) de autorización`);
        // Consultas sin primer contacto pasado el plazo: tarea y aviso (una vez por oportunidad).
        const sla = await vigilarSla();
        if (sla) console.log(`[worker] ${sla} consulta(s) con el plazo de primera respuesta vencido`);
        // Visitas de mañana: recordatorio al interesado (una vez por visita).
        const recordadas = await recordarVisitas();
        if (recordadas) console.log(`[worker] ${recordadas} recordatorio(s) de visita`);
        // Búsquedas que nunca se cruzaron con la cartera (las de antes del matching): de a 20.
        const busquedas = await calcularPendientes();
        if (busquedas) console.log(`[worker] ${busquedas} búsqueda(s) cruzada(s) con la cartera`);
        // Alertas del portal: al instante en cada pasada; las diarias y semanales desde las 9.
        const alertas = await revisarAlertas();
        if (alertas) console.log(`[worker] ${alertas} alerta(s) del portal con novedades`);
        if (Date.now() - ultimasEstadisticas > ESTADISTICAS_CADA_MS) {
          const filas = await estadisticas.consolidar(diasEstadisticas);
          if (diasEstadisticas > DIAS_RECALCULO) console.log(`[worker] estadísticas de ${diasEstadisticas} días: ${filas} fila(s)`);
          // Eventos crudos de más de 400 días (lo consolidado queda). Casi siempre no hay nada.
          const viejos = await estadisticas.purgarEventos();
          if (viejos) console.log(`[worker] ${viejos} evento(s) del portal viejos borrados`);
          // Termómetro: diagnóstico de cada publicada con lo recién consolidado; avisa al entrar en alerta.
          const avisosTermometro = await termometro.recalcular();
          if (avisosTermometro) console.log(`[worker] ${avisosTermometro} aviso(s) del termómetro`);
          ultimasEstadisticas = Date.now();
          diasEstadisticas = DIAS_RECALCULO;
        }
        await limpiarIdempotencia(pool());
      }
      const r = await procesarUno(MANEJADORES);
      if (r) {
        console.log(`[worker] #${r.id} ${r.tipo}: ${r.resultado}${r.error ? ` (${r.error})` : ''}`);
        continue;
      }
    } catch (e) {
      // Base caída u otro problema general: se espera y se vuelve a intentar.
      console.error('[worker] error:', e instanceof Error ? e.message : e);
    }
    await new Promise((ok) => setTimeout(ok, ESPERA_SIN_TRABAJO_MS));
  }
  await cerrarPool();
}

main().catch((e) => {
  console.error('[worker] no pudo arrancar:', e instanceof Error ? e.message : e);
  process.exit(1);
});
