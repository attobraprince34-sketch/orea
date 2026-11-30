"use client";

/**
 * Journal d'audit : tableau paginé côté serveur, triable (auteur, action, date)
 * et filtrable par famille d'actions. Chaque ligne a un statut lisible
 * (couleur + libellé) et un menu d'actions (détail, copie, filtre).
 */

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  Bot,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  Copy,
  Eye,
  Filter,
  MoreHorizontal,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/feedback/states";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import type { AuditRow, Page } from "@/lib/types";
import { cn } from "@/lib/utils";

/* ---------------------------------------------------------------------------
 * Référentiels
 * ------------------------------------------------------------------------- */
const CATEGORIES = [
  { value: "", label: "Tout" },
  { value: "declarations", label: "Déclarations" },
  { value: "claims", label: "Réclamations" },
  { value: "pickups", label: "Restitutions" },
  { value: "moderation", label: "Modération" },
  { value: "relays", label: "Points relais" },
  { value: "users", label: "Utilisateurs" },
] as const;
type Category = (typeof CATEGORIES)[number]["value"];

const FAMILY: Record<string, { label: string; category: Category }> = {
  found: { label: "Déclaration", category: "declarations" },
  lost: { label: "Déclaration", category: "declarations" },
  claim: { label: "Réclamation", category: "claims" },
  pickup: { label: "Restitution", category: "pickups" },
  declaration: { label: "Modération", category: "moderation" },
  relay: { label: "Point relais", category: "relays" },
  user: { label: "Utilisateur", category: "users" },
};

type Tone = "success" | "danger" | "info" | "warning" | "violet" | "neutral";
const ACTIONS: Record<string, { label: string; status: string; tone: Tone }> = {
  "found.created": { label: "Pièce trouvée déclarée", status: "Créé", tone: "info" },
  "lost.created": { label: "Perte déclarée", status: "Créé", tone: "info" },
  "lost.cancelled": { label: "Perte clôturée", status: "Clôturé", tone: "neutral" },
  "found.received": { label: "Réception au relais", status: "Réussi", tone: "success" },
  "claim.verified": { label: "Numéro vérifié, QR émis", status: "Réussi", tone: "success" },
  "claim.failed": { label: "Échec de vérification", status: "Échec", tone: "danger" },
  "pickup.scanned": { label: "QR scanné au relais", status: "En cours", tone: "warning" },
  "pickup.completed": { label: "Pièce restituée", status: "Réussi", tone: "success" },
  "declaration.moderated": { label: "Déclaration modérée", status: "Modéré", tone: "violet" },
  "relay.created": { label: "Point relais créé", status: "Créé", tone: "info" },
  "relay.updated": { label: "Point relais modifié", status: "Modifié", tone: "warning" },
  "relay.deactivated": { label: "Point relais désactivé", status: "Désactivé", tone: "danger" },
  "user.updated": { label: "Utilisateur modifié", status: "Modifié", tone: "warning" },
};

const TONE: Record<Tone, string> = {
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  info: "bg-glow-100 text-highlight dark:bg-glow-900/50",
  warning: "bg-warning-soft text-warning",
  violet: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  neutral: "bg-muted text-muted-foreground",
};

const ROLE: Record<string, { label: string; avatar: string }> = {
  admin: { label: "Administrateur", avatar: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300" },
  relay: { label: "Point relais", avatar: "bg-glow-100 text-highlight dark:bg-glow-900/50" },
  user: { label: "Utilisateur", avatar: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
};

const META_LABELS: Record<string, string> = {
  attempt: "Tentative n°",
  ip: "Adresse IP",
  claim: "Réclamation",
  found: "Pièce",
  name: "Nom",
  fields: "Champs modifiés",
  role: "Rôle",
  is_active: "Actif",
  status: "Statut",
};

function actionOf(row: AuditRow) {
  return ACTIONS[row.action] ?? { label: row.action, status: "Info", tone: "neutral" as Tone };
}
function familyOf(row: AuditRow) {
  return FAMILY[row.action.split(".")[0]] ?? { label: "Autre", category: "" as Category };
}
function reference(target: string | null) {
  return target ? `#${target.replace(/-/g, "").slice(0, 8).toUpperCase()}` : "—";
}
function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
function formatDate(value: string) {
  const date = new Date(value);
  return {
    day: date.toLocaleDateString("fr-CI", { day: "numeric", month: "short", year: "numeric" }),
    time: date.toLocaleTimeString("fr-CI", { hour: "2-digit", minute: "2-digit" }),
  };
}

/**
 * Pages affichées : 01 02 … 07 [08] 09 … 23 24 (toujours les deux premières et
 * dernières) ; près d'un bord, les quatre premières (ou dernières) : 01 [02] 03 04 … 23 24.
 */
function pageWindow(current: number, last: number): (number | "…")[] {
  const pages = new Set([1, 2, last - 1, last, current - 1, current, current + 1]);
  if (current <= 3) [3, 4].forEach((p) => pages.add(p));
  if (current >= last - 2) [last - 3, last - 2].forEach((p) => pages.add(p));
  const sorted = [...pages].filter((p) => p >= 1 && p <= last).sort((a, b) => a - b);
  const result: (number | "…")[] = [];
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) result.push("…");
    result.push(page);
  });
  return result;
}

