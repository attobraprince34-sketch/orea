"use client";

/**
 * Briques communes aux tableaux de l'administration : en-tête triable,
 * calcul des pages à afficher, et quatre styles de pagination
 * (un par tableau, pour donner à chacun sa personnalité).
 */

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
  Search,
} from "lucide-react";
import { motion } from "motion/react";
import { useId, useState } from "react";

import { cn } from "@/lib/utils";

export type SortOrder = "asc" | "desc";

/**
 * Pages affichées : 01 02 … 07 [08] 09 … 23 24 (toujours les deux premières et
 * dernières) ; près d'un bord, les quatre premières (ou dernières) : 01 [02] 03 04 … 23 24.
 */
export function pageWindow(current: number, last: number): (number | "…")[] {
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

/** Inverse l'ordre si on reclique sur la même colonne, sinon trie dans le sens naturel. */
export function nextSort<K extends string>(
  column: K,
  current: K,
  order: SortOrder,
  naturalOrder: (column: K) => SortOrder = () => "asc",
): { sort: K; order: SortOrder } {
  if (column === current) return { sort: column, order: order === "asc" ? "desc" : "asc" };
  return { sort: column, order: naturalOrder(column) };
}

export function SortHeader<K extends string>({
  label,
  column,
  sort,
  order,
  onSort,
  className,
}: {
  label: string;
  column: K;
  sort: K;
  order: SortOrder;
  onSort: (column: K) => void;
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

/** Champ de recherche avec loupe, validé à la frappe (le parent temporise). */
export function SearchInput({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn("relative", className)}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-[8px] border border-input bg-card pr-3 pl-9 text-sm outline-none transition-colors placeholder:text-muted-foreground/80 focus:border-highlight"
      />
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * Pagination
 * ------------------------------------------------------------------------- */
export type PaginationVariant = "squares" | "pills" | "boxed" | "underline";

type PaginationProps = {
  page: number;
  total: number;
  size: number;
  onPage: (page: number) => void;
  /** Nom des éléments, au pluriel (« actions », « points relais »…). */
  noun: string;
  /** Libellé de la navigation, pour les lecteurs d'écran. */
  label: string;
  /** Identifiant d'animation unique par tableau (pastille qui glisse). */
  motionId: string;
  variant: PaginationVariant;
};

function range(page: number, total: number, size: number) {
  return {
    last: Math.max(1, Math.ceil(total / size)),
    from: total === 0 ? 0 : (page - 1) * size + 1,
    to: Math.min(page * size, total),
  };
}

export function Pagination(props: PaginationProps) {
  if (props.variant === "pills") return <PillsPagination {...props} />;
  if (props.variant === "boxed") return <BoxedPagination {...props} />;
  if (props.variant === "underline") return <UnderlinePagination {...props} />;
  return <SquaresPagination {...props} />;
}

/** Journal : « ‹ Précédent · 01 02 [03] … 14 · Suivant › », page active en carré bleu. */
function SquaresPagination({ page, total, size, onPage, noun, label, motionId }: PaginationProps) {
  const { last, from, to } = range(page, total, size);
  const nav = "inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-sm font-medium transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40";
  return (
    <nav aria-label={label} className="flex flex-col items-center gap-3 border-t px-4 py-3 sm:flex-row sm:justify-between">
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
                    <motion.span layoutId={motionId} className="absolute inset-0 rounded-md bg-highlight" transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                  )}
                  <span className="relative">{String(item).padStart(2, "0")}</span>
                </button>
              </li>
            ),
          )}
        </ol>
        <p className="text-xs text-muted-foreground tabular">{from}–{to} sur {total} {noun}</p>
      </div>
      <button type="button" className={cn(nav, "order-3")} onClick={() => onPage(page + 1)} disabled={page >= last}>
        Suivant <ChevronRight className="size-4" aria-hidden />
      </button>
    </nav>
  );
}

/** Points relais : boutons ronds, « Précédent / Suivant » en pilules encadrées. */
function PillsPagination({ page, total, size, onPage, noun, label, motionId }: PaginationProps) {
  const { last, from, to } = range(page, total, size);
  const pill = "inline-flex h-9 items-center gap-1.5 rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:border-foreground/30 hover:bg-muted disabled:pointer-events-none disabled:opacity-40";
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/40 px-4 py-3">
      <button type="button" className={pill} onClick={() => onPage(page - 1)} disabled={page <= 1}>
        <ChevronLeft className="size-4" aria-hidden /> Précédent
      </button>
      <div className="flex items-center gap-3">
        <ol className="flex items-center gap-1.5">
          {pageWindow(page, last).map((item, index) =>
            item === "…" ? (
              <li key={`gap-${index}`} className="px-1 text-sm text-muted-foreground" aria-hidden>…</li>
            ) : (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onPage(item)}
                  aria-current={item === page ? "page" : undefined}
                  aria-label={`Page ${item}`}
                  className={cn(
                    "relative grid size-9 place-items-center rounded-full text-sm tabular transition-colors",
                    item === page ? "font-semibold text-white" : "text-muted-foreground hover:bg-card hover:text-foreground",
                  )}
                >
                  {item === page && (
                    <motion.span layoutId={motionId} className="absolute inset-0 rounded-full bg-highlight shadow-[0_6px_16px_-6px_rgb(23_105_224/0.7)]" transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                  )}
                  <span className="relative">{item}</span>
                </button>
              </li>
            ),
          )}
        </ol>
        <span className="hidden text-xs text-muted-foreground tabular sm:inline">{from}–{to} sur {total} {noun}</span>
      </div>
      <button type="button" className={pill} onClick={() => onPage(page + 1)} disabled={page >= last}>
        Suivant <ChevronRight className="size-4" aria-hidden />
      </button>
    </nav>
  );
}

