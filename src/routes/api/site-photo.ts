import { createFileRoute } from '@tanstack/react-router';
import { PHOTO_SLOTS } from '@/lib/content';

/** Landing photo uploaded in Super Admin → Contenido. The address carries a version, so browsers can keep it. */
export const Route = createFileRoute('/api/site-photo')({ server: { handlers: { GET: async ({ request }) => {
  const q = new URL(request.url).searchParams;
  const slot = PHOTO_SLOTS.find((s) => s === q.get('slot'));
  const { readSitePhoto } = await import('@/lib/site.server');
  const photo = slot ? await readSitePhoto(slot).catch(() => null) : null;
  if (!photo) return new Response('not found', { status: 404 });
  return new Response(new Uint8Array(photo.body), { headers: {
    'Content-Type': photo.type, 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': q.has('v') ? 'public, max-age=31536000, immutable' : 'no-cache',
  } });
} } } });
