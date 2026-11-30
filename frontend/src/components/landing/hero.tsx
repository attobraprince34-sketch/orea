"use client";

/**
 * Hero de l'accueil : centré, entouré de bulles d'icônes qui flottent.
 * Au centre, une carte de recherche (nom, type de pièce, commune) utilisable
 * immédiatement, et la preuve sociale tirée des vraies statistiques de l'API.
 */

import { useQuery } from "@tanstack/react-query";
import {
  BellRing,
  Camera,
  Car,
  ChevronDown,
  FileText,
  Fingerprint,
  GraduationCap,
  IdCard,
  MapPin,
  QrCode,
  Search,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { motion, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";

import { AnimatedCounter, EASE_OUT, Magnetic, RevealLines, useReducedMotionSafe } from "@/components/common/motion";
import { LiveTicker } from "@/components/live/live-ticker";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { COMMUNES, DOC_TYPES } from "@/lib/constants";
import type { PublicStats } from "@/lib/types";
import { cn } from "@/lib/utils";

const rise = (delay: number) => ({
  initial: { opacity: 0, y: 18 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.9, delay, ease: EASE_OUT },
});

/* ---------------------------------------------------------------------------
 * Bulles flottantes
 * ------------------------------------------------------------------------- */

/** Position du pointeur dans le hero, de -0,5 à 0,5 sur chaque axe. */
const PointerContext = createContext<{ x: MotionValue<number>; y: MotionValue<number> } | null>(null);

type Bubble = {
  icon: LucideIcon;
  label: string;
  color: string;
  /** Position en % du hero. */
  x: number;
  y: number;
  /** Diamètre en px. */
  size: number;
  /** Profondeur : plus elle est grande, plus la bulle suit le pointeur. */
  depth: number;
  /** Masquée sur petit écran pour laisser respirer le contenu. */
  desktopOnly?: boolean;
};

// Des couleurs franches et variées, comme des icônes d'applications.
const BUBBLES: Bubble[] = [
  { icon: IdCard, label: "Carte d'identité", color: "#1769E0", x: 18, y: 14, size: 56, depth: 1.2 },
  { icon: Car, label: "Permis de conduire", color: "#EA4335", x: 5, y: 36, size: 72, depth: 0.7 },
  { icon: Fingerprint, label: "Empreinte chiffrée", color: "#7C3AED", x: 22, y: 42, size: 44, depth: 1.8, desktopOnly: true },
  { icon: QrCode, label: "QR code de retrait", color: "var(--foreground)", x: 12, y: 63, size: 58, depth: 1 },
  { icon: Camera, label: "Photo de la pièce", color: "#F59E0B", x: 26, y: 80, size: 48, depth: 1.5, desktopOnly: true },
  { icon: FileText, label: "Attestation", color: "#0EA5E9", x: 80, y: 12, size: 56, depth: 1.1 },
  { icon: MapPin, label: "Points relais", color: "#34A853", x: 94, y: 33, size: 72, depth: 0.7 },
  { icon: ShieldCheck, label: "Sécurité", color: "#DB2777", x: 78, y: 37, size: 48, depth: 1.6, desktopOnly: true },
  { icon: GraduationCap, label: "Carte d'étudiant", color: "#1769E0", x: 90, y: 64, size: 54, depth: 1.2 },
  { icon: BellRing, label: "Alerte", color: "#EA4335", x: 74, y: 82, size: 46, depth: 1.9, desktopOnly: true },
];

function FloatingBubble({ bubble, index }: { bubble: Bubble; index: number }) {
  const reduce = useReducedMotionSafe();
  const pointer = useContext(PointerContext);
  const fallback = useMotionValue(0);
  const x = useTransform(pointer?.x ?? fallback, (v) => v * bubble.depth * 46);
  const y = useTransform(pointer?.y ?? fallback, (v) => v * bubble.depth * 46);
  const Icon = bubble.icon;
  return (
    <motion.div
      aria-hidden
      className={cn("absolute -translate-x-1/2 -translate-y-1/2", bubble.desktopOnly ? "hidden lg:block" : "hidden sm:block")}
      style={{ left: `${bubble.x}%`, top: `${bubble.y}%`, x, y }}
      initial={{ opacity: 0, scale: 0.3 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 200, damping: 14, delay: 0.35 + index * 0.06 }}
    >
      <div
        className={cn(
          "grid place-items-center rounded-full bg-card shadow-[0_10px_30px_-12px_rgb(17_17_17/0.25)] ring-1 ring-black/[0.04] dark:ring-white/10",
          !reduce && "animate-float",
        )}
        style={{ width: bubble.size, height: bubble.size, animationDelay: `${-index * 0.9}s` }}
      >
        <Icon style={{ color: bubble.color, width: bubble.size * 0.42, height: bubble.size * 0.42 }} strokeWidth={2.2} />
      </div>
    </motion.div>
  );
}

/* ---------------------------------------------------------------------------
 * Preuve sociale (vraies statistiques)
 * ------------------------------------------------------------------------- */
const AVATARS = [
  { initials: "AK", className: "bg-[#FDE68A] text-[#78350F]" },
  { initials: "KY", className: "bg-[#BFDBFE] text-[#1E3A8A]" },
  { initials: "FB", className: "bg-[#FBCFE8] text-[#831843]" },
  { initials: "AW", className: "bg-[#BBF7D0] text-[#14532D]" },
];

function SocialProof() {
  const { data } = useQuery({ queryKey: ["public-stats"], queryFn: () => api<PublicStats>("/stats/public") });
  return (
    <motion.div {...rise(0.3)} className="mt-8 flex items-center justify-center gap-4">
      <div className="flex -space-x-2" aria-hidden>
        {AVATARS.map(({ initials, className }) => (
          <span
            key={initials}
            className={cn("grid size-10 place-items-center rounded-full font-heading text-[11px] font-bold tracking-tight ring-[3px] ring-background", className)}
          >
            {initials}
          </span>
        ))}
        <span className="grid size-10 place-items-center rounded-full bg-[#F4B860] font-heading text-[11px] font-bold text-[#111111] ring-[3px] ring-background">
          +{data?.documents_returned ?? 0}
        </span>
      </div>
      <span className="h-9 w-px bg-border" aria-hidden />
      <div className="text-left">
        <p className="font-heading text-[15px] font-semibold">
          <AnimatedCounter value={data?.documents_returned ?? 0} /> pièces rendues
        </p>
        <p className="text-xs text-muted-foreground">
          Sur <AnimatedCounter value={data?.documents_found ?? 0} /> signalées à Abidjan
        </p>
      </div>
    </motion.div>
  );
}

/* ---------------------------------------------------------------------------
 * Carte de recherche
 * ------------------------------------------------------------------------- */
function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 text-left">
      <label htmlFor={id} className="block text-xs text-muted-foreground">
        {label}
      </label>
      <div className="relative mt-1.5 border-b border-foreground/25 transition-colors focus-within:border-highlight">
        {children}
      </div>
    </div>
  );
}

