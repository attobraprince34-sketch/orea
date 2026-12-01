"use client";

/**
 * Point d'entrée unique de GSAP : les plugins ne sont enregistrés qu'une fois,
 * et tous les composants importent `gsap` d'ici.
 */

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);
}

/**
 * Progression du défilement dans le hero (0 → 1), écrite par ScrollTrigger et
 * lue par la scène 3D à chaque image : un simple objet partagé évite de
 * provoquer un rendu React à chaque pixel de scroll.
 */
export const heroScroll = { progress: 0 };

export { gsap, ScrollTrigger, SplitText, useGSAP };
