import type { Metadata, Viewport } from "next";
import { PwaRegister } from "@/components/PwaRegister";
import "./globals.css";

export const metadata: Metadata = {
  title: "SEPELIO FLEET",
  description: "Gestión de flota vehicular",
  applicationName: "SEPELIO FLEET",
  appleWebApp: { capable: true, title: "Fleet", statusBarStyle: "default" },
};

// Toda la app es privada y dinámica: la CSP con nonce exige renderizar por pedido (no hay páginas estáticas).
export const dynamic = "force-dynamic";

export const viewport: Viewport = { themeColor: "#2f4858", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR">
      <body className="min-h-dvh antialiased">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
