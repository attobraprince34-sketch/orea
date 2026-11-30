"use client";

import { motion } from "motion/react";

import { EASE_OUT } from "@/components/common/motion";

/**
 * Remonté à chaque navigation (contrairement au layout) : chaque page entre
 * avec un léger fondu, un glissement vers le haut et une mise au point.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      className="flex flex-1 flex-col"
      initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.7, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}
