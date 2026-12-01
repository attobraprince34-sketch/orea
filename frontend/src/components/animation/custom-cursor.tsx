"use client";

/**
 * Curseur personnalisé : un point qui suit la souris et un anneau qui le
 * rattrape en douceur, et qui grossit au survol des liens et boutons.
 *
 * Uniquement sur ordinateur (souris), jamais au tactile ni avec « réduire les
 * animations ». Le curseur natif réapparaît dans les champs de saisie.
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { gsap } from "@/components/animation/gsap";
import { CURSOR } from "@/lib/motion-config";

const INTERACTIVE = "a, button, [role='button'], [role='tab'], summary, label, [data-cursor]";
const TEXT_FIELD = "input, textarea, select, [contenteditable='true']";

export function CustomCursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    const update = () => setEnabled(query.matches);
    // Décision prise après le premier rendu (le serveur ne connaît pas l'appareil).
    const id = requestAnimationFrame(update);
    query.addEventListener("change", update);
    return () => {
      cancelAnimationFrame(id);
      query.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    if (!enabled || !dot.current || !ring.current) return;
    const root = document.documentElement;
    root.classList.add("has-custom-cursor");

    const dotX = gsap.quickTo(dot.current, "x", { duration: CURSOR.dotLag, ease: "power3" });
    const dotY = gsap.quickTo(dot.current, "y", { duration: CURSOR.dotLag, ease: "power3" });
    const ringX = gsap.quickTo(ring.current, "x", { duration: CURSOR.ringLag, ease: "power3" });
    const ringY = gsap.quickTo(ring.current, "y", { duration: CURSOR.ringLag, ease: "power3" });
    const elements = [dot.current, ring.current];

    const onMove = (event: PointerEvent) => {
      dotX(event.clientX);
      dotY(event.clientY);
      ringX(event.clientX);
      ringY(event.clientY);
    };
    const onOver = (event: PointerEvent) => {
      const target = event.target as Element | null;
      const inField = Boolean(target?.closest(TEXT_FIELD));
      const hovering = !inField && Boolean(target?.closest(INTERACTIVE));
      gsap.to(elements, { opacity: inField ? 0 : 1, duration: 0.2, overwrite: "auto" });
      gsap.to(ring.current, { scale: hovering ? CURSOR.hoverScale : 1, duration: 0.35, ease: "power3.out" });
      gsap.to(dot.current, { scale: hovering ? 0 : 1, duration: 0.25 });
    };
    const onLeave = () => gsap.to(elements, { opacity: 0, duration: 0.2 });
    const onEnter = () => gsap.to(elements, { opacity: 1, duration: 0.2 });

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerleave", onLeave);
    document.addEventListener("pointerenter", onEnter);
    return () => {
      root.classList.remove("has-custom-cursor");
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("pointerenter", onEnter);
      gsap.killTweensOf(elements);
    };
  }, [enabled]);

  if (!enabled) return null;
  // Rendu directement dans <body> : aucun conteneur parent (transformé, filtré…)
  // ne peut décaler ce curseur en position fixe ni le faire passer sous l'en-tête.
  return createPortal(
    <>
      {/* Blanc + « différence » : reste visible sur fond clair comme sur fond sombre. */}
      <div
        ref={ring}
        aria-hidden
        className="pointer-events-none fixed top-0 left-0 z-[100] -mt-[18px] -ml-[18px] size-9 rounded-full border-[1.5px] border-white opacity-0 mix-blend-difference"
      />
      <div
        ref={dot}
        aria-hidden
        className="pointer-events-none fixed top-0 left-0 z-[100] -mt-[4px] -ml-[4px] size-2 rounded-full bg-white opacity-0 mix-blend-difference"
      />
    </>,
    document.body,
  );
}