/* ---------------------------------------------------------------------------
 * Composants
 * ------------------------------------------------------------------------- */
type SortKey = "actor" | "action" | "date";

function SortHeader({
  label,
  column,
  sort,
  order,
  onSort,
  className,
}: {
  label: string;
  column: SortKey;
  sort: SortKey;
  order: "asc" | "desc";
  onSort: (column: SortKey) => void;
  className?: string;
}) {
  const active = sort === column;
  const Icon = !active ? ChevronsUpDown : order === "asc" ? ChevronUp : ChevronDown;
  return (
    <th scope="col" className={cn("px-4 py-3 font-medium", className)} aria-sort={active ? (order === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn("inline-flex items-center gap-1 rounded transition-colors hover:text-foreground", active && "text-foreground")}
      >
        {label}
        <Icon className="size-3.5" aria-hidden />
      </button>
    </th>
  );
}

function Avatar({ row }: { row: AuditRow }) {
  if (!row.actor_name) {
    return (
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
        <Bot className="size-4" aria-hidden />
      </span>
    );
  }
  return (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-full font-heading text-xs font-bold", ROLE[row.actor_role ?? ""]?.avatar ?? "bg-muted")}>
      {initials(row.actor_name)}
    </span>
  );
}

function Pagination({
  page,
  total,
  size,
  onPage,
}: {
  page: number;
  total: number;
  size: number;
  onPage: (page: number) => void;
}) {
  const last = Math.max(1, Math.ceil(total / size));
  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  const nav = "inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40";
  return (
    <nav aria-label="Pagination du journal" className="flex flex-col items-center gap-3 border-t px-4 py-3 sm:flex-row sm:justify-between">
      <button type="button" className={cn(nav, "order-2 sm:order-1")} onClick={() => onPage(page - 1)} disabled={page <= 1}>
        <ChevronLeft className="size-4" aria-hidden /> Précédent
      </button>

      <div className="order-1 flex flex-col items-center gap-1.5 sm:order-2">
        <ol className="flex items-center gap-1">
          {pageWindow(page, last).map((item, index) =>
            item === "…" ? (
              <li key={`gap-${index}`} className="px-1.5 text-sm text-muted-foreground" aria-hidden>…</li>
            ) : (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onPage(item)}
                  aria-current={item === page ? "page" : undefined}
                  aria-label={`Page ${item}`}
                  className={cn(
                    "relative grid h-8 min-w-8 place-items-center rounded-md px-1.5 text-sm tabular transition-colors",
                    item === page ? "font-semibold text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {item === page && (
                    <motion.span
                      layoutId="audit-page"
                      className="absolute inset-0 rounded-md bg-highlight"
                      transition={{ type: "spring", stiffness: 500, damping: 38 }}
                    />
                  )}
                  <span className="relative">{String(item).padStart(2, "0")}</span>
                </button>
              </li>
            ),
          )}
        </ol>
        <p className="text-xs text-muted-foreground tabular">
          {from}–{to} sur {total} actions
        </p>
      </div>

      <button type="button" className={cn(nav, "order-3")} onClick={() => onPage(page + 1)} disabled={page >= last}>
        Suivant <ChevronRight className="size-4" aria-hidden />
      </button>
    </nav>
  );
}

