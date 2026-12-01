"use client";

/**
 * Orchestration du motion design de la landing page (GSAP + ScrollTrigger).
 *
 * Les composants de contenu décrivent seulement ce qui s'anime, par des
 * attributs `data-*` (liste dans components/landing/sections.tsx) ; toute la
 * logique d'animation est ici, regroupée par effet.
 *
 * - `gsap.matchMedia` sépare trois cas : animations complètes, version
 *   mobile (sans section pinnée), et « réduire les animations » (rien ne bouge,
 *   tout est affiché directement).
 * - `useGSAP` nettoie automatiquement tweens, ScrollTriggers et SplitText au
 *   démontage ; les écouteurs et le ticker sont retirés à la main.
 * - Seuls `transform` et `opacity` sont animés (aucun recalcul de mise en page).
 */

import { useRef, type ReactNode } from "react";

import { gsap, heroScroll, ScrollTrigger, SplitText, useGSAP } from "@/components/animation/gsap";
import { DURATION, EASE, PARALLAX_INTENSITY, PINNED_STEPS, REVEAL, STAGGER } from "@/lib/motion-config";

const MOTION_OK = "(prefers-reduced-motion: no-preference)";
const DESKTOP = "(min-width: 1024px) and (prefers-reduced-motion: no-preference)";

type Cleanup = () => void;

/* ---------------------------------------------------------------------------
 * Hero : entrée orchestrée au chargement, puis réaction au scroll
 * ------------------------------------------------------------------------- */
function heroIntro(root: HTMLElement): Cleanup {
  const q = (name: string) => root.querySelector<HTMLElement>(`[data-hero="${name}"]`);
  const title = q("title");
  const bubbles = root.querySelectorAll<HTMLElement>('[data-hero="bubble"]');
  let split: SplitText | null = null;
  let timeline: gsap.core.Timeline | null = null;
  let cancelled = false;

  // On attend les polices : les lignes du titre doivent être coupées avec la vraie typo.
  document.fonts.ready.then(() => {
    if (cancelled || !title) return;
    split = SplitText.create(title, { type: "lines", mask: "lines", linesClass: "hero-line" });
    timeline = gsap
      .timeline({ defaults: { ease: EASE.out, duration: DURATION.base } })
      .fromTo(q("eyebrow"), { opacity: 0, y: 16 }, { opacity: 1, y: 0 })
      .set(title, { opacity: 1 }, "<0.1")
      .from(split.lines, { yPercent: 110, duration: DURATION.heroIntro, stagger: STAGGER.lines }, "<")
      .fromTo(q("proof"), { opacity: 0, y: 20 }, { opacity: 1, y: 0 }, "-=0.75")
      .fromTo(q("search"), { opacity: 0, y: 32, scale: 0.98 }, { opacity: 1, y: 0, scale: 1 }, "-=0.6")
      .fromTo(q("trust"), { opacity: 0, y: 12 }, { opacity: 1, y: 0 }, "-=0.6")
      .fromTo(
        bubbles,
        { opacity: 0, scale: 0.3 },
        { opacity: 1, scale: 1, ease: "back.out(1.7)", duration: 0.7, stagger: 0.05 },
        0.35,
      );
  });

  return () => {
    cancelled = true;
    timeline?.kill();
    split?.revert();
  };
}

