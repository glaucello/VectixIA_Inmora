# VectixIA Inmora · Base de datos (Fase 0)

Esquema MySQL 8 completo. Las migraciones cubren el MVP y las fases siguientes, así el modelo no cambia de forma cuando llega cada módulo. Una instalación = una base (no hay multi-tenant).

## Convenciones

- Tablas y columnas en español, `snake_case`, plural para tablas.
- `id BIGINT UNSIGNED AUTO_INCREMENT`. Los catálogos chicos usan `SMALLINT`. Los catálogos de ARCA usan el código oficial como `id`.
- Fechas `DATETIME(3)` en **UTC**. La conversión a hora argentina se hace en la aplicación.
- Importes `DECIMAL(14,2)` junto a `moneda CHAR(3)` (`ARS`/`USD`).
  - Se guarda siempre la moneda original.
  - Cuando hubo conversión se guardan la tasa, el tipo de cambio y la fecha.
- `utf8mb4_0900_ai_ci`, InnoDB.
- Coordenadas: `POINT NOT NULL SRID 4326`.
  - En SRID 4326 MySQL usa el orden **latitud, longitud**.
  - El portal solo lee `coordenadas_publicas`. Las exactas son privadas.
- "Solo uno activo" se resuelve con una columna generada `STORED` y un índice `UNIQUE`. Ejemplos: reserva vigente, contrato vigente, versión de marca publicada, esquema por defecto.
- Restricción de MySQL: no hay `CHECK` sobre columnas que tienen acciones referenciales (`ON DELETE CASCADE`).
- Secretos (clave del certificado ARCA, tokens de Mercado Pago, credenciales de portales): `VARBINARY` cifrado con la clave maestra del servidor. Nunca en claro.
- Solo SQL crudo con `mysql2` en repositorios `server-only` (igual que el CRM). La tabla `schema_migrations` la crea el script de migración de la aplicación.

## Migraciones

| Archivo | Contenido | Fase |
|---|---|---|
| 001_seguridad | sucursales, usuarios, roles, permisos (alcance propios/sucursal/todos), sesiones, MFA, auditoría | MVP |
| 002_configuracion_marca | configuración, matriculados, identidad de marca versionada (tema VectixIA por defecto), parámetros, tipos de cambio, SMTP, mapas | MVP |
| 003_geografia_maestros | ubicaciones jerárquicas, tipos de propiedad, amenities, motivos (las ubicaciones oficiales se cargan después de migrar desde `db/datos/georef.json`) | MVP |
| 004_personas_portal_cuentas | personas únicas, etiquetas, fusiones, cuentas del portal, enlaces de acceso, consentimientos (Ley 25.326) | MVP |
| 005_inventario | emprendimientos, propiedades, operaciones y precios, fotos, titulares, autorizaciones, llaves, tasaciones, importaciones | MVP |
| 006_portal | favoritos, búsquedas guardadas, eventos y estadísticas diarias, demanda insatisfecha | MVP |
| 007_integraciones_comunicaciones | tokens de API, webhooks, cola de trabajos, Zernio, correos, notificaciones, documentos generados | MVP |
| 008_crm | embudos Demanda y Captación, oportunidades, consultas, búsquedas activas, interacciones, tareas, visitas, asignación, coincidencias | MVP |
| 009_operaciones_comisiones | ofertas, reservas, operaciones, participantes, honorarios, reglas versionadas, comisiones, liquidaciones, adelantos | Fase 4 |
| 010_facturacion | catálogos ARCA, configuración fiscal, puntos de venta, certificados, facturas A/B/C (M y FCE catalogadas), IVA, tributos, Mercado Pago, cobros | Fase 4 |
| 011_alquileres | índices (ICL, IPC, CVS, Casa Propia), contratos, partes, garantías, ajustes, cuotas, cobranzas, gastos, liquidación al propietario | Fase 6 |
| 012_difusion_reportes | portales externos, publicaciones, reportes programados | Fase 5 |
| 013_llaves_avisos | aviso único de llave vencida y comentario en cada movimiento | MVP |

## Validación

```bash
bash db/validar.sh
```

El script:

1. Levanta un `mysqld` **descartable**: su propio datadir, puerto 3399, solo 127.0.0.1.
2. Aplica las 12 migraciones.
3. Corre `pruebas/humo.sql`, que hace un recorrido feliz: propiedad con coordenadas, búsqueda por radio, embudos, oferta, reserva, cierre, honorario y Factura A en USD.
4. Corre `pruebas/debe_fallar.sql`, con 17 datos inválidos. Cada uno debe ser rechazado por su regla.
5. Apaga la instancia.

No toca ninguna otra instancia ni base.

**Resultado del 06/12/2026 (MySQL 8.0.46):**

- Las 12 migraciones se aplicaron sin errores.
- 130 tablas, 267 claves foráneas y 93 `CHECK` (se sumó `manuales_marca`: varios manuales de marca, uno aplicado).
- La prueba de humo pasó.
- Los 17 rechazos esperados se produjeron, cada uno por la regla correcta.

## Pendientes antes de la Fase 4

- Contrastar los catálogos de ARCA con `FEParamGetTiposCbte`, `FEParamGetCondicionIvaReceptor`, `FEParamGetTiposIva` y `FEParamGetTiposTributos` en homologación.
- Validar con un contador:
  - el tratamiento del alquiler cobrado por cuenta del propietario (recibo y liquidación, sin factura);
  - las percepciones de IIBB por jurisdicción.
- El esquema de comisiones sembrado es **de ejemplo** (`ejemplo: true`). Cada inmobiliaria carga el suyo.