function DetailDialog({ row, onClose }: { row: AuditRow | null; onClose: () => void }) {
  const meta = row ? Object.entries(row.meta) : [];
  return (
    <Dialog open={row !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {row && (
          <>
            <DialogHeader>
              <DialogTitle>{actionOf(row).label}</DialogTitle>
              <DialogDescription>
                {formatDate(row.created_at).day} à {formatDate(row.created_at).time} · {familyOf(row).label}
              </DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Auteur</dt>
              <dd className="font-medium">{row.actor_name ?? "Système"}{row.actor_role && ` · ${ROLE[row.actor_role]?.label ?? row.actor_role}`}</dd>
              <dt className="text-muted-foreground">Référence</dt>
              <dd className="font-mono text-xs break-all">{row.target ?? "—"}</dd>
              <dt className="text-muted-foreground">Statut</dt>
              <dd><span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", TONE[actionOf(row).tone])}>{actionOf(row).status}</span></dd>
              {meta.map(([key, value]) => (
                <div key={key} className="contents">
                  <dt className="text-muted-foreground">{META_LABELS[key] ?? key}</dt>
                  <dd className="break-all">{String(value)}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ---------------------------------------------------------------------------
 * Tableau
 * ------------------------------------------------------------------------- */
export function AuditTable() {
  const [category, setCategory] = useState<Category>("");
  const [sort, setSort] = useState<SortKey>("date");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [detail, setDetail] = useState<AuditRow | null>(null);

  const query = useQuery({
    queryKey: ["admin-audit-log", category, sort, order, page, size],
    queryFn: () =>
      api<Page<AuditRow>>("/admin/audit-log", {
        query: { category: category || undefined, sort, order, page, size },
      }),
    placeholderData: keepPreviousData,
  });

  const onSort = (column: SortKey) => {
    if (column === sort) setOrder(order === "asc" ? "desc" : "asc");
    else {
      setSort(column);
      setOrder(column === "date" ? "desc" : "asc");
    }
    setPage(1);
  };
  const onCategory = (value: Category) => {
    setCategory(value);
    setPage(1);
  };
  const copy = async (row: AuditRow) => {
    if (!row.target) return;
    await navigator.clipboard.writeText(row.target);
    toast.success("Référence copiée");
  };

  if (query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const data = query.data;

  return (
    <div className="space-y-4">
      {/* Filtres */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="scrollbar-none flex gap-1 overflow-x-auto rounded-full bg-muted p-1" role="group" aria-label="Famille d'actions">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => onCategory(c.value)}
              aria-pressed={category === c.value}
              className={cn(
                "relative h-8 shrink-0 rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
                category === c.value ? "text-ink-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {category === c.value && (
                <motion.span layoutId="audit-category" className="absolute inset-0 rounded-full bg-ink" transition={{ type: "spring", stiffness: 460, damping: 36 }} />
              )}
              <span className="relative">{c.label}</span>
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Lignes par page
          <select
            value={size}
            onChange={(e) => {
              setSize(Number(e.target.value));
              setPage(1);
            }}
            className="h-9 rounded-[8px] border border-input bg-card px-2 text-sm text-foreground"
          >
            {[10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>

      {/* Tableau */}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-[var(--shadow-card)]">
        {data.items.length === 0 ? (
          <div className="p-8"><EmptyState title="Aucune action" description="Rien n'a encore été enregistré pour cette famille." /></div>
        ) : (
          <div className={cn("overflow-x-auto transition-opacity", query.isFetching && "opacity-60")}>
            <table className="w-full min-w-[860px] text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <SortHeader label="Auteur" column="actor" sort={sort} order={order} onSort={onSort} className="pl-5" />
                  <th scope="col" className="px-4 py-3 font-medium">Référence</th>
                  <SortHeader label="Action" column="action" sort={sort} order={order} onSort={onSort} />
                  <th scope="col" className="px-4 py-3 font-medium">Famille</th>
                  <SortHeader label="Date" column="date" sort={sort} order={order} onSort={onSort} />
                  <th scope="col" className="px-4 py-3 font-medium">Statut</th>
                  <th scope="col" className="px-4 py-3 pr-5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false} mode="popLayout">
                  {data.items.map((row, index) => {
                    const action = actionOf(row);
                    const family = familyOf(row);
                    const date = formatDate(row.created_at);
                    return (
                      <motion.tr
                        key={row.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.25, delay: index * 0.02 }}
                        className="border-b transition-colors last:border-0 hover:bg-muted/50"
                      >
                        <td className="py-3 pr-4 pl-5">
                          <div className="flex items-center gap-3">
                            <Avatar row={row} />
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{row.actor_name ?? "Système"}</p>
                              <p className="text-xs text-muted-foreground">{row.actor_role ? ROLE[row.actor_role]?.label : "Automatique"}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[13px] text-muted-foreground">{reference(row.target)}</td>
                        <td className="px-4 py-3">{action.label}</td>
                        <td className="px-4 py-3 text-muted-foreground">{family.label}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {date.day}
                          <span className="ml-1.5 text-muted-foreground">{date.time}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn("inline-flex rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap", TONE[action.tone])}>
                            {action.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 pr-5 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="inline-grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                aria-label={`Actions pour « ${action.label} »`}
                              >
                                <MoreHorizontal className="size-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5">
                              <DropdownMenuItem onSelect={() => setDetail(row)} className="rounded-lg">
                                <Eye /> Voir le détail
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => copy(row)} disabled={!row.target} className="rounded-lg">
                                <Copy /> Copier la référence
                              </DropdownMenuItem>
                              {family.category && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onSelect={() => onCategory(family.category)} className="rounded-lg">
                                    <Filter /> Voir toute la famille
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={data.page} total={data.total} size={data.size} onPage={setPage} />
      </div>

      <DetailDialog row={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
