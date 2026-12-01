import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://plantas-ba4n.vercel.app",
  ),
  // pré-visualização do link ao partilhar (WhatsApp, Mensagens, email): imagem em app/opengraph-image.png
  openGraph: {
    title: "HomeArch",
    description: "Interactive floor plan editor · Armas Ornelas",
    siteName: "HomeArch",
    locale: "pt_PT",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: "HomeArch", description: "Interactive floor plan editor · Armas Ornelas" },
  title: "HomeArch",
  description: "Interactive floor plan editor — importar, calibrar e redesenhar plantas de arquitetura.",
  // abre no Safari (não em ecrã inteiro), para os PDF e PNG descarregarem como hoje
  appleWebApp: { title: "HomeArch", capable: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f2ee" },
    { media: "(prefers-color-scheme: dark)", color: "#15171a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-PT" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
