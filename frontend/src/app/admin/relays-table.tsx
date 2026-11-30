"use client";

/**
 * Points relais : tableau à en-tête gris et lignes zébrées, tuile d'icône par
 * relais, stock visualisé en mini-barre (chiffres du centre de contrôle),
 * interrupteur Actif/Inactif. Peu de lignes : tri, recherche et pagination
 * se font dans le navigateur.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, MapPinned, MoreHorizontal, Pencil, Plus, Power, Store } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormField, selectClassName } from "@/components/common/form-field";
import { EmptyState, ErrorState, LoadingState } from "@/components/feedback/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { api, errorMessage } from "@/lib/api";
import { COMMUNES } from "@/lib/constants";
import type { AdminStats, RelayPoint, RelayPerformance } from "@/lib/types";
import { cn } from "@/lib/utils";
import { nextSort, Pagination, SearchInput, SortHeader, type SortOrder } from "./table-kit";

const PAGE_SIZE = 5;
type SortKey = "name" | "commune" | "stock";
type StatusFilter = "all" | "active" | "inactive";

/* ---------------------------------------------------------------------------
 * Formulaire d'ajout / modification
 * ------------------------------------------------------------------------- */
type RelayForm = Omit<RelayPoint, "id" | "commune_label" | "is_active"> & { is_active: boolean };

