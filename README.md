# VectixIA Inmora

*Tu inmobiliaria, conectada y en control.*

Plataforma White-Label para inmobiliarias argentinas: portal público con mapa, CRM con embudos de Demanda y Captación, inventario, portal de propietarios, operaciones y comisiones, facturación ARCA y administración de alquileres, con la marca de cada inmobiliaria. Una instalación y una base MySQL por cliente.

## Estado

**Fase 0 (definición) en curso.** Todavía no hay código de la aplicación.

## Contenido

| Ruta | Qué es |
|---|---|
| [PLAN.md](PLAN.md) | Plan detallado: objeciones y decisiones, stack, módulos, modelo de datos, fases y riesgos (fuente del Word) |
| `VectixIA_Inmora_Plan_Detallado_v1.2.docx` | Plan en Word, versión vigente (v1.0 y v1.1 se conservan como historial) |
| `Alcance_Funcional_Plataforma_Inmobiliaria-v2.docx` | Alcance funcional v1.3, vigente |
| `versiones_anteriores/` | Alcance v1.1 original, Alcance v1.2 y el Plan de Desarrollo original |
| [fase0/db/](fase0/db/README.md) | DDL MySQL 8 completo (12 migraciones, 129 tablas), pruebas y script de validación |

## Stack

Tomado del CRM VectixIA v3:

- Next.js 16 (App Router), React 19 y TypeScript.
- MySQL 8 con SQL propio en repositorios `server-only`, y Zod.
- Sesión con cookies `httpOnly` y MFA.
- Integraciones: n8n, Zernio (WhatsApp), ARCA y Mercado Pago.
- Despliegue: Docker Compose en Hostinger VPS.
- Gestor de paquetes: **solo pnpm**.
