# VectixIA Inmora · Investigación de la Fase 0

Fecha: 06/12/2026. Datos tomados de fuentes públicas y probados donde se pudo. Los precios y las condiciones de terceros cambian: se revisan antes de comprometer cada fase.

---

## 1. Dólar MEP automático (P-7)

No hay una fuente oficial gratuita del BCRA para el MEP. Se probaron tres APIs públicas sin clave; las tres respondieron el 06/12/2026.

| Fuente | Endpoint | Resultado | Uso propuesto |
|---|---|---|---|
| **DolarAPI** | `GET https://dolarapi.com/v1/dolares/bolsa` | compra 1.641,90 · venta 1.659,40 (cierre 04/12) | **Principal**: carga diaria |
| **ArgentinaDatos** | `GET https://api.argentinadatos.com/v1/cotizaciones/dolares/bolsa` | 2.961 registros desde 29/10/2018 | **Histórico** (carga inicial) y **respaldo** |
| **CriptoYa** | `GET https://criptoya.com/api/dolar` (clave `mep.al30`) | 1.654,90 | Segundo respaldo |

"Bolsa" es el nombre que usan estas APIs para el MEP.

**Diseño** (encaja con la tabla `tipos_cambio` y con la decisión P-7):

1. **Carga diaria.**
   - El worker pide DolarAPI en días hábiles a las 18:30 (hora de Argentina) y guarda `tipo = 'mep'`, `fuente = 'dolarapi'` y `automatico = 1`.
   - Si DolarAPI falla, prueba ArgentinaDatos y después CriptoYa.
2. **Si fallan las tres**, se usa la última cotización cargada y se avisa al administrador. La **corrección manual** siempre está disponible y queda en `auditoria`.
3. **Las fuentes no coinciden al centavo** (1.659,40 / 1.656,67 / 1.654,90 el mismo día). Por eso cada cotización guarda su fuente, y un cierre guarda la cotización que usó sin recalcularla.
4. Son servicios comunitarios sin garantía de servicio. El sistema no depende de ellos para operar: solo para reportes en USD.

**Decisión propuesta:** DolarAPI como principal, ArgentinaDatos como respaldo y para el histórico, CriptoYa como segundo respaldo.

---

## 2. Difusión en portales (O-12, fuera del MVP)

| Portal | Acceso para software de terceros | Conclusión |
|---|---|---|
| **Mercado Libre Inmuebles** | **API pública documentada.** Categoría `MLA1459`, `POST /items` con OAuth, usuarios de prueba. La publicación necesita un **paquete de publicaciones contratado** por la inmobiliaria. | Viable. Primer conector de la Fase 5. |
| **Zonaprop** | No hay documentación pública. Hay software que se integra por **API** (instantánea) o por **XML** (Zonaprop lo procesa unas 2 veces por día y puede tardar hasta 12 h; para actualizar hay que despublicar y volver a publicar). Requiere el código de inmobiliaria y un plan de avisos contratado con Zonaprop. | Requiere **acuerdo con Navent/QuintoAndar** como integrador. Hay que pedirlo formalmente. |
| **Argenprop** | No hay documentación pública. Es del mismo grupo (Navent) que Zonaprop. | Mismo camino que Zonaprop. |

**Dato clave:** **Tokko Broker**, el CRM más usado en el país, pertenece al mismo grupo que Zonaprop desde 2018. Tokko publica en los portales del grupo con integración nativa. Hay que contar con eso: el grupo no tiene incentivo para abrir su integración a un competidor, aunque otros sistemas (por ejemplo Mapaprop) la tienen.

**Acciones:**

- Fase 5: conector de Mercado Libre primero.
- Pedir por escrito a Zonaprop/Argenprop las condiciones para integradores, en cuanto haya una inmobiliaria cliente que lo necesite (suelen pedir un cliente concreto).
- El modelo `publicaciones_externas` ya soporta los dos métodos (API y XML).

---

## 3. Competencia (O-18)

Precios en pesos cambian seguido. Las fuentes publicadas son blogs, varios de competidores, así que se toman con cuidado.

| Sistema | Qué ofrece | Precio (lo que se pudo verificar) |
|---|---|---|
| **Tokko Broker** (grupo Zonaprop) | CRM + sitio web + red de colegas + difusión. Planes por usuarios: Personal (1 usuario, 15 propiedades), Inicial (2/40), Equipo (4/90), Profesional (10/200, API, sitio premium), Corporativo (15/300). WhatsApp en el plan Full. **Los portales pagos se contratan aparte.** | La página oficial de planes no mostró importes al leerla (precio "sin impuestos nacionales"). Un blog cita ARS 74.024 a 696.669 por mes; otros, USD 40–300. **A verificar con una cotización.** |
| **Xintel** | CRM tradicional, multipublicación en más de 20 portales. | No publica precios: planes a medida. |
| **KiteProp, Mapaprop, Plato, Inmobiplus** | CRM con difusión, de distintos tamaños. | Variables. |

**Dónde se diferencia VectixIA Inmora:**

1. **Marca propia completa:** portal, backoffice, correos, PDF y app con la marca de la inmobiliaria, no "un sitio dentro de la plataforma".
2. **Datos aislados:** una instalación y una base por inmobiliaria. Es un argumento fuerte frente a un CRM que pertenece al dueño de los portales.
3. **Captación + demanda + comisiones transparentes + facturación ARCA A/B/C** en un solo sistema.
4. **Matching explicable, termómetro de la propiedad e IA** (Fase 3).
5. **Instalable en el hosting del cliente o en una PC local** (P-2).

