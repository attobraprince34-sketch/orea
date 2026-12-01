"use client";

/**
 * Défilement fluide (Lenis) synchronisé avec GSAP ScrollTrigger.
 *
 * Une seule boucle d'animation pour les deux : Lenis est piloté par
 * `gsap.ticker` (et non par son propre requestAnimationFrame), et chaque
 * mouvement de Lenis met à jour ScrollTrigger. Sans ça, les animations liées
 * au scroll « tremblent » d'une image sur l'autre.
 *
 * Désactivé avec « réduire les animations » : le défilement natif reprend.
 */

import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, type ReactNode } from "react";

import { gsap, ScrollTrigger } from "@/components/animation/gsap";
import { SMOOTH_SCROLL } from "@/lib/motion-config";

/**
 * Nouvelle page : les hauteurs changent, ScrollTrigger recalcule ses positions
 * (y compris la fin de la barre de progression). Isolé sous <Suspense> : lire
 * l'URL rend ce composant dynamique, il ne doit pas bloquer le pré-rendu.
 */
function RefreshOnNavigation() {
  const pathname = usePathname();
  useEffect(() => {
    const id = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(id);
  }, [pathname]);
  return null;
}

export function SmoothScroll({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const lenis = new Lenis({
      lerp: SMOOTH_SCROLL.lerp,
      wheelMultiplier: SMOOTH_SCROLL.wheelMultiplier,
      autoRaf: false,
      // Les liens « #ancre » défilent en douceur, sous l'en-tête fixe.
      anchors: { offset: SMOOTH_SCROLL.anchorOffset },
    });
    lenis.on("scroll", ScrollTrigger.update);

    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    // Pas de « rattrapage » après un ralentissement : évite les sauts de scroll.
    gsap.ticker.lagSmoothing(0);
    document.documentElement.classList.add("lenis");

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      document.documentElement.classList.remove("lenis");
    };
  }, []);

  return (
    <>
      {children}
      {/* Après le contenu : ce bloc dynamique ne décale pas l'hydratation de l'en-tête. */}
      <Suspense>
        <RefreshOnNavigation />
      </Suspense>
    </>
  );
}

/**
 * Anime la barre de progression de lecture (#scroll-progress, rendue telle
 * quelle par le layout) : rien n'est rendu ici, pour que le HTML du serveur et
 * celui du navigateur soient toujours identiques.
 */
export function ScrollProgress() {
  useEffect(() => {
    const bar = document.getElementById("scroll-progress");
    if (!bar) return;
    const tween = gsap.fromTo(
      bar,
      { scaleX: 0 },
      {
        scaleX: 1,
        ease: "none",
        scrollTrigger: { start: 0, end: "max", scrub: 0.3 },
      },
    );
    return () => {
      tween.scrollTrigger?.kill();
      tween.kill();
    };
  }, []);

  return null;
}
