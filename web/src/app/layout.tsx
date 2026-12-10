import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import { PwaRegister } from "@/components/PwaRegister";
import "./globals.css";

// Dos familias con papeles distintos: Plex Sans para toda la interfaz y los datos (cifras claras y tabulares)
// y Source Serif solo para títulos de página y cifras grandes. Se sirven desde el propio sitio (compatible con la CSP).
const ui = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-ui", display: "swap" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--font-serif", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Sepelio Fleet", template: "%s · Sepelio Fleet" },
  description: "Gestión de flota vehicular",
  applicationName: "Sepelio Fleet",
  appleWebApp: { capable: true, title: "Fleet", statusBarStyle: "default" },
  // El ciprés de la marca (los genera scripts/generar-iconos.mjs). Viven en /icons, que no exige sesión.
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

// Toda la app es privada y dinámica: la CSP con nonce exige renderizar por pedido (no hay páginas estáticas).
export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f2f5f3" }, { media: "(prefers-color-scheme: dark)", color: "#0e1513" }],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" className={`${ui.variable} ${serif.variable}`}>
      <body className="min-h-dvh antialiased">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
