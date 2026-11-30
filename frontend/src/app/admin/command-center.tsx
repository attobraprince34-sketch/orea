"use client";

/**
 * Centre de contrôle (vue d'ensemble de l'administrateur).
 * Suit le thème du site (clair ou sombre). Codes couleur constants :
 * bleu = pièces signalées, vert = réussi / rendu, violet = pertes,
 * ambre = à surveiller, rouge = problème. Un état n'est jamais signalé par
 * la couleur seule : toujours une icône et un libellé.
 */

import { useQuery } from "@tanstack/react-query";
import {
  AlarmClock,
  ArrowDownRight,
  ArrowUpRight,
  CheckCheck,
  CircleCheck,
  FileClock,
  Handshake,
  Hourglass,
  KeyRound,
  Lock,
  Minus,
  PackageCheck,
  PackageOpen,
  ScanLine,
  ShieldAlert,
  Sparkles,
  Store,
  Timer,
  TriangleAlert,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

import { AnimatedCounter, EASE_OUT } from "@/components/common/motion";
import { ErrorState, LoadingState } from "@/components/feedback/states";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import type { AdminAlerts, AdminStats, AuditEntry, CountByLabel, RelayPerformance } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ActivityChart, RankingChart } from "./charts";

const HeatMap = dynamic(() => import("./heat-map-inner"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
});

/** Au-delà, une pièce qui dort au relais est signalée (même seuil que l'API). */
const STALE_STOCK_DAYS = 14;

/* ---------------------------------------------------------------------------
 * Briques
 * ------------------------------------------------------------------------- */

function Card({
  className,
  title,
  subtitle,
  icon: Icon,
  right,
  delay = 0,
  children,
}: {
  className?: string;
  title?: string;
  subtitle?: string;
  icon?: LucideIcon;
  right?: React.ReactNode;
  delay?: number;
  children: React.ReactNode;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay, ease: EASE_OUT }}
      className={cn("flex w-full min-w-0 flex-col rounded-2xl border bg-card p-5 shadow-[var(--shadow-card)] sm:p-6", className)}
    >
      {title && (
        <header className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {Icon && (
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-foreground">
                <Icon className="size-[18px]" />
              </span>
            )}
            <div>
              <h3 className="font-heading text-lg font-semibold leading-tight">{title}</h3>
              {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
            </div>
          </div>
          {right}
        </header>
      )}
      {children}
    </motion.section>
  );
}

function useClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  return now;
}

/** Somme des 7 derniers jours comparée aux 7 jours précédents. */
function weekTrend(values: number[]) {
  const current = values.slice(-7).reduce((a, b) => a + b, 0);
  const previous = values.slice(-14, -7).reduce((a, b) => a + b, 0);
  if (previous === 0) return { current, pct: current > 0 ? 100 : 0 };
  return { current, pct: Math.round(((current - previous) / previous) * 100) };
}

/* ---------------------------------------------------------------------------
 * Indicateurs clés
 * ------------------------------------------------------------------------- */