**Pendiente:** pedir cotización a Tokko (plan Equipo y Profesional) y a Xintel con un caso tipo (4 usuarios, 90 propiedades), para fijar el precio del abono.

---

## 4. Marca "Inmora" y dominios (P-14)

### INPI

Buscador público de marcas, búsqueda "contiene INMORA", todas las clases y estados, 06/12/2026.

| Acta | Denominación | Tipo | Clase | Estado | Vencimiento |
|---|---|---|---|---|---|
| 2981248 | INMORA | Mixta | **35** (publicidad, gestión de negocios) | Concedida | 13/12/2020 |
| 2981249 | INMORA | Mixta | **36** (negocios inmobiliarios) | Concedida | 13/12/2020 |
| 2981250 | INMORA | Mixta | **42** (software, servicios tecnológicos) | Concedida | 13/12/2020 |

- Las tres pertenecen a un mismo particular, presentadas en 2010, y **son justo las clases del producto**.
- Figuran con vencimiento 13/12/2020. Si no se renovaron, están caducas y la denominación quedaría libre. Pero hay un uso previo en el rubro inmobiliario, y el titular podría volver a presentarla u oponerse.
- Las otras coincidencias ("INMORAL", "INMORALES") son de otras clases y otro concepto: no afectan.

### Dominios

| Dominio | Estado (RDAP, 06/12/2026) |
|---|---|
| `inmora.com.ar` | **Registrado por un tercero** el 07/10/2026 (confirmado: no es del usuario); no tiene sitio activo |
| `inmora.com` | Registrado; **a la venta** en un mercado de dominios |
| `inmora.app` | Registrado (10/2026): **INMORA**, web de bodas e invitaciones digitales de Suiza (otro rubro) |
| `inmora.ar` | Sin registro (aparentemente libre) |
| `vectixiainmora.com.ar` / `vectixiainmora.com` | Sin registro (aparentemente libres) |
| `vectixia.com.ar` | Sin registro (aparentemente libre) |
| `vectixia.com` | **Del usuario** (confirmado 06/12/2026; sitio https://www.vectixia.com/). `demo-inmora.vectixia.com` es un subdominio propio |

### Lectura y recomendación

- **"Inmora" sola es débil como marca:** hubo una marca INMORA registrada en las clases 35, 36 y 42; `inmora.com.ar` lo registró un tercero hace dos meses; y hay otro producto INMORA en el exterior.
- **"VectixIA Inmora" como marca compuesta es mucho más defendible**, porque la palabra distintiva es VectixIA. Es el nombre que ya decidimos.
- Propuesta:
  1. Confirmar con un **agente de la propiedad industrial** si las actas 2981248/49/50 están caducas y si conviene registrar **"VECTIXIA INMORA"** (mixta) en las clases **42** (software), **35** y **36**. Registrar también **"VECTIXIA"** si todavía no lo está.
  2. Registrar ya los dominios libres que sirvan: `vectixia.com.ar` y `vectixiainmora.com.ar` (y `inmora.ar` si se quiere la palabra sola). Lo hace el usuario en NIC Argentina, con su clave fiscal.
  3. Mantener `demo-inmora.vectixia.com` para la demo (no depende de nada de lo anterior).
  4. **No usar "Inmora" sola** como dominio ni como marca comercial: `inmora.com.ar` es de un tercero (confirmado por el usuario el 06/12/2026).

**Decisión del usuario (06/12/2026):** el producto se publica en el subdominio **`inmora.vectixia.com`** de su dominio `vectixia.com`. No registra dominios nuevos por ahora.

---

## Fuentes

- DolarAPI: https://dolarapi.com/docs/argentina/ambito
- ArgentinaDatos: https://argentinadatos.com/docs/operations/get-cotizaciones-dolares.html
- CriptoYa: https://docs.criptoya.com/argentina/operations/get-dolar.html
- Mercado Libre, guía de inmuebles: https://developers.mercadolibre.com.ar/es_ar/introduccion-guia-de-inmuebles · https://developers.mercadolibre.com.ar/publica-inmueble · https://developers.mercadolibre.com.ar/categorias-inmuebles
- Integración con Zonaprop (Mapaprop): https://help.mapaprop.com/en/help/mi-inmobiliaria/configuracion/conectar-cuentas/conectar-con-zonaprop · https://help.mapaprop.com/en/help/propiedades/publicacion/zonaprop
- Zonaprop y Tokko Broker: https://mercado.com.ar/ruta-digital/zonaprop-amplio-su-base-a-mas-de-11-000-clientes-en-una-decada
- Tokko Broker, planes: https://www.tokkobroker.com/es-ar/planes
- Comparativas (con interés comercial): https://flowestate.app/blog/mejores-crm-inmobiliarios-argentina/ · https://plato.com.ar/blog/mejores-crm-inmobiliarios-argentina-2026/ · https://www.kiteprop.com/blog/134-mejor-crm-inmobiliario-argentina-2026 · https://www.lia-ia.com/mejor-crm-para-inmobiliarias
- INPI, buscador de marcas: https://portaltramites.inpi.gob.ar/marcasconsultas/busqueda/
- NIC Argentina RDAP: https://rdap.nic.ar/ · RDAP genérico: https://rdap.org/
