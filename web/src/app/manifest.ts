import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SEPELIO FLEET",
    short_name: "Fleet",
    description: "Gestión de flota vehicular",
    start_url: "/",
    display: "standalone",
    background_color: "#f2f5f3",
    theme_color: "#1f4a3f",
    lang: "es-AR",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }, // con margen para el recorte de Android
    ],
  };
}