type Tone = "blue" | "green" | "violet" | "ink";
const TONE: Record<Tone, { chip: string; stroke: string }> = {
  blue: { chip: "bg-glow-100 text-highlight dark:bg-glow-900/50", stroke: "var(--chart-1)" },
  green: { chip: "bg-success-soft text-success", stroke: "var(--chart-2)" },
  violet: { chip: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300", stroke: "var(--chart-3)" },
  ink: { chip: "bg-muted text-foreground", stroke: "var(--muted-foreground)" },
};

function Sparkline({ values, stroke }: { values: number[]; stroke: string }) {
  const max = Math.max(...values, 1);
  const w = 120;
  const h = 40;
  const points = values.map((v, i) => `${(i / Math.max(values.length - 1, 1)) * w},${h - (v / max) * (h - 6) - 3}`);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-10 w-28" aria-hidden preserveAspectRatio="none">
      <polyline points={`0,${h} ${points.join(" ")} ${w},${h}`} fill={stroke} opacity={0.12} />
      <polyline points={points.join(" ")} fill="none" stroke={stroke} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Évolution sur 7 jours. `good` : sens souhaitable (vert), l'autre est rouge. */
function TrendBadge({ pct, good }: { pct: number; good: "up" | "down" | "neutral" }) {
  const flat = pct === 0;
  const up = pct > 0;
  const positive = good === "neutral" || flat ? null : (good === "up") === up;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold tabular",
        positive === null && "bg-muted text-muted-foreground",
        positive === true && "bg-success-soft text-success",
        positive === false && "bg-danger-soft text-danger",
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {up ? "+" : ""}
      {pct} %<span className="sr-only"> par rapport à la semaine précédente</span>
    </span>
  );
}

function KpiCard({
  label,
  value,
  icon: Icon,
  tone,
  series,
  trend,
  good,
  footnote,
  delay,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  tone: Tone;
  series: number[];
  trend?: number;
  good?: "up" | "down" | "neutral";
  footnote: React.ReactNode;
  delay: number;
}) {
  return (
    <Card className="justify-between gap-4 lg:col-span-3" delay={delay}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className={cn("grid size-9 place-items-center rounded-xl", TONE[tone].chip)}>
          <Icon className="size-[18px]" />
        </span>
      </div>
      <div className="flex items-end justify-between gap-2">
        <p className="font-heading text-4xl font-semibold tracking-tight sm:text-[2.6rem]">
          <AnimatedCounter value={value} />
        </p>
        <Sparkline values={series} stroke={TONE[tone].stroke} />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {trend !== undefined && good && <TrendBadge pct={trend} good={good} />}
        <span>{footnote}</span>
      </div>
    </Card>
  );
}

/* ---------------------------------------------------------------------------
 * Jauge de réussite
 * ------------------------------------------------------------------------- */
function SuccessGauge({ s }: { s: AdminStats }) {
  const value = Math.round(s.success_rate);
  const r = 80;
  const half = Math.PI * r;
  return (
    <Card className="lg:col-span-4" title="Taux de réussite" subtitle="Pièces rendues sur pièces signalées" icon={PackageCheck} delay={0.2}>
      <div className="relative mx-auto mt-2 w-full max-w-[260px]">
        <svg viewBox="0 0 200 110" className="w-full" aria-hidden>
          <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="var(--muted)" strokeWidth="18" strokeLinecap="round" />
          <motion.path
            d="M20 100 A80 80 0 0 1 180 100"
            fill="none"
            stroke="var(--chart-2)"
            strokeWidth="18"
            strokeLinecap="round"
            strokeDasharray={half}
            initial={{ strokeDashoffset: half }}
            animate={{ strokeDashoffset: half * (1 - value / 100) }}
            transition={{ duration: 1.8, ease: EASE_OUT }}
          />
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <p className="font-heading text-5xl font-semibold tracking-tight">
            <AnimatedCounter value={value} suffix=" %" />
          </p>
          <p className="text-sm text-muted-foreground">
            {s.documents_returned} rendues sur {s.documents_found}
          </p>
        </div>
      </div>
      <dl className="mt-6 grid grid-cols-3 gap-2 text-center">
        {[
          { label: "délai moyen", value: s.average_days_to_return, suffix: " j", decimals: 1, icon: Timer },
          { label: "correspondances", value: s.matches, icon: Handshake },
          { label: "utilisateurs", value: s.users, icon: Users },
        ].map((item) => (
          <div key={item.label} className="rounded-xl bg-muted/70 px-2 py-3">
            <item.icon className="mx-auto size-4 text-muted-foreground" aria-hidden />
            <dd className="mt-1 font-heading text-xl font-semibold">
              {item.value === null ? "—" : <AnimatedCounter value={item.value} suffix={item.suffix} decimals={item.decimals} />}
            </dd>
            <dt className="text-[11px] text-muted-foreground">{item.label}</dt>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/* ---------------------------------------------------------------------------
 * À traiter
 * ------------------------------------------------------------------------- */
const ALERTS: { key: keyof AdminAlerts; label: string; hint: string; icon: LucideIcon; level: "danger" | "warning" }[] = [
  { key: "locked_claims", label: "Réclamations bloquées", hint: "Trop de numéros erronés : vérifier l'identité au relais", icon: Lock, level: "danger" },
  { key: "stale_stock", label: `Pièces au relais depuis plus de ${STALE_STOCK_DAYS} j`, hint: "Relancer les propriétaires ou les relais", icon: PackageOpen, level: "danger" },
  { key: "failed_attempts_7d", label: "Numéros erronés (7 j)", hint: "Tentatives de réclamation refusées", icon: ShieldAlert, level: "warning" },
  { key: "expiring_codes", label: "QR codes qui expirent sous 3 j", hint: "Rappeler aux propriétaires de passer", icon: AlarmClock, level: "warning" },
  { key: "expiring_declarations", label: "Déclarations bientôt expirées", hint: "Expiration automatique sous 7 jours", icon: Hourglass, level: "warning" },
];

function AlertsCard({ alerts }: { alerts: AdminAlerts }) {
  const total = ALERTS.reduce((sum, a) => sum + alerts[a.key], 0);
  return (
    <Card
      className="lg:col-span-4"
      title="À traiter"
      subtitle="Ce qui demande ton attention"
      icon={TriangleAlert}
      delay={0.3}
      right={
        total > 0 ? (
          <span className="rounded-full bg-danger-soft px-2.5 py-1 text-xs font-bold text-danger tabular">{total}</span>
        ) : (
          <span className="rounded-full bg-success-soft px-2.5 py-1 text-xs font-bold text-success">OK</span>
        )
      }
    >
      <ul className="space-y-2">
        {ALERTS.map(({ key, label, hint, icon: Icon, level }) => {
          const count = alerts[key];
          const active = count > 0;
          return (
            <li
              key={key}
              className={cn(
                "flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors",
                active && level === "danger" && "border-danger/25 bg-danger-soft/60",
                active && level === "warning" && "border-warning/25 bg-warning-soft/60",
                !active && "border-transparent bg-muted/50",
              )}
            >
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-lg",
                  active && level === "danger" && "bg-danger text-white dark:text-[#0b0d12]",
                  active && level === "warning" && "bg-warning text-white dark:text-[#0b0d12]",
                  !active && "bg-success-soft text-success",
                )}
              >
                {active ? <Icon className="size-4" /> : <CircleCheck className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{label}</p>
                <p className="truncate text-xs text-muted-foreground">{active ? hint : "Rien à signaler"}</p>
              </div>
              <span className={cn("font-heading text-xl font-semibold tabular", active ? (level === "danger" ? "text-danger" : "text-warning") : "text-muted-foreground")}>
                {count}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ---------------------------------------------------------------------------
 * Points relais
 * ------------------------------------------------------------------------- */
function RelayPerformanceCard({ relays }: { relays: RelayPerformance[] }) {
  const max = Math.max(...relays.map((r) => r.awaiting + r.in_stock + r.returned), 1);
  const segments = [
    { key: "awaiting", label: "À réceptionner", color: "var(--chart-4)" },
    { key: "in_stock", label: "En stock", color: "var(--chart-1)" },
    { key: "returned", label: "Rendues", color: "var(--chart-2)" },
  ] as const;
  return (
    <Card
      className="lg:col-span-8"
      title="Performance des points relais"
      subtitle="Pièces à réceptionner, en stock et rendues, relais par relais"
      icon={Store}
      delay={0.35}
      right={
        <ul className="hidden flex-wrap gap-3 text-xs text-muted-foreground sm:flex" aria-label="Légende">
          {segments.map((seg) => (
            <li key={seg.key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: seg.color }} aria-hidden /> {seg.label}
            </li>
          ))}
        </ul>
      }
    >
      <ul className="divide-y">
        {relays.map((relay, index) => {
          const stale = relay.oldest_stock_days !== null && relay.oldest_stock_days > STALE_STOCK_DAYS;
          return (
            <li key={relay.id} className="grid grid-cols-1 items-center gap-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)_auto] sm:gap-5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{relay.name.replace(/^Relais Orea · /, "")}</p>
                <p className="text-xs text-muted-foreground">{relay.commune_label}</p>
              </div>
              <div
                className="flex h-3 gap-[2px] overflow-hidden"
                role="img"
                aria-label={`${relay.awaiting} à réceptionner, ${relay.in_stock} en stock, ${relay.returned} rendues`}
              >
                {segments.map((seg, segIndex) => {
                  const count = relay[seg.key];
                  if (count === 0) return null;
                  return (
                    <motion.span
                      key={seg.key}
                      title={`${seg.label} : ${count}`}
                      className="h-full first:rounded-l-[4px] last:rounded-r-[4px]"
                      style={{ background: seg.color }}
                      initial={{ width: 0 }}
                      animate={{ width: `${(count / max) * 100}%` }}
                      transition={{ duration: 1, delay: 0.4 + index * 0.06 + segIndex * 0.05, ease: EASE_OUT }}
                    />
                  );
                })}
              </div>
              <div className="flex items-center gap-3 text-xs sm:justify-end">
                <span className="tabular text-muted-foreground">
                  <strong className="text-foreground">{relay.in_stock}</strong> en stock · <strong className="text-success">{relay.returned}</strong> rendues
                </span>
                {relay.oldest_stock_days !== null && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold whitespace-nowrap",
                      stale ? "bg-danger-soft text-danger" : "bg-success-soft text-success",
                    )}
                  >
                    {stale ? <TriangleAlert className="size-3" aria-hidden /> : <CircleCheck className="size-3" aria-hidden />}
                    {Math.round(relay.oldest_stock_days)} j
                    <span className="sr-only">pour la plus ancienne pièce en stock</span>
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ---------------------------------------------------------------------------
 * Statuts des pièces (anneau)
 * ------------------------------------------------------------------------- */
const STATUS_STYLE: Record<string, { color: string; icon: LucideIcon }> = {
  pending: { color: "var(--chart-4)", icon: FileClock },
  matched: { color: "var(--chart-1)", icon: Sparkles },
  claimed: { color: "var(--color-brand-300)", icon: KeyRound },
  returned: { color: "var(--success)", icon: CheckCheck },
  expired: { color: "var(--warning)", icon: Hourglass },
  cancelled: { color: "var(--danger)", icon: ShieldAlert },
};
const STATUS_ORDER = ["pending", "matched", "claimed", "returned", "expired", "cancelled"];

function StatusDonut({ data }: { data: CountByLabel[] }) {
  const rows = [...data].sort((a, b) => STATUS_ORDER.indexOf(a.key) - STATUS_ORDER.indexOf(b.key)).filter((d) => d.count > 0);
  const total = rows.reduce((sum, d) => sum + d.count, 0);
  const r = 62;
  const c = 2 * Math.PI * r;
  const gap = rows.length > 1 ? 3 : 0;
  // Longueur et point de départ de chaque arc, calculés avant le rendu.
  const arcs = rows.map((d, index) => {
    const start = rows.slice(0, index).reduce((sum, x) => sum + (x.count / total) * c, 0);
    const dash = Math.max((d.count / total) * c - gap, 1);
    return { ...d, start, dash };
  });
  return (
    <Card className="lg:col-span-4" title="Où en sont les pièces" subtitle="Répartition par statut" icon={PackageCheck} delay={0.4}>
      <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col">
        <div className="relative size-44 shrink-0">
          <svg viewBox="0 0 160 160" className="size-full -rotate-90" role="img" aria-label={rows.map((d) => `${d.label} ${d.count}`).join(", ")}>
            <circle cx="80" cy="80" r={r} fill="none" stroke="var(--muted)" strokeWidth="20" />
            {arcs.map((d, index) => (
                <motion.circle
                  key={d.key}
                  cx="80"
                  cy="80"
                  r={r}
                  fill="none"
                  stroke={STATUS_STYLE[d.key]?.color ?? "var(--chart-4)"}
                  strokeWidth="20"
                  strokeDasharray={`${d.dash} ${c - d.dash}`}
                  strokeDashoffset={-d.start}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.5, delay: 0.5 + index * 0.1 }}
                >
                  <title>{`${d.label} : ${d.count}`}</title>
                </motion.circle>
            ))}
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <p className="font-heading text-3xl font-semibold"><AnimatedCounter value={total} /></p>
              <p className="text-xs text-muted-foreground">pièces</p>
            </div>
          </div>
        </div>
        <ul className="w-full space-y-2 text-sm">
          {rows.map((d) => {
            const style = STATUS_STYLE[d.key] ?? STATUS_STYLE.pending;
            const Icon = style.icon;
            return (
              <li key={d.key} className="flex items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-sm" style={{ background: style.color }} aria-hidden />
                <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{d.label}</span>
                <span className="font-semibold tabular">{d.count}</span>
                <span className="w-10 text-right text-xs text-muted-foreground tabular">{Math.round((d.count / total) * 100)} %</span>
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );
}

/* ---------------------------------------------------------------------------
 * Entonnoir
 * ------------------------------------------------------------------------- */
function Funnel({ s }: { s: AdminStats }) {
  const status = Object.fromEntries(s.by_status.map((x) => [x.key, x.count]));
  const steps = [
    { label: "Signalées", value: s.documents_found, icon: ScanLine },
    { label: "Correspondance trouvée", value: (status.matched ?? 0) + (status.claimed ?? 0) + (status.returned ?? 0), icon: Sparkles },
    { label: "Propriétaire vérifié", value: (status.claimed ?? 0) + (status.returned ?? 0), icon: KeyRound },
    { label: "Rendues", value: status.returned ?? 0, icon: PackageCheck },
  ];
  return (
    <Card className="lg:col-span-4" title="Du signalement à la restitution" subtitle="Où les pièces s'arrêtent en chemin" icon={Handshake} delay={0.45}>
      <ol className="space-y-1">
        {steps.map((step, index) => {
          const pct = s.documents_found ? (step.value / s.documents_found) * 100 : 0;
          const previous = steps[index - 1];
          const conversion = previous && previous.value ? Math.round((step.value / previous.value) * 100) : null;
          const last = index === steps.length - 1;
          const Icon = step.icon;
          return (
            <li key={step.label}>
              {conversion !== null && (
                <p className="my-1 pl-7 text-[11px] text-muted-foreground">↓ {conversion} % passent à l&apos;étape suivante</p>
              )}
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <Icon className={cn("size-4", last ? "text-success" : "text-highlight")} aria-hidden /> {step.label}
                </span>
                <span className="font-semibold tabular">{step.value}</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: last ? "var(--chart-2)" : "var(--chart-1)", opacity: last ? 1 : 1 - index * 0.18 }}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(pct, 2)}%` }}
                  transition={{ duration: 1.2, delay: 0.5 + index * 0.12, ease: EASE_OUT }}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/* ---------------------------------------------------------------------------
 * Calendrier d'activité (une case par jour, plus foncée = plus d'activité)
 * ------------------------------------------------------------------------- */
function ActivityCalendar({ timeline }: { timeline: AdminStats["timeline"] }) {
  const days = timeline.slice(-28).map((d) => ({ ...d, total: d.found + d.lost + d.returned }));
  const max = Math.max(...days.map((d) => d.total), 1);
  const busiest = days.reduce((a, b) => (b.total > a.total ? b : a), days[0]);
  const level = (total: number) => (total === 0 ? 0 : Math.ceil((total / max) * 4));
  const fills = ["var(--muted)", "color-mix(in oklab, var(--chart-1) 25%, var(--card))", "color-mix(in oklab, var(--chart-1) 50%, var(--card))", "color-mix(in oklab, var(--chart-1) 75%, var(--card))", "var(--chart-1)"];
  const fmt = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("fr-CI", { weekday: "short", day: "numeric", month: "short" });
  return (
    <Card className="lg:col-span-4" title="Calendrier d'activité" subtitle="4 dernières semaines" icon={FileClock} delay={0.5}>
      <div className="grid grid-cols-7 gap-1.5" role="img" aria-label={`Jour le plus actif : ${busiest ? fmt(busiest.day) : "aucun"}`}>
        {days.map((d, index) => (
          <motion.span
            key={d.day}
            title={`${fmt(d.day)} : ${d.total} événement${d.total > 1 ? "s" : ""}`}
            className="aspect-square rounded-[4px] ring-1 ring-black/[0.03] dark:ring-white/[0.04]"
            style={{ background: fills[level(d.total)] }}
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, delay: 0.5 + index * 0.015 }}
          />
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Pic : <strong className="text-foreground">{busiest ? fmt(busiest.day) : "—"}</strong> ({busiest?.total ?? 0})
        </span>
        <span className="flex items-center gap-1" aria-hidden>
          Moins
          {fills.map((fill) => (
            <span key={fill} className="size-2.5 rounded-[3px]" style={{ background: fill }} />
          ))}
          Plus
        </span>
      </div>
    </Card>
  );
}

/* ---------------------------------------------------------------------------
 * Flux d'activité en direct
 * ------------------------------------------------------------------------- */
const ACTIONS: Record<string, { label: string; icon: LucideIcon; tone: string }> = {
  "found.created": { label: "Pièce trouvée signalée", icon: ScanLine, tone: "bg-glow-100 text-highlight dark:bg-glow-900/50" },
  "lost.created": { label: "Perte déclarée", icon: FileClock, tone: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300" },
  "found.received": { label: "Pièce réceptionnée au relais", icon: Store, tone: "bg-glow-100 text-highlight dark:bg-glow-900/50" },
  "claim.verified": { label: "Propriétaire vérifié, QR émis", icon: KeyRound, tone: "bg-glow-100 text-highlight dark:bg-glow-900/50" },
  "claim.failed": { label: "Numéro erroné", icon: ShieldAlert, tone: "bg-danger-soft text-danger" },
  "pickup.scanned": { label: "QR scanné au relais", icon: ScanLine, tone: "bg-muted text-foreground" },
  "pickup.completed": { label: "Pièce rendue à son propriétaire", icon: CheckCheck, tone: "bg-success-soft text-success" },
  "declaration.moderated": { label: "Déclaration modérée", icon: ShieldAlert, tone: "bg-warning-soft text-warning" },
  "user.updated": { label: "Utilisateur modifié", icon: UserCog, tone: "bg-muted text-foreground" },
};

function LiveFeed() {
  const { data } = useQuery({
    queryKey: ["admin-audit-live"],
    queryFn: () => api<AuditEntry[]>("/admin/audit", { query: { limit: 12 } }),
    refetchInterval: 4000,
  });
  return (
    <Card className="lg:col-span-4" title="En direct" subtitle="Dernières actions sur la plateforme" icon={Sparkles} delay={0.55} right={<span className="live-dot mt-2" aria-label="en direct" />}>
      <ul className="-mx-2 max-h-[330px] space-y-0.5 overflow-y-auto px-2" aria-live="polite">
        <AnimatePresence initial={false}>
          {(data ?? []).map((entry) => {
            const meta = ACTIONS[entry.action] ?? { label: entry.action, icon: Sparkles, tone: "bg-muted text-foreground" };
            const Icon = meta.icon;
            return (
              <motion.li
                key={entry.id}
                layout
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.45 }}
                className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-muted/60"
              >
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", meta.tone)}>
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm">{meta.label}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(entry.created_at)}</span>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </Card>
  );
}

/* ---------------------------------------------------------------------------
 * Assemblage
 * ------------------------------------------------------------------------- */
export function CommandCenter() {
  const now = useClock();
  const query = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => api<AdminStats>("/admin/stats"),
    refetchInterval: 15000,
  });
  if (query.isPending) return <LoadingState label="Mise en route du centre de contrôle…" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const s = query.data;

  const found = s.timeline.map((d) => d.found);
  const returned = s.timeline.map((d) => d.returned);
  const lost = s.timeline.map((d) => d.lost);
  const awaiting = s.by_relay.reduce((sum, r) => sum + r.awaiting, 0);

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border bg-card px-5 py-4 shadow-[var(--shadow-card)] sm:px-6">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-success">
            <span className="live-dot" /> En direct · actualisé toutes les 15 s
          </p>
          <h2 className="display mt-1.5 text-3xl sm:text-4xl">Centre de contrôle</h2>
        </div>
        <div className="text-right">
          <p className="font-mono text-2xl font-semibold tabular sm:text-3xl" suppressHydrationWarning>
            {now ? now.toLocaleTimeString("fr-CI") : "--:--:--"}
          </p>
          <p className="text-sm text-muted-foreground first-letter:uppercase" suppressHydrationWarning>
            {now ? now.toLocaleDateString("fr-CI", { weekday: "long", day: "numeric", month: "long" }) : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
        {/* 1. Indicateurs clés */}
        <KpiCard label="Pièces signalées" value={s.documents_found} icon={ScanLine} tone="blue" series={found}
          trend={weekTrend(found).pct} good="up" footnote="sur 7 jours" delay={0} />
        <KpiCard label="Pièces rendues" value={s.documents_returned} icon={CheckCheck} tone="green" series={returned}
          trend={weekTrend(returned).pct} good="up" footnote="sur 7 jours" delay={0.05} />
        <KpiCard label="Pertes déclarées" value={s.lost_reports} icon={FileClock} tone="violet" series={lost}
          trend={weekTrend(lost).pct} good="neutral" footnote="sur 7 jours" delay={0.1} />
        <KpiCard label="En attente aux relais" value={s.pending_at_relays} icon={Store} tone="ink"
          series={s.timeline.map((d) => Math.max(d.found - d.returned, 0))}
          footnote={<><strong className="text-foreground">{awaiting}</strong> autres pas encore déposées</>} delay={0.15} />

        {/* 2. Réussite + activité */}
        <div className="sm:col-span-2 lg:col-span-4 lg:flex"><SuccessGauge s={s} /></div>
        <div className="sm:col-span-2 lg:col-span-8">
          <ActivityChart timeline={s.timeline} />
        </div>

        {/* 3. À traiter + carte */}
        <div className="sm:col-span-2 lg:col-span-4 lg:flex"><AlertsCard alerts={s.alerts} /></div>
        <Card className="overflow-hidden p-0 sm:col-span-2 sm:p-0 lg:col-span-8" delay={0.3}>
          <div className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
            <div>
              <h3 className="font-heading text-lg font-semibold">Carte thermique · Abidjan</h3>
              <p className="text-sm text-muted-foreground">Lieux où les pièces sont trouvées</p>
            </div>
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">{s.by_commune.length} communes</span>
          </div>
          <div className="mt-4 h-[340px] sm:h-[380px]">
            <HeatMap data={s.by_commune} />
          </div>
        </Card>

        {/* 4. Relais + statuts */}
        <div className="sm:col-span-2 lg:col-span-8 lg:flex"><RelayPerformanceCard relays={s.by_relay} /></div>
        <div className="sm:col-span-2 lg:col-span-4 lg:flex"><StatusDonut data={s.by_status} /></div>

        {/* 5. Entonnoir, calendrier, direct */}
        <div className="sm:col-span-2 lg:col-span-4 lg:flex"><Funnel s={s} /></div>
        <div className="lg:col-span-4 lg:flex"><ActivityCalendar timeline={s.timeline} /></div>
        <div className="lg:col-span-4 lg:flex"><LiveFeed /></div>

        {/* 6. Classements */}
        <div className="sm:col-span-2 lg:col-span-6">
          <RankingChart title="Communes les plus concernées" subtitle="Lieu où les pièces ont été trouvées" data={s.by_commune} />
        </div>
        <div className="sm:col-span-2 lg:col-span-6">
          <RankingChart title="Types de pièces" subtitle="Pièces signalées par type" data={s.by_doc_type} />
        </div>
      </div>
    </div>
  );
}
