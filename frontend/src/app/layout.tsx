import type { Metadata, Viewport } from "next";
import { Inter, Jost } from "next/font/google";
import { Suspense } from "react";

import { SiteFooter } from "@/components/layout/site-footer";
import { MobileNav } from "@/components/layout/mobile-nav";
import { HeaderFallback, SiteHeader } from "@/components/layout/site-header";
import { Providers } from "@/components/providers/providers";
import "./globals.css";

// Typographies de la charte : Jost (titres, logo ; géométrique, famille Futura)
// et Inter (textes, interface).
// preload: false : évite l'avertissement Firefox « ressource préchargée mais non
// utilisée » ; display: swap + police de secours ajustée = aucun saut de mise en page.
const jost = Jost({
  subsets: ["latin"],
  variable: "--font-jost",
  weight: ["500", "600", "700"],
  display: "swap",
  preload: false,
});
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", preload: false });

const ANIMATION_GUARD =
  "document.documentElement.classList.add('js');setTimeout(function(){var d=document.documentElement;if(!d.classList.contains('anim-ready'))d.classList.add('anim-failed')},6000)";

export const metadata: Metadata = {
  title: {
    default: "Orea · Retrouve tes pièces perdues à Abidjan",
    template: "%s · Orea",
  },
  description:
    "CNI, passeport, permis… Orea met en relation ceux qui trouvent une pièce d'identité et ceux qui l'ont perdue, en toute sécurité, via des points relais à Abidjan.",
  applicationName: "Orea",
  appleWebApp: { capable: true, title: "Orea", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAFAFA" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0D12" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      suppressHydrationWarning
      // Prévient Next.js que le défilement doux est voulu (désactivé pendant les navigations).
      data-scroll-behavior="smooth"
      className={`${jost.variable} ${inter.variable} h-full antialiased`}>
      <head>
        {/* Avec JavaScript, le hero est masqué jusqu'à son animation d'entrée (pas de
            « flash ») ; sans JavaScript, ou si les animations ne démarrent pas dans les
            6 s, tout reste affiché normalement. */}
        <script dangerouslySetInnerHTML={{ __html: ANIMATION_GUARD }} />
      </head>
      <body className="flex min-h-full flex-col overflow-x-clip">
        {/* Barre de progression de lecture, animée par ScrollProgress. */}
        <div
          id="scroll-progress"
          aria-hidden
          className="fixed inset-x-0 top-0 z-50 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-brand-500 via-highlight to-glow-400"
        />
        <Providers>
          {/* L'en-tête lit l'URL courante : sur les routes dynamiques, il arrive en
              streaming ; un en-tête statique (logo) s'affiche en attendant. */}
          <Suspense fallback={<HeaderFallback />}>
            <SiteHeader />
          </Suspense>
          <main id="contenu" className="flex flex-1 flex-col">
            {children}
          </main>
          <SiteFooter />
          <Suspense>
            <MobileNav />
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}
