// Este proyecto usa pnpm. npm y npx están prohibidos (ver docs/PLAN.md, 4.2).
const agente = process.env.npm_config_user_agent || '';
if (!agente.startsWith('pnpm/')) {
  console.error('\nUsá pnpm. Este proyecto no admite npm ni yarn.\n  Instalación: pnpm install\n');
  process.exit(1);
}
