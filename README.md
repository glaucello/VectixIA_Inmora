# VectixIA Inmora

*Tu inmobiliaria, conectada y en control.*

Plataforma White-Label para inmobiliarias argentinas: portal público con mapa, CRM con embudos de Demanda y Captación, inventario, portal de propietarios, operaciones y comisiones, facturación ARCA y administración de alquileres, con la marca de cada inmobiliaria. Una instalación y una base MySQL por cliente.

## Estado

- **Fase 0 (definición): terminada** el 06/12/2026. Bocetos aprobados en [fase0/pantallas](fase0/pantallas/README.md).
- **Fase 1 (fundaciones): en curso.** Base técnica tomada del CRM v3: inicio de sesión con verificación en dos pasos, roles y permisos en tablas, marca aplicada desde el manual de marca, menú del backoffice. Las secciones muestran "En construcción" hasta su fase.

## Arrancar en la PC

1. Bases locales (una sola vez, en PowerShell): `powershell -ExecutionPolicy Bypass -File scripts\crear-bases-locales.ps1`. Crea `inmora_dev`, `inmora_test` y el usuario `inmora_app`, y guarda la conexión en `.env.local`.
2. `pnpm install`
3. `pnpm preparar-env`: completa `.env.local` con la dirección local (puerto 3010) y secretos nuevos. No muestra valores.
4. `pnpm migrate`: aplica las migraciones de `db/migraciones` en `inmora_dev`.
5. `pnpm crear-admin`: primer usuario con el rol de administrador (pide la contraseña en la terminal).
6. `pnpm dev` y entrar a http://127.0.0.1:3010. En el primer ingreso se configura la verificación en dos pasos.

Pruebas: `pnpm test` (unitarias), `pnpm test:integracion` (usa `inmora_test`, la vacía y la recrea), `pnpm typecheck`, `pnpm lint`.

## Contenido

| Ruta | Qué es |
|---|---|
| [PLAN.md](PLAN.md) | Plan detallado: objeciones y decisiones, stack, módulos, modelo de datos, fases y riesgos (fuente del Word) |
| `VectixIA_Inmora_Plan_Detallado_v1.2.docx` | Plan en Word, versión vigente (v1.0 y v1.1 se conservan como historial) |
| `Alcance_Funcional_Plataforma_Inmobiliaria-v2.docx` | Alcance funcional v1.3, vigente |
| `versiones_anteriores/` | Alcance v1.1 original, Alcance v1.2 y el Plan de Desarrollo original |
| [db/](db/README.md) | Migraciones MySQL 8 (12 archivos, 130 tablas), pruebas del DDL y script de validación |
| `src/` | Aplicación Next.js: `app` (pantallas y API), `server` (servicios, repositorios, seguridad), `dominio` (reglas puras: permisos, tokens de marca, tema) |
| `tests/` | Pruebas unitarias y de integración (Vitest) |
| `scripts/` | Migraciones, alta del primer administrador, `.env.local` y bases locales |
| `fase0/` | Entregables de la Fase 0: bocetos, tokens de marca, investigación y prueba de IA |

## Stack

Tomado del CRM VectixIA v3:

- Next.js 16 (App Router), React 19 y TypeScript.
- MySQL 8 con SQL propio en repositorios `server-only`, y Zod.
- Sesión con cookies `httpOnly` y MFA.
- Integraciones: n8n, Zernio (WhatsApp), ARCA y Mercado Pago.
- Despliegue: Docker Compose en Hostinger VPS.
- Gestor de paquetes: **solo pnpm**.
