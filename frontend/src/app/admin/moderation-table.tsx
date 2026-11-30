"use client";

/**
 * Modération : chaque ligne porte un liseré coloré selon son statut, et le
 * statut se change directement depuis sa pastille (menu déroulant). Toute
 * modification est enregistrée dans le journal d'audit.
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Car,
  ChevronDown,
  Copy,
  FileText,
  Globe,
  GraduationCap,
  IdCard,
  MoreHorizontal,
  RotateCcw,
  ScanLine,
  SearchX,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/feedback/states";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api, errorMessage } from "@/lib/api";
import { COMMUNE_LABEL } from "@/lib/constants";
import type { DeclarationAdmin, DeclarationStatus, DocType, Page } from "@/lib/types";
import { cn } from "@/lib/utils";
import { nextSort, Pagination, SearchInput, SortHeader, type SortOrder } from "./table-kit";

const PAGE_SIZE = 10;
type SortKey = "holder" | "date" | "status";
type Kind = "found" | "lost";

const STATUSES: { value: DeclarationStatus; label: string; accent: string; pill: string }[] = [
  { value: "pending", label: "En attente", accent: "var(--chart-4)", pill: "bg-muted text-foreground" },
  { value: "matched", label: "Correspondance", accent: "var(--chart-1)", pill: "bg-glow-100 text-highlight dark:bg-glow-900/50" },
  { value: "claimed", label: "Réclamée", accent: "var(--color-brand-300)", pill: "bg-brand-100 text-brand-800 dark:bg-brand-900/60 dark:text-brand-200" },
  { value: "returned", label: "Restituée", accent: "var(--success)", pill: "bg-success-soft text-success" },
  { value: "expired", label: "Expirée", accent: "var(--warning)", pill: "bg-warning-soft text-warning" },
  { value: "cancelled", label: "Annulée", accent: "var(--danger)", pill: "bg-danger-soft text-danger" },
];
const STATUS = Object.fromEntries(STATUSES.map((s) => [s.value, s])) as Record<DeclarationStatus, (typeof STATUSES)[number]>;

const DOC_ICON: Record<DocType, typeof IdCard> = {
  cni: IdCard,
  passeport: Globe,
  permis: Car,
  carte_etudiant: GraduationCap,
  carte_grise: FileText,
  attestation: FileText,
};

function useDebounced<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export function ModerationTable() {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<Kind>("found");
  const [status, setStatus] = useState<DeclarationStatus | "">("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("date");
  const [order, setOrder] = useState<SortOrder>("desc");
  const [page, setPage] = useState(1);
  const q = useDebounced(search.trim());

  const query = useQuery({
    queryKey: ["admin-declarations", kind, status, q, sort, order, page],
    queryFn: () =>
      api<Page<DeclarationAdmin>>("/admin/declarations", {
        query: { kind, status: status || undefined, q: q || undefined, sort, order, page, size: PAGE_SIZE },
      }),
    placeholderData: keepPreviousData,
  });

  const moderate = useMutation({
    mutationFn: ({ row, value }: { row: DeclarationAdmin; value: DeclarationStatus }) =>
      api(`/admin/declarations/${row.kind}/${row.id}`, { method: "PATCH", body: { status: value, reason: "Modération" } }),
    onSuccess: (_, { value }) => {
      toast.success(`Statut passé à « ${STATUS[value].label} » (enregistré dans le journal).`);
      queryClient.invalidateQueries({ queryKey: ["admin-declarations"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const change = (row: DeclarationAdmin, value: DeclarationStatus) => {
    if (value !== row.status) moderate.mutate({ row, value });
  };
  const onSort = (column: SortKey) => {
    const next = nextSort(column, sort, order, (c) => (c === "date" ? "desc" : "asc"));
    setSort(next.sort);
    setOrder(next.order);
    setPage(1);
  };
  const copyId = async (row: DeclarationAdmin) => {
    await navigator.clipboard.writeText(row.id);
    toast.success("Référence copiée");
  };

  if (query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const data = query.data;

  return (
    <div className="space-y-4">
      {/* Barre d'outils : type de déclaration en grands onglets, statuts en puces à point coloré */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="group" aria-label="Type de déclaration">
          {([["found", "Pièces trouvées", ScanLine], ["lost", "Pertes déclarées", SearchX]] as const).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              onClick={() => { setKind(value); setPage(1); }}
              aria-pressed={kind === value}
              className={cn(
                "relative inline-flex h-9 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors",
                kind === value ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {kind === value && (
                <motion.span layoutId="moderation-kind" className="absolute inset-0 rounded-lg bg-card shadow-sm" transition={{ type: "spring", stiffness: 460, damping: 36 }} />
              )}
              <Icon className="relative size-4" aria-hidden />
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Nom sur la pièce…" label="Rechercher une déclaration" className="w-64" />
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par statut">
        {[{ value: "" as const, label: "Tous les statuts", accent: "var(--foreground)" }, ...STATUSES].map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => { setStatus(s.value); setPage(1); }}
            aria-pressed={status === s.value}
            className={cn(
              "inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors",
              status === s.value ? "border-foreground/60 bg-card text-foreground shadow-sm" : "border-transparent bg-muted/60 text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="size-2 rounded-full" style={{ background: s.accent }} aria-hidden />
            {s.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card shadow-[var(--shadow-card)]">
        {data.items.length === 0 ? (
          <div className="p-8"><EmptyState title="Rien à modérer" description="Aucune déclaration ne correspond à ces filtres." /></div>
        ) : (
          <div className={cn("overflow-x-auto transition-opacity", query.isFetching && "opacity-60")}>
            <table className="w-full min-w-[920px] border-separate border-spacing-0 text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <SortHeader label="Pièce" column="holder" sort={sort} order={order} onSort={onSort} className="border-b pl-6" />
                  <th scope="col" className="border-b px-4 py-3 font-medium">Auteur</th>
                  <th scope="col" className="border-b px-4 py-3 font-medium">Commune</th>
                  <SortHeader label="Déclarée le" column="date" sort={sort} order={order} onSort={onSort} className="border-b" />
                  <SortHeader label="Statut" column="status" sort={sort} order={order} onSort={onSort} className="border-b" />
                  <th scope="col" className="border-b px-4 py-3 pr-5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false} mode="popLayout">
                  {data.items.map((row, index) => {
                    const meta = STATUS[row.status];
                    const Icon = DOC_ICON[row.doc_type] ?? FileText;
                    return (
                      <motion.tr
                        key={row.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.25, delay: index * 0.025 }}
                        className="group transition-colors hover:bg-muted/45"
                      >
                        {/* Liseré de statut, à gauche de la ligne */}
                        <td className="border-b py-3 pr-4 pl-6 group-last:border-b-0" style={{ boxShadow: `inset 4px 0 0 ${meta.accent}` }}>
                          <div className="flex items-center gap-3">
                            <span className="grid size-9 shrink-0 place-items-center rounded-lg border bg-muted/50 text-foreground">
                              <Icon className="size-4" aria-hidden />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{row.holder_name}</p>
                              <p className="truncate text-xs text-muted-foreground">{row.doc_type_label}</p>
                            </div>
                          </div>
                        </td>
                        <td className="border-b px-4 py-3 group-last:border-b-0">
                          <p className="truncate">{row.author_name}</p>
                          <p className="truncate text-xs text-muted-foreground">{row.author_email}</p>
                        </td>
                        <td className="border-b px-4 py-3 text-muted-foreground group-last:border-b-0">
                          {row.commune ? COMMUNE_LABEL[row.commune] ?? row.commune : "—"}
                        </td>
                        <td className="border-b px-4 py-3 whitespace-nowrap group-last:border-b-0">
                          {new Date(row.created_at).toLocaleDateString("fr-CI", { day: "numeric", month: "short", year: "numeric" })}
                        </td>
                        <td className="border-b px-4 py-3 group-last:border-b-0">
                          {/* La pastille est aussi le sélecteur de statut */}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className={cn("inline-flex items-center gap-1 rounded-full py-1 pr-2 pl-3 text-xs font-semibold whitespace-nowrap transition-shadow hover:ring-2 hover:ring-ring/30", meta.pill)}
                                aria-label={`Statut : ${meta.label}. Changer le statut de ${row.holder_name}`}
                              >
                                {meta.label}
                                <ChevronDown className="size-3.5 opacity-70" aria-hidden />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-52 rounded-xl p-1.5">
                              <DropdownMenuLabel className="text-xs text-muted-foreground">Changer le statut</DropdownMenuLabel>
                              <DropdownMenuRadioGroup value={row.status} onValueChange={(v) => change(row, v as DeclarationStatus)}>
                                {STATUSES.map((s) => (
                                  <DropdownMenuRadioItem key={s.value} value={s.value} className="rounded-lg">
                                    <span className="size-2 rounded-full" style={{ background: s.accent }} aria-hidden />
                                    {s.label}
                                  </DropdownMenuRadioItem>
                                ))}
                              </DropdownMenuRadioGroup>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                        <td className="border-b px-4 py-3 pr-5 text-right group-last:border-b-0">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button type="button" className="inline-grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" aria-label={`Actions pour ${row.holder_name}`}>
                                <MoreHorizontal className="size-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56 rounded-xl p-1.5">
                              <DropdownMenuItem onSelect={() => change(row, "pending")} disabled={row.status === "pending"} className="rounded-lg">
                                <RotateCcw /> Remettre en attente
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => copyId(row)} className="rounded-lg"><Copy /> Copier la référence</DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onSelect={() => change(row, "cancelled")} disabled={row.status === "cancelled"} className="rounded-lg text-danger focus:text-danger">
                                <Ban /> Annuler la déclaration
                              </DropdownMenuItem>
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
        <Pagination
          variant="underline"
          page={data.page}
          total={data.total}
          size={data.size}
          onPage={setPage}
          noun="déclarations"
          label="Pagination de la modération"
          motionId="moderation-page"
        />
      </div>
    </div>
  );
}
