import { createFileRoute, redirect } from "@tanstack/react-router";

// Single entry point: the old sign-in address now goes to /admin.
export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [
    { title: "Acceso · Happy Wok" },
    { name: "description", content: "Acceso al panel privado de Happy Wok." },
    { property: "og:title", content: "Acceso · Happy Wok" },
    { property: "og:description", content: "Inicio de sesión del equipo de Happy Wok." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  beforeLoad: () => { throw redirect({ to: "/admin", replace: true }); },
});