function heroScrollEffects(root: HTMLElement): Cleanup {
  const section = root.querySelector<HTMLElement>("[data-hero-section]");
  if (!section) return () => {};
  const scrub = { trigger: section, start: "top top", end: "bottom top", scrub: true };

  // Le contenu monte et s'estompe ; la scène 3D remonte un peu moins vite (profondeur).
  gsap.to(section.querySelector("[data-hero-content]"), { yPercent: -14, opacity: 0.25, ease: EASE.scrub, scrollTrigger: scrub });
  gsap.to(section.querySelector("[data-hero-stage]"), { yPercent: -10, ease: EASE.scrub, scrollTrigger: { ...scrub } });

  // Progression partagée avec la scène 3D (lue à chaque image, sans rendu React).
  const progress = ScrollTrigger.create({
    trigger: section,
    start: "top top",
    end: "bottom top",
    onUpdate: (self) => {
      heroScroll.progress = self.progress;
    },
  });

  // Les bulles flottent… seulement quand le hero est visible.
  const floats = Array.from(section.querySelectorAll<HTMLElement>("[data-float]")).map((el, index) =>
    gsap.to(el, { y: -10, duration: 2.6 + (index % 4) * 0.35, ease: "sine.inOut", yoyo: true, repeat: -1, delay: index * 0.2 }),
  );
  const visibility = ScrollTrigger.create({
    trigger: section,
    start: "top bottom",
    end: "bottom top",
    onToggle: (self) => floats.forEach((tween) => (self.isActive ? tween.play() : tween.pause())),
  });

  // … et suivent la souris selon leur profondeur (ordinateur uniquement).
  let removePointer: Cleanup = () => {};
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    const movers = Array.from(section.querySelectorAll<HTMLElement>('[data-hero="bubble"]')).map((el) => ({
      depth: Number(el.dataset.depth ?? 1),
      x: gsap.quickTo(el, "x", { duration: 0.9, ease: EASE.soft }),
      y: gsap.quickTo(el, "y", { duration: 0.9, ease: EASE.soft }),
    }));
    const onMove = (event: PointerEvent) => {
      if (!visibility.isActive) return;
      const nx = event.clientX / window.innerWidth - 0.5;
      const ny = event.clientY / window.innerHeight - 0.5;
      movers.forEach((m) => {
        m.x(nx * m.depth * 46);
        m.y(ny * m.depth * 46);
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    removePointer = () => window.removeEventListener("pointermove", onMove);
  }

  return () => {
    removePointer();
    progress.kill();
    visibility.kill();
    floats.forEach((tween) => tween.kill());
    heroScroll.progress = 0;
  };
}

/* ---------------------------------------------------------------------------
 * Apparitions au scroll
 * ------------------------------------------------------------------------- */
function reveals(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
    gsap.fromTo(
      el,
      { opacity: 0, y: REVEAL.y },
      { opacity: 1, y: 0, duration: DURATION.base, ease: EASE.out, scrollTrigger: { trigger: el, start: REVEAL.start, once: true } },
    );
  });

  root.querySelectorAll<HTMLElement>("[data-reveal-group]").forEach((group) => {
    gsap.fromTo(
      group.querySelectorAll("[data-reveal-item]"),
      { opacity: 0, y: REVEAL.y },
      {
        opacity: 1,
        y: 0,
        duration: DURATION.base,
        ease: EASE.out,
        stagger: STAGGER.items,
        scrollTrigger: { trigger: group, start: REVEAL.start, once: true },
      },
    );
  });

  // Titres mot par mot, sous masque. `autoSplit` recoupe si la largeur change.
  root.querySelectorAll<HTMLElement>('[data-split="words"]').forEach((el) => {
    SplitText.create(el, {
      type: "words",
      mask: "words",
      autoSplit: true,
      onSplit: (self) =>
        gsap.from(self.words, {
          yPercent: 110,
          duration: DURATION.base,
          ease: EASE.out,
          stagger: STAGGER.words,
          scrollTrigger: { trigger: el, start: REVEAL.start, once: true },
        }),
    });
  });

  // Contenu chargé après coup (statistiques) : on cherche les éléments au moment du déclenchement.
  root.querySelectorAll<HTMLElement>("[data-pop-group]").forEach((group) => {
    ScrollTrigger.create({
      trigger: group,
      start: REVEAL.start,
      once: true,
      onEnter: () => {
        gsap.fromTo(
          group.querySelectorAll("[data-pop-item]"),
          { opacity: 0, scale: 0.6, rotation: (index) => (index % 2 ? 8 : -8) },
          { opacity: 1, scale: 1, rotation: 0, duration: DURATION.slow, ease: "back.out(1.6)", stagger: STAGGER.items },
        );
      },
    });
  });
}

/* ---------------------------------------------------------------------------
 * Liés au scroll (scrub) : parallaxe, bloc qui grandit
 * ------------------------------------------------------------------------- */
function scrubEffects(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>("[data-parallax]").forEach((el) => {
    const distance = Number(el.dataset.parallax ?? 30) * PARALLAX_INTENSITY;
    gsap.fromTo(
      el,
      { y: distance },
      { y: -distance, ease: EASE.scrub, scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } },
    );
  });

  root.querySelectorAll<HTMLElement>("[data-scale-in]").forEach((el) => {
    gsap.fromTo(
      el,
      { scale: 0.9 },
      { scale: 1, ease: EASE.scrub, scrollTrigger: { trigger: el, start: "top bottom", end: "top 35%", scrub: true } },
    );
  });
}

/* ---------------------------------------------------------------------------
 * Vitesse du scroll : bande de texte accélérée, cartes inclinées
 * ------------------------------------------------------------------------- */