function RelayDialog({ relay, onClose }: { relay: RelayPoint | "new" | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const editing = relay && relay !== "new" ? relay : null;
  const { register, handleSubmit } = useForm<RelayForm>({
    values: editing
      ? { name: editing.name, commune: editing.commune, address: editing.address, latitude: editing.latitude, longitude: editing.longitude, opening_hours: editing.opening_hours, phone: editing.phone, is_active: editing.is_active }
      : { name: "", commune: "cocody", address: "", latitude: 5.35, longitude: -4.0, opening_hours: "Lun–Ven · 8h–17h", phone: "", is_active: true },
  });
  const save = useMutation({
    mutationFn: (values: RelayForm) => {
      const body = { ...values, latitude: Number(values.latitude), longitude: Number(values.longitude), phone: values.phone || null };
      return editing
        ? api(`/admin/relay-points/${editing.id}`, { method: "PATCH", body })
        : api("/admin/relay-points", { method: "POST", body });
    },
    onSuccess: () => {
      toast.success(editing ? "Point relais mis à jour." : "Point relais ajouté à la carte !");
      queryClient.invalidateQueries({ queryKey: ["admin-relays"] });
      queryClient.invalidateQueries({ queryKey: ["relay-points"] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Dialog open={Boolean(relay)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-3xl border border-border sm:max-w-lg">
        <DialogHeader><DialogTitle>{editing ? "Modifier le point relais" : "Nouveau point relais"}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit((v) => save.mutate(v))} className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nom" className="sm:col-span-2"><Input {...register("name", { required: true })} /></FormField>
          <FormField label="Commune">
            <select className={selectClassName} {...register("commune")}>{COMMUNES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
          </FormField>
          <FormField label="Téléphone" optional><Input {...register("phone")} /></FormField>
          <FormField label="Adresse" className="sm:col-span-2"><Input {...register("address", { required: true })} /></FormField>
          <FormField label="Latitude"><Input type="number" step="0.0001" {...register("latitude")} /></FormField>
          <FormField label="Longitude"><Input type="number" step="0.0001" {...register("longitude")} /></FormField>
          <FormField label="Horaires" className="sm:col-span-2"><Input {...register("opening_hours")} /></FormField>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
            <Button type="submit" variant="highlight" disabled={save.isPending}>{save.isPending ? "Enregistrement…" : "Enregistrer"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------------------------------------------------------------------
 * Mini-barre de stock
 * ------------------------------------------------------------------------- */
function StockBar({ perf, max }: { perf: RelayPerformance | undefined; max: number }) {
  if (!perf) return <span className="text-muted-foreground">—</span>;
  const segments = [
    { value: perf.in_stock, color: "var(--chart-1)", label: "en stock" },
    { value: perf.returned, color: "var(--chart-2)", label: "rendues" },
  ];
  return (
    <div className="w-36">
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-full bg-muted" role="img" aria-label={`${perf.in_stock} en stock, ${perf.returned} rendues`}>
        {segments.map((seg) =>
          seg.value > 0 ? (
            <motion.span
              key={seg.label}
              className="h-full first:rounded-l-full last:rounded-r-full"
              style={{ background: seg.color }}
              initial={{ width: 0 }}
              animate={{ width: `${(seg.value / max) * 100}%` }}
              transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            />
          ) : null,
        )}
      </div>
      <p className="mt-1 text-xs text-muted-foreground tabular">
        <strong className="text-foreground">{perf.in_stock}</strong> en stock · <strong className="text-success">{perf.returned}</strong> rendues
      </p>
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * Tableau
 * ------------------------------------------------------------------------- */
export function RelaysTable() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["admin-relays"], queryFn: () => api<RelayPoint[]>("/admin/relay-points") });
  // Chiffres de stock : déjà calculés pour le centre de contrôle (même cache).
  const stats = useQuery({ queryKey: ["admin-stats"], queryFn: () => api<AdminStats>("/admin/stats") });
  const [editing, setEditing] = useState<RelayPoint | "new" | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<SortKey>("name");
  const [order, setOrder] = useState<SortOrder>("asc");
  const [page, setPage] = useState(1);

  const toggle = useMutation({
    mutationFn: (relay: RelayPoint) => api(`/admin/relay-points/${relay.id}`, { method: "PATCH", body: { is_active: !relay.is_active } }),
    onSuccess: (_, relay) => {
      toast.success(relay.is_active ? "Point relais désactivé : il disparaît de la carte." : "Point relais réactivé.");
      queryClient.invalidateQueries({ queryKey: ["admin-relays"] });
      queryClient.invalidateQueries({ queryKey: ["relay-points"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (query.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;

  const perf = Object.fromEntries((stats.data?.by_relay ?? []).map((r) => [r.id, r]));
  const maxStock = Math.max(...(stats.data?.by_relay ?? []).map((r) => r.in_stock + r.returned), 1);
  const needle = search.trim().toLowerCase();
  const rows = query.data
    .filter((r) => status === "all" || r.is_active === (status === "active"))
    .filter((r) => !needle || `${r.name} ${r.address} ${r.commune_label}`.toLowerCase().includes(needle))
    .sort((a, b) => {
      const value = (r: RelayPoint) =>
        sort === "name" ? r.name.toLowerCase() : sort === "commune" ? r.commune_label : (perf[r.id]?.in_stock ?? 0);
      const [x, y] = [value(a), value(b)];
      const cmp = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "fr");
      return order === "asc" ? cmp : -cmp;
    });
  const last = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, last);
  const visible = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const counts = {
    all: query.data.length,
    active: query.data.filter((r) => r.is_active).length,
    inactive: query.data.filter((r) => !r.is_active).length,
  };

  const onSort = (column: SortKey) => {
    const next = nextSort(column, sort, order, (c) => (c === "stock" ? "desc" : "asc"));
    setSort(next.sort);
    setOrder(next.order);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {/* Barre d'outils : filtres par statut avec compteurs, recherche, ajout */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl border bg-card p-1" role="group" aria-label="Filtrer par statut">
          {([["all", "Tous"], ["active", "Actifs"], ["inactive", "Inactifs"]] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => { setStatus(value); setPage(1); }}
              aria-pressed={status === value}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors",
                status === value ? "bg-glow-100 text-highlight dark:bg-glow-900/50" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
              <span className={cn("rounded-md px-1.5 text-xs tabular", status === value ? "bg-highlight text-white" : "bg-muted")}>{counts[value]}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Nom, adresse, commune…" label="Rechercher un point relais" className="w-64" />
          <Button variant="highlight" onClick={() => setEditing("new")}><Plus /> Ajouter</Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card shadow-[var(--shadow-card)]">
        {visible.length === 0 ? (
          <div className="p-8"><EmptyState title="Aucun point relais" description="Aucun relais ne correspond à ces filtres." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-sm">
              {/* Variante : en-tête sur fond gris, libellés en petites capitales */}
              <thead className="bg-muted/70 text-left text-[11px] font-semibold tracking-wider text-muted-foreground uppercase [&_button]:tracking-wider [&_button]:uppercase">
                <tr>
                  <SortHeader label="Point relais" column="name" sort={sort} order={order} onSort={onSort} className="pl-5" />
                  <SortHeader label="Commune" column="commune" sort={sort} order={order} onSort={onSort} />
                  <th scope="col" className="px-4 py-3 font-semibold">Horaires</th>
                  <SortHeader label="Activité" column="stock" sort={sort} order={order} onSort={onSort} />
                  <th scope="col" className="px-4 py-3 font-semibold">Statut</th>
                  <th scope="col" className="px-4 py-3 pr-5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false} mode="popLayout">
                  {visible.map((relay, index) => (
                    <motion.tr
                      key={relay.id}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.3, delay: index * 0.03 }}
                      className={cn("transition-colors even:bg-muted/35 hover:bg-glow-50 dark:hover:bg-glow-900/20", !relay.is_active && "opacity-60")}
                    >
                      <td className="py-3.5 pr-4 pl-5">
                        <div className="flex items-center gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-glow-100 text-highlight dark:bg-glow-900/50">
                            <Store className="size-[18px]" aria-hidden />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{relay.name.replace(/^Relais Orea · /, "")}</p>
                            <p className="truncate text-xs text-muted-foreground">{relay.address}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-full border px-2.5 py-1 text-xs font-medium">{relay.commune_label}</span>
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><Clock className="size-3.5" aria-hidden /> {relay.opening_hours}</span>
                      </td>
                      <td className="px-4 py-3.5"><StockBar perf={perf[relay.id]} max={maxStock} /></td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <Switch checked={relay.is_active} onCheckedChange={() => toggle.mutate(relay)} aria-label={`${relay.is_active ? "Désactiver" : "Activer"} ${relay.name}`} />
                          <span className={cn("text-xs font-semibold", relay.is_active ? "text-success" : "text-danger")}>
                            {relay.is_active ? "Actif" : "Inactif"}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 pr-5 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button type="button" className="inline-grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-foreground" aria-label={`Actions pour ${relay.name}`}>
                              <MoreHorizontal className="size-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5">
                            <DropdownMenuItem onSelect={() => setEditing(relay)} className="rounded-lg"><Pencil /> Modifier</DropdownMenuItem>
                            <DropdownMenuItem asChild className="rounded-lg">
                              <a href={`https://www.openstreetmap.org/?mlat=${relay.latitude}&mlon=${relay.longitude}#map=17/${relay.latitude}/${relay.longitude}`} target="_blank" rel="noreferrer">
                                <MapPinned /> Voir sur la carte
                              </a>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => toggle.mutate(relay)} className={cn("rounded-lg", relay.is_active && "text-danger focus:text-danger")}>
                              <Power /> {relay.is_active ? "Désactiver" : "Réactiver"}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          variant="pills"
          page={current}
          total={rows.length}
          size={PAGE_SIZE}
          onPage={setPage}
          noun="points relais"
          label="Pagination des points relais"
          motionId="relays-page"
        />
      </div>

      <RelayDialog relay={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
