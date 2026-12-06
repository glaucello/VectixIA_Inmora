import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { cssDelTema } from '@/dominio/tema';
import { temaDelSitio } from '@/server/servicios/tema';
import './globals.css';

// El nombre, los colores y las fuentes salen de la marca aplicada (Configuración → Identidad de marca).
export async function generateMetadata(): Promise<Metadata> {
  const t = await temaDelSitio();
  return {
    title: { default: t.nombreComercial, template: `%s · ${t.nombreComercial}` },
    description: t.eslogan ?? t.nombreComercial,
    robots: { index: false, follow: false },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const t = await temaDelSitio();
  return { width: 'device-width', initialScale: 1, themeColor: t.marca.colorPrimario };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Primero el nonce (pedido en curso): así nada de esto se intenta armar en el build.
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const tema = await temaDelSitio();
  return (
    <html lang="es-AR">
      <head>
        <style nonce={nonce} dangerouslySetInnerHTML={{ __html: cssDelTema(tema) }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
