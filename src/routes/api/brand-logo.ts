import { createFileRoute } from '@tanstack/react-router';

/** Logo uploaded in Super Admin → Marca. The address carries a version, so browsers can keep it. */
export const Route = createFileRoute('/api/brand-logo')({ server: { handlers: { GET: async ({ request }) => {
  const { readBrandLogo } = await import('@/lib/brand.server');
  const logo = await readBrandLogo().catch(() => null);
  if (!logo) return new Response('not found', { status: 404 });
  return new Response(new Uint8Array(logo.body), { headers: {
    'Content-Type': logo.type, 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': new URL(request.url).searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'no-cache',
  } });
} } } });
