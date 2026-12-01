"use client";

/**
 * Micro-interactions réutilisables (Motion) : boutons magnétiques, cartes
 * inclinables, compteurs. Les animations liées au scroll de la landing sont,
 * elles, dans components/animation (GSAP + ScrollTrigger).
 * Tout respecte « réduire les animations ».
 */

import {
  animate,
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { useEffect, useRef, useSyncExternalStore, type PointerEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Courbe « expo out » : départ vif, arrivée très douce. */
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const noopSubscribe = () => () => {};

/**
 * « Réduire les animations », sans erreur d'hydratation : le serveur ne connaît
 * pas cette préférence, on ne l'applique donc qu'une fois la page hydratée.
 */
export function useReducedMotionSafe(): boolean {
  const reduce = useReducedMotion();
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  return hydrated && Boolean(reduce);
}

/* ---------------------------------------------------------------------------
 * Interactions au pointeur
 * ------------------------------------------------------------------------- */

function usePointerEnabled() {
  const reduce = useReducedMotionSafe();
  return () => !reduce && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

/** Attire doucement son contenu vers le curseur (boutons d'appel à l'action). */
export function Magnetic({
  children,
  className,
  strength = 0.35,
}: {
  children: ReactNode;
  className?: string;
  strength?: number;
}) {
  const enabled = usePointerEnabled();
  const x = useSpring(0, { stiffness: 220, damping: 15, mass: 0.4 });
  const y = useSpring(0, { stiffness: 220, damping: 15, mass: 0.4 });

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!enabled()) return;
    const rect = event.currentTarget.getBoundingClientRect();
    x.set((event.clientX - rect.left - rect.width / 2) * strength);
    y.set((event.clientY - rect.top - rect.height / 2) * strength);
  };
  const reset = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.div className={cn("inline-block", className)} style={{ x, y }} onPointerMove={move} onPointerLeave={reset}>
      {children}
    </motion.div>
  );
}

/**
 * Carte qui s'incline en 3D sous le curseur, avec un reflet lumineux qui le suit.
 * `glare` : couleur du reflet (blanc par défaut).
 */
export function Tilt({
  children,
  className,
  max = 8,
  glare = "rgba(255,255,255,0.22)",
}: {
  children: ReactNode;
  className?: string;
  max?: number;
  glare?: string;
}) {
  const enabled = usePointerEnabled();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const spring = { stiffness: 180, damping: 18, mass: 0.5 };
  const rotateX = useSpring(useTransform(py, [0, 1], [max, -max]), spring);
  const rotateY = useSpring(useTransform(px, [0, 1], [-max, max]), spring);
  const gx = useTransform(px, (v) => `${v * 100}%`);
  const gy = useTransform(py, (v) => `${v * 100}%`);
  const glow = useMotionTemplate`radial-gradient(420px circle at ${gx} ${gy}, ${glare}, transparent 55%)`;
  const glowOpacity = useSpring(0, { stiffness: 200, damping: 25 });

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!enabled()) return;
    const rect = event.currentTarget.getBoundingClientRect();
    px.set((event.clientX - rect.left) / rect.width);
    py.set((event.clientY - rect.top) / rect.height);
    glowOpacity.set(1);
  };
  const reset = () => {
    px.set(0.5);
    py.set(0.5);
    glowOpacity.set(0);
  };

  return (
    <div className={cn("[perspective:1100px]", className)}>
      <motion.div
        className="relative size-full [transform-style:preserve-3d]"
        style={{ rotateX, rotateY }}
        onPointerMove={move}
        onPointerLeave={reset}
      >
        {children}
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-10 rounded-[inherit]"
          style={{ background: glow, opacity: glowOpacity }}
        />
      </motion.div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * Compteur et transition de page
 * ------------------------------------------------------------------------- */

/** Compteur qui défile de 0 à la valeur quand il devient visible. */
export function AnimatedCounter({
  value,
  suffix = "",
  decimals = 0,
  className,
}: {
  value: number;
  suffix?: string;
  decimals?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotionSafe();
  const count = useMotionValue(0);
  const text = useTransform(count, (latest) =>
    latest.toLocaleString("fr-CI", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }),
  );

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      count.set(value);
      return;
    }
    const controls = animate(count, value, { duration: 1.8, ease: EASE_OUT });
    return () => controls.stop();
  }, [inView, value, reduce, count]);

  return (
    <span ref={ref} className={cn("tabular", className)}>
      <motion.span>{text}</motion.span>
      {suffix}
    </span>
  );
}

/**
 * Conteneur de page. L'animation d'entrée est faite par `app/template.tsx`
 * pour toutes les pages ; ce composant ne fait plus que la mise en page.
 */
export function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}
