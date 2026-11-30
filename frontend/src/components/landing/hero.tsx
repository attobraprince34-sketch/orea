"use client";

import { Camera, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { EASE_OUT, Magnetic, RevealLines } from "@/components/common/motion";
import { HeroCollage } from "@/components/landing/hero-collage";
import { LiveTicker } from "@/components/live/live-ticker";
import { ArrowBadge, Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Mode = "lost" | "found";

const rise = (delay: number) => ({
  initial: { opacity: 0, y: 18 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.9, delay, ease: EASE_OUT },
});

export function Hero() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("lost");
  const [name, setName] = useState("");

  const search = (event: React.FormEvent) => {
    event.preventDefault();
    router.push(name.trim() ? `/recherche?nom=${encodeURIComponent(name.trim())}` : "/recherche");
  };

  return (
    <section className="relative overflow-hidden">
      {/* Halos de couleur qui dérivent lentement : donnent de la vie sans distraire. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_55%,transparent)]">
        <span className="animate-aurora absolute -top-32 -left-24 size-136 rounded-full bg-brand-200/50 blur-3xl dark:bg-brand-800/30" />
        <span className="animate-aurora absolute top-1/3 -right-40 size-120 rounded-full bg-glow-200/60 blur-3xl [animation-delay:-6s] dark:bg-glow-800/20" />
      </div>
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-5 pt-8 pb-16 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-8 lg:pt-16 lg:pb-24">
        <div className="min-w-0 max-w-xl">
          <motion.p {...rise(0)} className="eyebrow">
            Pièces perdues & retrouvées · Abidjan
          </motion.p>

          <RevealLines
            delay={0.1}
            className="display mt-5 text-[2.7rem] sm:text-6xl lg:text-[4.1rem] xl:text-[4.4rem]"
            lines={[
              <>Perdu ta pièce&nbsp;?</>,
              "On la retrouve",
              <><span className="highlight-marker marker-draw">ensemble</span>.</>,
            ]}
          />

          <motion.p {...rise(0.12)} className="mt-6 max-w-md text-lg text-muted-foreground sm:text-xl">
            CNI, passeport, permis… Orea relie ceux qui trouvent à ceux qui cherchent.
          </motion.p>

          {/* Recherche directement utilisable, en deux modes */}
          <motion.div {...rise(0.18)} className="mt-9">
            <div role="tablist" aria-label="Que veux-tu faire ?" className="grid w-full grid-cols-2 gap-1 rounded-full bg-muted p-1 sm:inline-grid sm:w-auto">
              {([
                ["lost", "Je cherche", "ma pièce", Search],
                ["found", "J'ai trouvé", "une pièce", Camera],
              ] as const).map(([value, label, more, Icon]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={mode === value}
                  onClick={() => setMode(value)}
                  className={cn(
                    "relative flex items-center justify-center gap-2 rounded-full px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors sm:px-4",
                    mode === value ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {/* La pastille glisse d'un onglet à l'autre. */}
                  {mode === value && (
                    <motion.span
                      layoutId="hero-mode-pill"
                      className="absolute inset-0 rounded-full bg-card shadow-sm"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    />
                  )}
                  <Icon className="relative size-4" aria-hidden />
                  <span className="relative">
                    {label}
                    <span className="hidden sm:inline">&nbsp;{more}</span>
                  </span>
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait" initial={false}>
            {mode === "lost" ? (
              <motion.form
                key="lost"
                initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
                transition={{ duration: 0.35, ease: EASE_OUT }}
                onSubmit={search}
                role="search"
                className="mt-3 flex items-center gap-2 rounded-full bg-card p-1.5 pl-5 shadow-[var(--shadow-card)] ring-1 ring-border focus-within:ring-2 focus-within:ring-foreground/40"
              >
                <Search className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                <label htmlFor="hero-name" className="sr-only">Ton nom et tes prénoms</label>
                <input
                  id="hero-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ton nom et tes prénoms"
                  autoComplete="name"
                  className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground/80"
                />
                <Button type="submit" className="shrink-0 px-4 sm:px-5">
                  <Search className="sm:hidden" aria-hidden />
                  <span className="sr-only sm:not-sr-only">Chercher</span>
                </Button>
              </motion.form>
            ) : (
              <motion.div
                key="found"
                className="mt-3"
                initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
                transition={{ duration: 0.35, ease: EASE_OUT }}
              >
                <Magnetic>
                  <Button asChild variant="highlight" size="xl">
                    <Link href="/declarer/trouve">
                      Déclarer une pièce trouvée <ArrowBadge />
                    </Link>
                  </Button>
                </Magnetic>
              </motion.div>
            )}
            </AnimatePresence>
          </motion.div>

          <motion.p {...rise(0.24)} className="mt-5 text-sm text-muted-foreground">
            {mode === "lost" ? (
              <>
                Pas encore signalée ?{" "}
                <Link href="/declarer/perdu" className="font-semibold text-foreground underline-offset-4 hover:underline">
                  Déclare ta perte
                </Link>
                , on te prévient dès qu&apos;elle refait surface.
              </>
            ) : (
              <>Une photo suffit : Orea lit la pièce et floute les données sensibles.</>
            )}
          </motion.p>

          <motion.div {...rise(0.3)} className="mt-8">
            <LiveTicker />
          </motion.div>
        </div>

        <HeroCollage />
      </div>
    </section>
  );
}
