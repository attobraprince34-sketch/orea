"use client";

/**
 * Utilisateurs : avatars en dégradé, pastille de rôle, statut en point coloré.
 * Le rôle, le rattachement à un relais et l'activation se changent depuis le
 * menu « … ». Recherche, filtres, tri et pagination se font côté serveur.
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, MoreHorizontal, Power, ShieldCheck, Store, UserRound } from "lucide-react";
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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api, errorMessage } from "@/lib/api";
import type { Page, RelayPoint, Role, User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { nextSort, Pagination, SearchInput, SortHeader, type SortOrder } from "./table-kit";

const PAGE_SIZE = 10;
type SortKey = "name" | "role" | "created";

const ROLES: { value: Role; label: string; icon: typeof UserRound; pill: string }[] = [
  { value: "user", label: "Utilisateur", icon: UserRound, pill: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  { value: "relay", label: "Agent relais", icon: Store, pill: "bg-glow-100 text-highlight dark:bg-glow-900/50" },
  { value: "admin", label: "Administrateur", icon: ShieldCheck, pill: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300" },
];
const ROLE = Object.fromEntries(ROLES.map((r) => [r.value, r]));

// Dégradés d'avatar, choisis de façon stable à partir du nom.
const GRADIENTS = [
  "from-sky-400 to-blue-600",
  "from-emerald-400 to-teal-600",
  "from-amber-300 to-orange-500",
  "from-fuchsia-400 to-violet-600",
  "from-rose-400 to-red-500",
  "from-indigo-400 to-blue-700",
];
function gradientFor(name: string) {
  const hash = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return GRADIENTS[hash % GRADIENTS.length];
}
function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}

/** Valeur stabilisée après une courte pause de frappe (évite une requête par touche). */
function useDebounced<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export function UsersTable() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [status, setStatus] = useState<"" | "active" | "inactive">("");
  const [sort, setSort] = useState<SortKey>("created");
  const [order, setOrder] = useState<SortOrder>("desc");
  const [page, setPage] = useState(1);
  const q = useDebounced(search.trim());

  const users = useQuery({
    queryKey: ["admin-users", q, role, status, sort, order, page],
    queryFn: () =>
      api<Page<User>>("/admin/users", {
        query: { q: q || undefined, role: role || undefined, status: status || undefined, sort, order, page, size: PAGE_SIZE },
      }),
    placeholderData: keepPreviousData,
  });
  const relays = useQuery({ queryKey: ["admin-relays"], queryFn: () => api<RelayPoint[]>("/admin/relay-points") });

  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => api(`/admin/users/${id}`, { method: "PATCH", body }),
    onSuccess: () => {
      toast.success("Utilisateur mis à jour.");
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const changeRole = (user: User, next: Role) => {
    if (next === user.role) return;
    const relay = next === "relay" ? user.relay_point?.id ?? relays.data?.find((r) => r.is_active)?.id : undefined;
    update.mutate({ id: user.id, body: { role: next, ...(relay ? { relay_point_id: relay } : {}) } });
  };
  const onSort = (column: SortKey) => {
    const next = nextSort(column, sort, order, (c) => (c === "created" ? "desc" : "asc"));
    setSort(next.sort);
    setOrder(next.order);
    setPage(1);
  };
  const copyEmail = async (user: User) => {
    await navigator.clipboard.writeText(user.email);
    toast.success("Adresse e-mail copiée");
  };

  if (users.isPending) return <LoadingState />;
  if (users.isError) return <ErrorState error={users.error} onRetry={() => users.refetch()} />;
  const data = users.data;

  return (
    <div className="space-y-4">
      {/* Barre d'outils : rôles en puces encadrées, statut, recherche */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrer par rôle">
          {[{ value: "" as const, label: "Tous les rôles" }, ...ROLES].map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => { setRole(r.value); setPage(1); }}
              aria-pressed={role === r.value}
              className={cn(
                "h-8 rounded-full border px-3.5 text-sm font-medium transition-colors",
                role === r.value ? "border-foreground bg-foreground text-background" : "bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="users-status">Filtrer par statut</label>
          <select
            id="users-status"
            value={status}
            onChange={(e) => { setStatus(e.target.value as typeof status); setPage(1); }}
            className="h-9 rounded-[8px] border border-input bg-card px-2.5 text-sm"
          >
            <option value="">Tous les statuts</option>
            <option value="active">Actifs</option>
            <option value="inactive">Désactivés</option>
          </select>
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Nom ou e-mail…" label="Rechercher un utilisateur" className="w-64" />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card shadow-[var(--shadow-card)]">
        {data.items.length === 0 ? (
          <div className="p-8"><EmptyState title="Aucun utilisateur" description="Personne ne correspond à cette recherche." /></div>
        ) : (
          <div className={cn("overflow-x-auto transition-opacity", users.isFetching && "opacity-60")}>
            <table className="w-full min-w-[900px] text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <SortHeader label="Utilisateur" column="name" sort={sort} order={order} onSort={onSort} className="pl-5" />
                  <SortHeader label="Rôle" column="role" sort={sort} order={order} onSort={onSort} />
                  <th scope="col" className="px-4 py-3 font-medium">Point relais</th>
                  <th scope="col" className="px-4 py-3 font-medium">Téléphone</th>
                  <SortHeader label="Inscrit le" column="created" sort={sort} order={order} onSort={onSort} />
                  <th scope="col" className="px-4 py-3 font-medium">Statut</th>
                  <th scope="col" className="px-4 py-3 pr-5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed">
                <AnimatePresence initial={false} mode="popLayout">
                  {data.items.map((user, index) => {
                    const meta = ROLE[user.role];
                    const RoleIcon = meta.icon;
                    return (
                      <motion.tr
                        key={user.id}
                        initial={{ opacity: 0, scale: 0.99 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.25, delay: index * 0.02 }}
                        className="transition-colors hover:bg-muted/50"
                      >
                        <td className="py-3 pr-4 pl-5">
                          <div className="flex items-center gap-3">
                            <span className={cn("relative grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br font-heading text-xs font-bold text-white", gradientFor(user.full_name))}>
                              {initials(user.full_name)}
                              {/* Point de présence : vert si actif, rouge sinon */}
                              <span className={cn("absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-card", user.is_active ? "bg-success" : "bg-danger")} aria-hidden />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{user.full_name}</p>
                              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold", meta.pill)}>
                            <RoleIcon className="size-3.5" aria-hidden /> {meta.label}
                          </span>
                        </td>
                        <td className="max-w-48 truncate px-4 py-3 text-muted-foreground">
                          {user.relay_point ? user.relay_point.name.replace(/^Relais Orea · /, "") : "—"}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-muted-foreground tabular">{user.phone ?? "—"}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {new Date(user.created_at).toLocaleDateString("fr-CI", { day: "numeric", month: "short", year: "numeric" })}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-2 text-sm font-medium">
                            <span className={cn("size-2 rounded-full", user.is_active ? "bg-success" : "bg-danger")} aria-hidden />
                            <span className={user.is_active ? "text-success" : "text-danger"}>{user.is_active ? "Actif" : "Désactivé"}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 pr-5 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button type="button" className="inline-grid size-8 place-items-center rounded-md border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-card hover:text-foreground" aria-label={`Actions pour ${user.full_name}`}>
                                <MoreHorizontal className="size-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-60 rounded-xl p-1.5">
                              <DropdownMenuLabel className="text-xs text-muted-foreground">{user.full_name}</DropdownMenuLabel>
                              <DropdownMenuSub>
                                <DropdownMenuSubTrigger className="rounded-lg"><ShieldCheck /> Changer le rôle</DropdownMenuSubTrigger>
                                <DropdownMenuSubContent className="rounded-xl p-1.5">
                                  <DropdownMenuRadioGroup value={user.role} onValueChange={(v) => changeRole(user, v as Role)}>
                                    {ROLES.map((r) => (
                                      <DropdownMenuRadioItem key={r.value} value={r.value} className="rounded-lg">{r.label}</DropdownMenuRadioItem>
                                    ))}
                                  </DropdownMenuRadioGroup>
                                </DropdownMenuSubContent>
                              </DropdownMenuSub>
                              {user.role === "relay" && (
                                <DropdownMenuSub>
                                  <DropdownMenuSubTrigger className="rounded-lg"><Store /> Point relais</DropdownMenuSubTrigger>
                                  <DropdownMenuSubContent className="max-h-72 overflow-y-auto rounded-xl p-1.5">
                                    <DropdownMenuRadioGroup
                                      value={user.relay_point?.id ?? ""}
                                      onValueChange={(v) => update.mutate({ id: user.id, body: { relay_point_id: v } })}
                                    >
                                      {(relays.data ?? []).map((r) => (
                                        <DropdownMenuRadioItem key={r.id} value={r.id} className="rounded-lg">{r.name.replace(/^Relais Orea · /, "")}</DropdownMenuRadioItem>
                                      ))}
                                    </DropdownMenuRadioGroup>
                                  </DropdownMenuSubContent>
                                </DropdownMenuSub>
                              )}
                              <DropdownMenuItem onSelect={() => copyEmail(user)} className="rounded-lg"><Copy /> Copier l&apos;e-mail</DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onSelect={() => update.mutate({ id: user.id, body: { is_active: !user.is_active } })}
                                className={cn("rounded-lg", user.is_active ? "text-danger focus:text-danger" : "text-success focus:text-success")}
                              >
                                <Power /> {user.is_active ? "Désactiver le compte" : "Réactiver le compte"}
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
          variant="boxed"
          page={data.page}
          total={data.total}
          size={data.size}
          onPage={setPage}
          noun="utilisateurs"
          label="Pagination des utilisateurs"
          motionId="users-page"
        />
      </div>
    </div>
  );
}