/** Utilisateurs : compteur à gauche, cases encadrées à droite avec première / dernière page. */
function BoxedPagination({ page, total, size, onPage, noun, label, motionId }: PaginationProps) {
  const { last, from, to } = range(page, total, size);
  const box = "relative grid size-8 place-items-center rounded-md border bg-card text-sm tabular transition-colors hover:border-foreground/30 disabled:pointer-events-none disabled:opacity-40";
  return (
    <nav aria-label={label} className="flex flex-col items-center gap-3 border-t px-4 py-3 sm:flex-row sm:justify-between">
      <p className="text-sm text-muted-foreground tabular">
        Affichage <strong className="text-foreground">{from}–{to}</strong> sur <strong className="text-foreground">{total}</strong> {noun}
      </p>
      <ol className="flex items-center gap-1">
        <li><button type="button" className={box} onClick={() => onPage(1)} disabled={page <= 1} aria-label="Première page"><ChevronsLeft className="size-4" /></button></li>
        <li><button type="button" className={box} onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Page précédente"><ChevronLeft className="size-4" /></button></li>
        {pageWindow(page, last).map((item, index) =>
          item === "…" ? (
            <li key={`gap-${index}`} className="px-1 text-sm text-muted-foreground" aria-hidden>…</li>
          ) : (
            <li key={item}>
              <button
                type="button"
                onClick={() => onPage(item)}
                aria-current={item === page ? "page" : undefined}
                aria-label={`Page ${item}`}
                className={cn(box, item === page ? "border-transparent font-semibold text-ink-foreground" : "text-muted-foreground")}
              >
                {item === page && (
                  <motion.span layoutId={motionId} className="absolute inset-[-1px] rounded-md bg-ink" transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                )}
                <span className="relative">{item}</span>
              </button>
            </li>
          ),
        )}
        <li><button type="button" className={box} onClick={() => onPage(page + 1)} disabled={page >= last} aria-label="Page suivante"><ChevronRight className="size-4" /></button></li>
        <li><button type="button" className={box} onClick={() => onPage(last)} disabled={page >= last} aria-label="Dernière page"><ChevronsRight className="size-4" /></button></li>
      </ol>
    </nav>
  );
}

/** Modération : numéros soulignés en bleu, et saisie directe d'une page. */
function UnderlinePagination({ page, total, size, onPage, noun, label, motionId }: PaginationProps) {
  const { last, from, to } = range(page, total, size);
  const [draft, setDraft] = useState("");
  const inputId = useId();
  const link = "inline-flex items-center gap-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-40";
  const go = (event: React.FormEvent) => {
    event.preventDefault();
    const target = Number(draft);
    if (Number.isInteger(target) && target >= 1 && target <= last) onPage(target);
    setDraft("");
  };
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-4 border-t px-5 py-3">
      <div className="flex items-center gap-5">
        <button type="button" className={link} onClick={() => onPage(page - 1)} disabled={page <= 1}>
          <ChevronLeft className="size-4" aria-hidden /> Préc.
        </button>
        <ol className="flex items-center gap-3">
          {pageWindow(page, last).map((item, index) =>
            item === "…" ? (
              <li key={`gap-${index}`} className="text-sm text-muted-foreground" aria-hidden>…</li>
            ) : (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onPage(item)}
                  aria-current={item === page ? "page" : undefined}
                  aria-label={`Page ${item}`}
                  className={cn("relative px-1 pb-1.5 pt-1 text-sm tabular transition-colors", item === page ? "font-semibold text-highlight" : "text-muted-foreground hover:text-foreground")}
                >
                  {item}
                  {item === page && (
                    <motion.span layoutId={motionId} className="absolute inset-x-0 -bottom-px h-[3px] rounded-full bg-highlight" transition={{ type: "spring", stiffness: 500, damping: 38 }} />
                  )}
                </button>
              </li>
            ),
          )}
        </ol>
        <button type="button" className={link} onClick={() => onPage(page + 1)} disabled={page >= last}>
          Suiv. <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
      <div className="flex items-center gap-4">
        <span className="text-xs text-muted-foreground tabular">{from}–{to} sur {total} {noun}</span>
        <form onSubmit={go} className="flex items-center gap-2 text-sm text-muted-foreground">
          <label htmlFor={inputId}>Aller à la page</label>
          <input
            id={inputId}
            inputMode="numeric"
            value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
            placeholder={String(page)}
            className="h-8 w-12 rounded-md border border-input bg-card text-center text-sm text-foreground tabular outline-none focus:border-highlight"
          />
        </form>
      </div>
    </nav>
  );
}