function velocityEffects(root: HTMLElement): Cleanup {
  const velocity = { target: 0, current: 0 };
  const tracker = ScrollTrigger.create({
    onUpdate: (self) => {
      velocity.target = self.getVelocity();
    },
  });

  const track = root.querySelector<HTMLElement>("[data-marquee]");
  const loop = track ? gsap.to(track, { xPercent: -50, duration: 28, ease: "none", repeat: -1 }) : null;
  // Point de départ éloigné de 0 : la bande peut repartir en arrière sans buter.
  loop?.totalTime(28 * 50);
  let direction = 1;

  const skewTargets = Array.from(root.querySelectorAll<HTMLElement>("[data-velocity-skew]")).map((el) =>
    gsap.quickTo(el, "skewX", { duration: 0.5, ease: EASE.soft }),
  );

  // Même boucle que Lenis et ScrollTrigger : le ticker de GSAP.
  const tick = () => {
    velocity.current += (velocity.target - velocity.current) * 0.12;
    velocity.target *= 0.9; // la vitesse retombe quand on arrête de scroller
    if (Math.abs(velocity.current) > 5) direction = velocity.current < 0 ? -1 : 1;
    const boost = Math.min(Math.abs(velocity.current) / 250, 6);
    loop?.timeScale(direction * (1 + boost));
    const skew = gsap.utils.clamp(-8, 8, -velocity.current / 140);
    skewTargets.forEach((to) => to(skew));
  };
  gsap.ticker.add(tick);

  return () => {
    gsap.ticker.remove(tick);
    tracker.kill();
    loop?.kill();
  };
}

/* ---------------------------------------------------------------------------
 * Section pinnée « Comment ça marche » (ordinateur)
 * ------------------------------------------------------------------------- */
function pinnedSteps(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>("[data-pin-steps]").forEach((section) => {
    const inner = section.querySelector<HTMLElement>("[data-pin-inner]");
    const steps = Array.from(section.querySelectorAll<HTMLElement>("[data-step]"));
    const visuals = Array.from(section.querySelectorAll<HTMLElement>("[data-step-visual]"));
    const bar = section.querySelector<HTMLElement>("[data-step-progress]");
    const counter = section.querySelector<HTMLElement>("[data-step-counter]");
    if (!inner || steps.length < 2) return;

    gsap.set(steps.slice(1), { opacity: 0.3 });
    gsap.set(visuals.slice(1), { opacity: 0, y: 60, scale: 1.08 });

    const transitions = steps.length - 1;
    const timeline = gsap.timeline({
      defaults: { ease: EASE.inOut, duration: 1 },
      scrollTrigger: {
        trigger: inner,
        pin: true,
        start: "top top",
        end: () => `+=${window.innerHeight * PINNED_STEPS.screensPerStep * transitions}`,
        scrub: 0.6,
        // L'étape affichée par le compteur suit la progression.
        onUpdate: (self) => {
          if (!counter) return;
          const index = Math.min(steps.length - 1, Math.round(self.progress * transitions));
          counter.textContent = String(index + 1).padStart(2, "0");
        },
      },
    });

    for (let i = 0; i < transitions; i++) {
      const at = i; // une unité de temps par transition
      timeline
        .to(steps[i], { opacity: 0.3 }, at)
        .to(steps[i + 1], { opacity: 1 }, at)
        .to(visuals[i], { opacity: 0, y: -50, scale: 0.88, rotation: -6 }, at)
        .to(visuals[i + 1], { opacity: 1, y: 0, scale: 1, rotation: 0 }, at)
        .to(bar, { scaleY: (i + 2) / steps.length, ease: EASE.scrub }, at);
    }
  });
}

/* ---------------------------------------------------------------------------
 * Composant
 * ------------------------------------------------------------------------- */
export function LandingMotion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const element = root.current;
      if (!element) return;
      // Signale au script de secours que les animations ont pris le relais.
      document.documentElement.classList.add("anim-ready");

      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const cleanups = [heroIntro(element), heroScrollEffects(element), velocityEffects(element)];
        reveals(element);
        scrubEffects(element);
        return () => cleanups.forEach((cleanup) => cleanup());
      });
      mm.add(DESKTOP, () => pinnedSteps(element));

      // Les images et polices chargées après coup changent les hauteurs.
      const refresh = () => ScrollTrigger.refresh();
      window.addEventListener("load", refresh);
      return () => {
        window.removeEventListener("load", refresh);
        mm.revert();
      };
    },
    { scope: root },
  );

  return <div ref={root}>{children}</div>;
}
