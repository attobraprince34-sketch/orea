"use client";

/**
 * Emplacement de la scène 3D du hero.
 *
 * - Taille réservée dès le premier affichage (aucun décalage de mise en page).
 * - Aperçu léger (l'épingle en SVG) tant que la 3D n'est pas prête.
 * - La 3D (Three.js, ~200 Ko) n'est chargée qu'une fois la page au repos.
 * - Image fixe à la place de la 3D si : « réduire les animations », pas de
 *   WebGL, ou appareil très modeste.
 * - Rendu en pause quand la scène est hors écran ou l'onglet inactif.
 */

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import { PinMark } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

const HeroScene = dynamic(() => import("./hero-scene"), { ssr: false });

type Mode = "placeholder" | "3d" | "static";

function supportsWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function isLowEndDevice() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (nav.hardwareConcurrency ?? 8) <= 2 || (nav.deviceMemory ?? 8) <= 2;
}

/** Exécute `callback` quand le navigateur est au repos (ou après un court délai). */
function whenIdle(callback: () => void) {
  if ("requestIdleCallback" in window) {
    const id = window.requestIdleCallback(callback, { timeout: 2500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(callback, 1200);
  return () => clearTimeout(id);
}

export function HeroStage() {
  const ref = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("placeholder");
  const [ready, setReady] = useState(false);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  const [mobile, setMobile] = useState(false);

  // Choix 3D / image fixe, une fois la page au repos.
  useEffect(
    () =>
      whenIdle(() => {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduce || !supportsWebGL() || isLowEndDevice()) {
          setMode("static");
          return;
        }
        setMobile(window.matchMedia("(max-width: 767px), (pointer: coarse)").matches);
        setMode("3d");
      }),
    [],
  );

  // Pause du rendu hors écran et onglet inactif.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "100px" });
    observer.observe(element);
    const onVisibility = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div
      ref={ref}
      data-hero-stage
      aria-hidden
      className="relative mx-auto -mt-4 h-[42vh] min-h-[280px] w-full max-w-5xl sm:h-[48vh] lg:max-h-[540px]"
    >
      {/* Aperçu : visible en attendant la 3D, et comme image fixe de repli. */}
      <div
        className={cn(
          "absolute inset-0 grid place-items-center transition-opacity duration-700",
          ready ? "opacity-0" : "opacity-100",
        )}
      >
        <div className="relative grid place-items-center">
          <span className="absolute size-56 rounded-full bg-glow-200/60 blur-2xl dark:bg-glow-900/40" />
          <PinMark className="relative h-40 drop-shadow-[0_24px_30px_rgb(11_74_168/0.35)] sm:h-48" />
        </div>
      </div>

      {mode === "3d" && (
        <div className={cn("absolute inset-0 transition-opacity duration-1000", ready ? "opacity-100" : "opacity-0")}>
          <HeroScene active={inView && tabVisible} mobile={mobile} onReady={() => setReady(true)} />
        </div>
      )}
    </div>
  );
}
