/**
 * Réglages centralisés du motion design de la landing page.
 * Pour ajuster le « ressenti » du site, c'est ici qu'il faut toucher :
 * durées, courbes, intensités de parallaxe, vitesse du défilement, 3D.
 */

/** Durées (secondes). */
export const DURATION = {
  fast: 0.45,
  base: 0.8,
  slow: 1.1,
  /** Entrée orchestrée du hero au chargement. */
  heroIntro: 1.2,
} as const;

/** Courbes GSAP. « expo.out » : départ vif, arrivée très douce. */
export const EASE = {
  out: "expo.out",
  inOut: "power3.inOut",
  soft: "power2.out",
  /** Pour les animations liées au scroll (scrub) : linéaire, le scroll fait le rythme. */
  scrub: "none",
} as const;

/** Décalages entre éléments d'un même groupe (secondes). */
export const STAGGER = {
  words: 0.035,
  lines: 0.09,
  items: 0.08,
} as const;

/** Distances d'apparition au scroll (pixels). */
export const REVEAL = {
  y: 40,
  /** Déclenchement quand le haut de l'élément atteint 85 % de la hauteur de l'écran. */
  start: "top 85%",
} as const;

/**
 * Parallaxe : un élément `data-parallax="30"` se déplace de ±30 px pendant
 * qu'il traverse l'écran. Ce multiplicateur règle l'intensité globale.
 */
export const PARALLAX_INTENSITY = 1;

/** Défilement fluide (Lenis). `lerp` : 0.05 = très doux et lent, 0.15 = vif. */
export const SMOOTH_SCROLL = {
  lerp: 0.1,
  wheelMultiplier: 1,
  /** Décalage des ancres internes, pour ne pas finir sous l'en-tête. */
  anchorOffset: -88,
} as const;

/** Section pinnée « Comment ça marche » : longueur du scroll par étape (en écrans). */
export const PINNED_STEPS = {
  screensPerStep: 0.8,
} as const;

/** Curseur personnalisé (ordinateur uniquement). */
export const CURSOR = {
  /** Réactivité du point et de l'anneau (secondes de rattrapage). */
  dotLag: 0.08,
  ringLag: 0.35,
  /** Agrandissement de l'anneau au survol d'un lien ou d'un bouton. */
  hoverScale: 1.8,
} as const;

/** Scène 3D du hero. */
export const SCENE_3D = {
  colors: {
    pin: "#1769E0",
    pinDeep: "#0B4AA8",
    ring: "#FFFFFF",
    rim: "#9CC3F7",
    particles: "#4C8DFF",
  },
  /** Cartes en orbite (couleurs franches, comme des icônes d'applications). */
  cardColors: ["#1769E0", "#EA4335", "#34A853", "#F59E0B", "#7C3AED", "#0EA5E9"],
  /** Rotation de l'épingle sur toute la traversée du hero (tours). */
  scrollTurns: 1,
  /** Influence de la souris sur l'inclinaison (radians). */
  pointerTilt: 0.35,
  /** Résolution maximale du rendu (2 = écrans haute densité). */
  maxDpr: 2,
  mobileMaxDpr: 1.5,
  particles: { desktop: 420, mobile: 140 },
} as const;
