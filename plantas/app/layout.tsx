import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://plantas.proteinaludica.com",
  ),
  // pré-visualização do link ao partilhar (WhatsApp, Mensagens, email): imagem em app/opengraph-image.png
  openGraph: {
    title: "Renovação da casa · Proteína Lúdica",
    description: "Carregue a planta da casa, indique uma medida real e veja as áreas de cada divisão.",
    siteName: "Proteína Lúdica",
    locale: "pt_PT",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: "Renovação da casa · Proteína Lúdica", description: "Carregue a planta da casa, indique uma medida real e veja as áreas de cada divisão." },
  title: "Renovação da casa · Proteína Lúdica",
  description: "Carregue a planta da casa, indique uma medida real e veja as áreas de cada divisão.",
  // abre no Safari (não em ecrã inteiro), para os PDF e PNG descarregarem como hoje
  appleWebApp: { title: "Renovação da casa", capable: false },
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
