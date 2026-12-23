import { createFileRoute, redirect } from "@tanstack/react-router";
import { brandFrom } from "@/lib/brand";

// Single entry point: the old sign-in address now goes to /admin.
export const Route = createFileRoute("/auth")({
  head: ({ matches }) => ({ meta: [
    { title: `Acceso · ${brandFrom(matches).name}` },
    { name: "description", content: `Acceso al panel privado de ${brandFrom(matches).name}.` },
    { property: "og:title", content: `Acceso · ${brandFrom(matches).name}` },
    { property: "og:description", content: `Inicio de sesión del equipo de ${brandFrom(matches).name}.` },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  beforeLoad: () => { throw redirect({ to: "/admin", replace: true }); },
});
