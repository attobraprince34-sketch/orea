"use client";

import { BarChart3, ScrollText, ShieldAlert, Store, Users } from "lucide-react";

import { PageTransition } from "@/components/common/motion";
import { RequireAuth } from "@/components/providers/require-auth";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AuditTable } from "./audit-table";
import { CommandCenter } from "./command-center";
import { ModerationTable } from "./moderation-table";
import { RelaysTable } from "./relays-table";
import { UsersTable } from "./users-table";

const TABS = [
  { value: "stats", label: "Vue d'ensemble", icon: BarChart3, content: <CommandCenter /> },
  { value: "relays", label: "Points relais", icon: Store, content: <RelaysTable /> },
  { value: "users", label: "Utilisateurs", icon: Users, content: <UsersTable /> },
  { value: "moderation", label: "Modération", icon: ShieldAlert, content: <ModerationTable /> },
  { value: "audit", label: "Journal", icon: ScrollText, content: <AuditTable /> },
];

export function AdminSpace() {
  return <RequireAuth roles={["admin"]}>{() => <AdminInner />}</RequireAuth>;
}

function AdminInner() {
  return (
    <PageTransition className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:py-14">
      <p className="eyebrow">Administration</p>
      <h1 className="display mt-3 text-[2.6rem] sm:text-6xl">Tableau de bord</h1>
      <Tabs defaultValue="stats" className="mt-8">
        <TabsList className="scrollbar-none h-auto w-full justify-start gap-1 overflow-x-auto rounded-full bg-muted p-1 sm:w-fit">
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              indicatorClassName="bg-ink"
              className="h-10 flex-none gap-2 rounded-full px-4 text-muted-foreground data-[state=active]:bg-transparent data-[state=active]:text-ink-foreground data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-transparent dark:data-[state=active]:text-ink-foreground"
            >
              <Icon className="size-4" /> {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map(({ value, content }) => (
          <TabsContent key={value} value={value} className="mt-6">{content}</TabsContent>
        ))}
      </Tabs>
    </PageTransition>
  );
}
