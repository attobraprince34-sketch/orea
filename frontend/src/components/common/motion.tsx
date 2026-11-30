"use client";

/**
 * Briques de motion design réutilisables (Motion + Lenis).
 * Toutes respectent « réduire les animations » : avec cette préférence,
 * le contenu s'affiche directement, sans mouvement.
 */

import { ReactLenis } from "lenis/react";
import {
  animate,
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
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
 * Défilement fluide et progression
 * ------------------------------------------------------------------------- */

/** Défilement doux et inertiel sur toute la page (désactivé si animations réduites). */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const reduce = useReducedMotionSafe();
  if (reduce) return <>{children}</>;
  return (
    <ReactLenis root options={{ lerp: 0.1, wheelMultiplier: 1, anchors: { offset: -88 } }}>
      {children}
    </ReactLenis>
  );
}

/** Fine barre de progression de lecture, en haut de l'écran. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });
  return (
    <motion.div
      aria-hidden
      className="fixed inset-x-0 top-0 z-50 h-[3px] origin-left bg-gradient-to-r from-brand-500 via-highlight to-glow-400"
      style={{ scaleX }}
    />
  );
}

/* ---------------------------------------------------------------------------
 * Apparitions
 * ------------------------------------------------------------------------- */

/** Apparition douce (flou → net, bas → haut) quand l'élément entre à l'écran. */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 32,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y, filter: "blur(8px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.9, delay, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Titre révélé ligne par ligne : chaque ligne glisse hors d'un masque.
 * `lines` accepte du texte ou des nœuds (surlignage, retours à la ligne…).
 */
export function RevealLines({
  lines,
  className,
  delay = 0,
  as: Tag = "h1",
  id,
  onView = false,
}: {
  lines: ReactNode[];
  className?: string;
  delay?: number;
  as?: "h1" | "h2" | "p";
  id?: string;
  /** true : se déclenche à l'entrée dans l'écran (sinon dès l'affichage). */
  onView?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const play = onView ? inView : true;
  return (
    <Tag ref={ref as never} id={id} className={className}>
      {lines.map((line, index) => (
        <span key={index} className="block overflow-hidden pb-[0.08em] -mb-[0.08em]">
          <motion.span
            className="block"
            initial={{ y: "105%", rotate: 2 }}
            animate={play ? { y: "0%", rotate: 0 } : undefined}
            transition={{ duration: 1, delay: delay + index * 0.09, ease: EASE_OUT }}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

/** Texte révélé mot par mot, à l'entrée dans l'écran. Lu en entier par les lecteurs d'écran. */
export function RevealWords({
  text,
  className,
  delay = 0,
  as: Tag = "h2",
  id,
}: {
  text: string;
  className?: string;
  delay?: number;
  as?: "h1" | "h2" | "h3" | "p";
  id?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const words = text.split(" ");
  return (
    <Tag ref={ref as never} id={id} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {words.map((word, index) => (
          <span key={index} className="inline-block overflow-hidden pb-[0.1em] -mb-[0.1em] align-top">
            <motion.span
              className="inline-block"
              initial={{ y: "110%", opacity: 0 }}
              animate={inView ? { y: "0%", opacity: 1 } : undefined}
              transition={{ duration: 0.8, delay: delay + index * 0.045, ease: EASE_OUT }}
            >
              {word}
              {index < words.length - 1 && " "}
            </motion.span>
          </span>
        ))}
      </span>
    </Tag>
  );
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
 * Liés au défilement
 * ------------------------------------------------------------------------- */

/** Déplace son contenu plus ou moins vite que la page (effet de profondeur). */
export function Parallax({
  children,
  className,
  offset = 80,
}: {
  children: ReactNode;
  className?: string;
  offset?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotionSafe();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [offset, -offset]);
  return (
    <motion.div ref={ref} className={className} style={{ y }}>
      {children}
    </motion.div>
  );
}

/**
 * Section qui « s'ouvre » en entrant dans l'écran : elle grandit légèrement
 * et ses coins s'arrondissent moins, comme une carte qui se déplie.
 */
export function ScaleOnScroll({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotionSafe();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.35"] });
  const scale = useTransform(scrollYProgress, [0, 1], reduce ? [1, 1] : [0.9, 1]);
  const radius = useTransform(scrollYProgress, [0, 1], reduce ? [40, 40] : [96, 40]);
  return (
    <motion.div ref={ref} className={className} style={{ scale, borderRadius: radius }}>
      {children}
    </motion.div>
  );
}

/** Progression (0 → 1) du défilement à travers un élément, pour piloter un tracé. */
export function useSectionProgress(ref: React.RefObject<HTMLElement | null>): MotionValue<number> {
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.8", "end 0.6"] });
  return useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 });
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