const CONTROL = "h-9 w-full min-w-0 appearance-none bg-transparent text-[15px] font-medium outline-none placeholder:font-normal placeholder:text-muted-foreground/80";

function SearchCard() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [docType, setDocType] = useState("");
  const [commune, setCommune] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (name.trim()) params.set("nom", name.trim());
    if (docType) params.set("type", docType);
    if (commune) params.set("commune", commune);
    const query = params.toString();
    router.push(query ? `/recherche?${query}` : "/recherche");
  };

  return (
    <motion.form
      {...rise(0.4)}
      onSubmit={submit}
      role="search"
      aria-label="Chercher ma pièce"
      className="relative z-10 mx-auto mt-12 grid w-full max-w-4xl gap-5 rounded-lg bg-card p-5 text-left shadow-[0_24px_60px_-28px_rgb(17_17_17/0.35)] ring-1 ring-black/[0.04] sm:grid-cols-2 sm:p-6 lg:grid-cols-[1.3fr_1fr_1fr_auto] lg:items-end lg:gap-7 dark:ring-white/10"
    >
      <Field id="hero-name" label="Nom sur la pièce">
        <input
          id="hero-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex. Kouassi Aya Marie"
          autoComplete="name"
          className={CONTROL}
        />
      </Field>
      <Field id="hero-type" label="Type de pièce">
        <select id="hero-type" value={docType} onChange={(e) => setDocType(e.target.value)} className={cn(CONTROL, "pr-6")}>
          <option value="">Toutes les pièces</option>
          {DOC_TYPES.map((d) => (
            <option key={d.value} value={d.value}>{d.label}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-0 size-4 -translate-y-1/2" aria-hidden />
      </Field>
      <Field id="hero-commune" label="Commune">
        <select id="hero-commune" value={commune} onChange={(e) => setCommune(e.target.value)} className={cn(CONTROL, "pr-6")}>
          <option value="">Toutes les communes</option>
          {COMMUNES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-0 size-4 -translate-y-1/2" aria-hidden />
      </Field>
      <Magnetic strength={0.2} className="sm:col-span-2 lg:col-span-1">
        <Button type="submit" variant="highlight" size="lg" className="w-full px-7">
          <Search aria-hidden /> Rechercher
        </Button>
      </Magnetic>
    </motion.form>
  );
}

/* ---------------------------------------------------------------------------
 * Hero
 * ------------------------------------------------------------------------- */
export function Hero() {
  const reduce = useReducedMotionSafe();
  const spring = { stiffness: 70, damping: 18, mass: 0.7 };
  const px = useSpring(0, spring);
  const py = useSpring(0, spring);

  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (reduce || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    px.set((event.clientX - rect.left) / rect.width - 0.5);
    py.set((event.clientY - rect.top) / rect.height - 0.5);
  };

  return (
    <PointerContext.Provider value={{ x: px, y: py }}>
      <section
        className="relative overflow-hidden"
        onPointerMove={onPointerMove}
        onPointerLeave={() => {
          px.set(0);
          py.set(0);
        }}
      >
        {/* Lueur très douce derrière la carte de recherche. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-1/3 -z-10 mx-auto h-[28rem] max-w-3xl rounded-full bg-glow-100/70 blur-3xl dark:bg-glow-900/30" />

        {BUBBLES.map((bubble, index) => (
          <FloatingBubble key={bubble.label} bubble={bubble} index={index} />
        ))}

        <div className="relative mx-auto max-w-7xl px-5 pt-16 pb-20 text-center sm:px-8 lg:pt-24 lg:pb-28">
          <motion.p {...rise(0)} className="text-lg text-muted-foreground sm:text-xl">
            Pièces perdues & retrouvées · Abidjan
          </motion.p>

          <RevealLines
            delay={0.1}
            className="display mx-auto mt-5 max-w-4xl text-[2.6rem] sm:text-6xl lg:text-[4.4rem]"
            lines={["Retrouve ta pièce d'identité", "en toute sécurité"]}
          />

          <SocialProof />
          <SearchCard />

          <motion.div {...rise(0.55)} className="mt-7 flex flex-col items-center gap-5">
            <p className="text-sm text-muted-foreground">
              Tu as trouvé une pièce ?{" "}
              <Link href="/declarer/trouve" className="font-semibold text-highlight underline-offset-4 hover:underline">
                Déclare-la en une minute
              </Link>
              {" · "}
              <Link href="/declarer/perdu" className="font-semibold text-foreground underline-offset-4 hover:underline">
                Signale une perte
              </Link>
            </p>
            <LiveTicker />
          </motion.div>
        </div>
      </section>
    </PointerContext.Provider>
  );
}
