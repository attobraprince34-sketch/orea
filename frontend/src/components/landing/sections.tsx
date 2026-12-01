"use client";

/**
 * Sections de la landing page. Ces composants ne contiennent que le contenu :
 * les animations sont décrites par des attributs et orchestrées par
 * `LandingMotion` (components/animation/landing-motion.tsx) :
 *   data-reveal            apparition (fondu + montée) à l'entrée dans l'écran
 *   data-reveal-group      groupe dont les [data-reveal-item] apparaissent en cascade
 *   data-split="words"     titre révélé mot par mot
 *   data-parallax="N"      déplacement de ±N px pendant la traversée de l'écran
 *   data-scale-in          bloc qui grandit (90 % → 100 %) en entrant
 *   data-pop-group         groupe dont les [data-pop-item] « éclosent » (contenu chargé après coup)
 *   data-velocity-skew     s'incline selon la vitesse du scroll
 *   data-marquee           bande qui défile, accélérée par la vitesse du scroll
 *   data-pin-steps         section pinnée, étapes successives (voir HowItWorks)
 */

import { useQuery } from "@tanstack/react-query";
import {
  BellRing,
  Camera,
  EyeOff,
  Fingerprint,
  QrCode,
  Search,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";

import { Mascot } from "@/components/brand/mascot";
import { AnimatedCounter, Magnetic, Tilt } from "@/components/common/motion";
import { DocCard, HoloCard } from "@/components/illustrations/id-cards";
import { MatchIllustration, PickupIllustration, ShieldIllustration, SnapIllustration } from "@/components/illustrations/steps";
import { RelayMap } from "@/components/map/relay-map";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ArrowBadge, Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import type { DocType, PublicStats } from "@/lib/types";
import { cn } from "@/lib/utils";

function SectionTitle({
  eyebrow,
  title,
  intro,
  id,
  align = "center",
}: {
  eyebrow: string;
  title: React.ReactNode;
  intro?: string;
  id?: string;
  align?: "center" | "left";
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center")}>
      <p data-reveal className="eyebrow">{eyebrow}</p>
      <h2 id={id} data-split="words" className="display mt-4 text-4xl sm:text-5xl lg:text-6xl">{title}</h2>
      {intro && <p data-reveal className="mt-5 text-lg text-muted-foreground">{intro}</p>}
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * 2. Carrousel défilant des pièces acceptées (illustrations aux couleurs d'Orea)
 * ------------------------------------------------------------------------- */
const ACCEPTED: { type: DocType; label: string }[] = [
  { type: "cni", label: "Carte nationale d'identité" },
  { type: "passeport", label: "Passeport" },
  { type: "permis", label: "Permis de conduire" },
  { type: "carte_etudiant", label: "Carte d'étudiant" },
  { type: "carte_grise", label: "Carte grise" },
  { type: "attestation", label: "Attestation d'identité" },
];

export function DocTypesMarquee() {
  const items = [...ACCEPTED, ...ACCEPTED];
  return (
    <section aria-labelledby="accepted-title" className="relative overflow-hidden py-14 lg:py-20">
      <div className="mx-auto max-w-7xl px-5 text-center sm:px-8">
        <p data-reveal className="eyebrow">Pièces acceptées</p>
        <h2 id="accepted-title" data-split="words" className="display mt-4 text-3xl sm:text-5xl">
          Toutes tes pièces d&apos;identité sont les bienvenues.
        </h2>
        <p data-reveal className="mx-auto mt-4 max-w-xl text-muted-foreground">
          Fais bouger une carte avec ta souris ou ton doigt. Ce sont des illustrations : aucune vraie pièce n&apos;est jamais affichée.
        </p>
      </div>
      <ul className="sr-only">
        {ACCEPTED.map((d) => <li key={d.label}>{d.label}</li>)}
      </ul>
      {/* L'enveloppe s'incline selon la vitesse du scroll ; la bande, elle, défile en CSS. */}
      <div data-velocity-skew className="relative mt-12 [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
        <div className="flex w-max animate-marquee items-end gap-10 py-6 hover:[animation-play-state:paused] sm:gap-14" aria-hidden>
          {items.map(({ type, label }, index) => (
            <figure key={index} className={cn("flex shrink-0 flex-col items-center", index % 2 ? "rotate-[3deg]" : "-rotate-[3deg]")}>
              <HoloCard type={type} className={type === "passeport" ? "h-56 sm:h-64" : "h-40 sm:h-48"} />
              <figcaption className="mt-5 rounded-full bg-card px-4 py-1.5 text-sm font-semibold shadow-[var(--shadow-card)] ring-1 ring-border">
                {label}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
 * 3. Comment ça marche
 * ------------------------------------------------------------------------- */
const STEPS = [
  {
    title: "Photographie la pièce",
    text: "Orea lit les informations et floute automatiquement les données sensibles.",
    Illustration: SnapIllustration,
    shape: "rounded-full bg-highlight",
  },
  {
    title: "Orea fait le lien",
    text: "Le propriétaire est prévenu, même si son nom est mal écrit ou ses prénoms inversés.",
    Illustration: MatchIllustration,
    shape: "shape-leaf-r bg-brand-200",
  },
  {
    title: "Récupère avec ton QR",
    text: "Un QR code unique, présenté au point relais. C'est réglé en deux minutes.",
    Illustration: PickupIllustration,
    shape: "shape-arch bg-glow-200",
  },
];

/**
 * Section pinnée (ordinateur) : l'écran reste en place pendant que les trois
 * étapes se succèdent au fil du scroll. Sur mobile, ou avec « réduire les
 * animations », les étapes s'affichent simplement les unes sous les autres,
 * chacune avec son illustration.
 */
export function HowItWorks() {
  return (
    <section id="comment-ca-marche" aria-labelledby="how-title" data-pin-steps className="scroll-mt-24">
      <div data-pin-inner className="mx-auto flex max-w-7xl items-center px-5 py-20 sm:px-8 lg:min-h-screen lg:py-16">
        <div className="grid w-full items-center gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
          <div>
            <SectionTitle eyebrow="Comment ça marche" id="how-title" title="Trois étapes, zéro prise de tête." align="left" />
            <div className="mt-10 flex gap-6">
              {/* Rail de progression (ordinateur) */}
              <div aria-hidden className="relative hidden w-1 shrink-0 rounded-full bg-muted lg:block">
                <span data-step-progress className="absolute inset-0 origin-top scale-y-[0.333] rounded-full bg-highlight" />
              </div>
              <ol className="flex-1 space-y-10">
                {STEPS.map(({ title, text, Illustration, shape }, index) => (
                  <li key={title} data-step className="group">
                    <div className="flex items-start gap-4">
                      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-ink font-heading text-base font-bold text-ink-foreground">
                        {index + 1}
                      </span>
                      <div>
                        <h3 className="text-2xl font-bold">{title}</h3>
                        <p className="mt-2 max-w-md text-muted-foreground">{text}</p>
                      </div>
                    </div>
                    {/* Illustration dans le flux : mobile et sans animation */}
                    <div data-reveal className={cn("relative mt-6 grid aspect-[1.4] w-full max-w-md place-items-center lg:hidden", shape)}>
                      <Illustration className="w-[60%] text-[#111111]" />
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <p aria-hidden className="mt-10 hidden font-heading text-sm font-semibold tracking-widest text-muted-foreground lg:block">
              <span data-step-counter className="text-foreground">01</span> / 03
            </p>
          </div>

          {/* Scène (ordinateur) : les illustrations se relaient au fil du scroll. */}
          <div aria-hidden className="relative hidden aspect-square w-full lg:block">
            {STEPS.map(({ title, Illustration, shape }, index) => (
              <div key={title} data-step-visual className="absolute inset-[6%]" style={{ zIndex: STEPS.length - index }}>
                <Tilt className="size-full" max={8}>
                  <div className={cn("relative grid size-full place-items-center", shape)}>
                    <Illustration className="w-[64%] text-[#111111]" />
                    <span className="absolute -top-3 -left-1 grid size-14 place-items-center rounded-full bg-ink font-heading text-xl font-bold text-ink-foreground [transform:translateZ(40px)]">
                      {index + 1}
                    </span>
                  </div>
                </Tilt>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
 * 4. Les deux parcours (bento)
 * ------------------------------------------------------------------------- */
export function Journeys() {
  return (
    <section aria-labelledby="journeys-title" className="mx-auto max-w-7xl px-5 pb-20 sm:px-8 lg:pb-32">
      <SectionTitle eyebrow="Deux parcours" id="journeys-title" title="Tu as perdu, ou tu as trouvé ?" />
      <div data-reveal-group className="mt-14 grid gap-4 lg:grid-cols-12">
        <div data-reveal-item className="lg:col-span-7">
          <Tilt className="h-full" max={4} glare="rgba(23,105,224,0.18)">
          <article className="relative flex h-full min-h-[440px] flex-col overflow-hidden rounded-[2.25rem] bg-[#111111] p-8 text-white sm:p-11">
            <span className="w-fit rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-semibold">J&apos;ai perdu</span>
            <h3 className="display mt-6 max-w-md text-4xl sm:text-5xl">Déclare une fois. Orea veille pour toi.</h3>
            <ul className="mt-8 space-y-4 text-[#C9D3E3]">
              {[
                [BellRing, "Alerte par e-mail dès qu'une pièce correspond."],
                [Fingerprint, "Tu prouves que c'est la tienne avec son numéro."],
                [QrCode, "QR code de retrait valable 14 jours."],
              ].map(([Icon, text]) => {
                const I = Icon as typeof BellRing;
                return (
                  <li key={text as string} className="flex items-center gap-3">
                    <I className="size-5 shrink-0 text-glow-400" /> {text as string}
                  </li>
                );
              })}
            </ul>
            <Magnetic className="relative z-20 mt-auto w-fit">
              <Button asChild variant="highlight" size="lg">
                <Link href="/declarer/perdu">Déclarer une perte <ArrowBadge /></Link>
              </Button>
            </Magnetic>
            <span className="absolute -right-16 -bottom-16 size-64 rounded-full bg-brand-700/60" aria-hidden />
            <div data-parallax="18" className="absolute right-4 bottom-4 hidden sm:block">
              <Mascot mood="search" className="h-36" />
            </div>
          </article>
          </Tilt>
        </div>

        <div className="grid gap-4 lg:col-span-5">
          <div data-reveal-item>
            <Tilt className="h-full" max={5}>
            <article className="relative h-full overflow-hidden rounded-[2.25rem] bg-highlight p-8 text-white sm:p-10">
              <span className="w-fit rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold">J&apos;ai trouvé</span>
              <h3 className="display mt-5 text-3xl sm:text-4xl">Une photo, un relais, une bonne action.</h3>
              <Button asChild className="mt-7">
                <Link href="/declarer/trouve"><Camera /> Déclarer une pièce</Link>
              </Button>
              <span className="shape-quarter absolute -right-6 -bottom-6 size-32 bg-glow-300" aria-hidden />
              <div aria-hidden data-parallax="14" className="absolute -right-8 -bottom-6 hidden h-32 sm:block">
                <DocCard type="permis" className="h-full rotate-[-14deg]" />
              </div>
            </article>
            </Tilt>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div data-reveal-item>
              <Link href="/recherche" className="surface surface-hover flex h-full flex-col justify-between p-6">
                <Search className="size-7 text-primary" />
                <span>
                  <span className="mt-6 block font-heading text-lg font-bold">Recherche publique</span>
                  <span className="text-sm text-muted-foreground">Initiales seulement</span>
                </span>
              </Link>
            </div>
            <div data-reveal-item>
              <div className="shape-leaf flex h-full flex-col justify-end bg-brand-200 p-6 text-[#111111]">
                <p className="display text-5xl">0 F</p>
                <p className="mt-1 font-semibold">100 % gratuit</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
 * 4 bis. Bande de texte qui défile, accélérée par la vitesse du défilement
 * ------------------------------------------------------------------------- */
const MARQUEE_WORDS = ["Trouvée", "Déposée", "Réclamée", "Rendue"];

export function ScrollMarquee() {
  return (
    <div aria-hidden className="overflow-hidden py-10 lg:py-16">
      {/* Deux moitiés identiques : la bande boucle sans couture en défilant de -50 %. */}
      <div data-marquee className="flex w-max whitespace-nowrap">
        {Array.from({ length: 4 }).map((_, copy) => (
          <span key={copy} className="flex items-center">
            {MARQUEE_WORDS.map((word, index) => (
              <span key={word} className="flex items-center">
                <span
                  className={cn(
                    "display px-6 text-6xl sm:text-8xl lg:text-[9rem]",
                    index % 2 ? "text-transparent [-webkit-text-stroke:2px_var(--color-foreground)]" : "text-foreground",
                  )}
                >
                  {word}
                </span>
                <span className="mx-2 inline-block size-5 rounded-full bg-highlight sm:size-8" />
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * 5. Sécurité
 * ------------------------------------------------------------------------- */
const SECURITY = [
  { icon: Fingerprint, title: "Numéro jamais stocké", text: "Seule une empreinte chiffrée est conservée. Même nous ne pouvons pas relire ton numéro." },
  { icon: EyeOff, title: "Photos floutées", text: "Nom, dates, numéro et visage sont floutés. L'original est supprimé immédiatement." },
  { icon: QrCode, title: "QR à usage unique", text: "Unique, valable 14 jours, utilisable une seule fois et au bon point relais." },
  { icon: ShieldCheck, title: "Anti-abus", text: "5 numéros erronés et la réclamation est bloquée 24 h. La recherche n'affiche que des initiales." },
];

export function Security() {
  return (
    <section id="securite" aria-labelledby="security-title" className="scroll-mt-24 px-3 sm:px-4">
      <div data-scale-in className="mx-auto max-w-[1400px] overflow-hidden rounded-[2.5rem] bg-brand-700 px-5 py-20 text-white sm:px-8 lg:py-28 dark:bg-brand-900">
        <div className="mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <div data-parallax="24" className="w-fit">
              <ShieldIllustration className="h-44 w-auto text-[#111111]" />
            </div>
            <p data-reveal className="eyebrow mt-8 text-glow-300">Sécurité</p>
            <h2 id="security-title" data-split="words" className="display mt-4 text-4xl sm:text-5xl lg:text-6xl">Tes données restent à toi.</h2>
            <p data-reveal className="mt-5 max-w-md text-lg text-[#D6E6FD]">
              Une pièce d&apos;identité, c&apos;est sensible. Orea est pensé pour qu&apos;une fuite ne révèle rien d&apos;exploitable.
            </p>
          </div>
          <div data-reveal-group className="grid gap-4 sm:grid-cols-2">
            {SECURITY.map(({ icon: Icon, title, text }) => (
              <div key={title} data-reveal-item className="h-full">
                <Tilt className="h-full" max={7} glare="rgba(255,255,255,0.14)">
                <article className="h-full rounded-[1.75rem] bg-white/[0.08] p-6 ring-1 ring-white/10 backdrop-blur transition-colors duration-300 hover:bg-white/[0.12]">
                  <span className="grid size-12 place-items-center rounded-full bg-white text-highlight">
                    <Icon className="size-5" />
                  </span>
                  <h3 className="mt-5 text-lg font-bold">{title}</h3>
                  <p className="mt-1.5 text-[15px] text-[#D6E6FD]">{text}</p>
                </article>
                </Tilt>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
 * 6. Carte des points relais
 * ------------------------------------------------------------------------- */
export function RelaySection() {
  return (
    <section id="points-relais" aria-labelledby="relays-title" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-20 sm:px-8 lg:py-32">
      <SectionTitle
        eyebrow="Points relais"
        id="relays-title"
        title="Toujours un relais près de chez toi."
        intro="Six points relais dans les communes d'Abidjan. Touche une épingle pour voir l'adresse et les horaires."
      />
      <div data-reveal className="mt-14">
        <RelayMap />
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
 * 7. Statistiques animées (alimentées par l'API)
 * ------------------------------------------------------------------------- */
export function Stats() {
  const { data, isPending, isError } = useQuery({
    queryKey: ["public-stats"],
    queryFn: () => api<PublicStats>("/stats/public"),
  });

  const items = data
    ? [
        { value: data.documents_found, label: "pièces signalées", className: "bg-[#111111] text-white shape-leaf-r" },
        { value: data.documents_returned, label: "pièces rendues", className: "bg-highlight text-white rounded-full" },
        { value: data.success_rate, label: "taux de réussite", suffix: " %", className: "bg-brand-200 text-[#111111] shape-leaf" },
        { value: data.relay_points, label: "points relais", className: "bg-glow-200 text-[#111111] shape-arch" },
      ]
    : [];

  return (
    <section aria-labelledby="stats-title" className="mx-auto max-w-7xl px-5 pb-20 sm:px-8 lg:pb-32">
      <SectionTitle eyebrow="En chiffres" id="stats-title" title="Chaque pièce rendue compte." />
      <div data-pop-group className="mt-14 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {isPending && Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="aspect-square rounded-[2rem]" />)}
        {isError && <p className="col-span-full text-center text-muted-foreground">Statistiques indisponibles pour le moment.</p>}
        {items.map((item, index) => (
          <div key={item.label} data-pop-item data-parallax={index % 2 ? "-16" : "16"}>
            <Tilt max={12} glare="rgba(255,255,255,0.25)">
            <div className={cn("flex aspect-square flex-col items-center justify-center p-6 text-center", item.className)}>
              <p className="display text-5xl sm:text-6xl">
                <AnimatedCounter value={item.value} suffix={item.suffix ?? ""} />
              </p>
              <p className="mt-2 text-sm font-semibold opacity-80 sm:text-base">{item.label}</p>
            </div>
            </Tilt>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------------------
 * 8. FAQ + appel à l'action final
 * ------------------------------------------------------------------------- */
const FAQ = [
  ["C'est vraiment gratuit ?", "Oui, totalement. Déclarer une perte, signaler une pièce trouvée et la récupérer ne coûte rien."],
  ["Comment Orea sait que la pièce est bien à moi ?", "Pour réclamer une pièce, tu saisis son numéro. Orea compare son empreinte chiffrée avec celle de la pièce trouvée : sans le bon numéro, pas de QR code."],
  ["Et si mon nom est mal orthographié ?", "Pas de souci : les fautes de frappe, les accents oubliés et les prénoms inversés sont reconnus."],
  ["Qui peut voir la photo de ma pièce ?", "Personne en public. Elle est floutée automatiquement, et seuls le point relais et l'équipe Orea y ont accès."],
  ["Et si je ne récupère pas ma pièce à temps ?", "Ton QR code expire après 14 jours. Tu peux refaire une réclamation tant que la pièce est au point relais."],
  ["J'ai trouvé une pièce, je dois la garder ?", "Non. Tu la déposes au point relais choisi, qui confirme la réception et s'occupe de la remise."],
];

export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="mx-auto grid max-w-7xl scroll-mt-24 gap-12 px-5 pb-20 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:pb-32">
      <SectionTitle eyebrow="FAQ" id="faq-title" title="Tes questions, nos réponses." align="left" />
      <div data-reveal-group>
        <Accordion type="single" collapsible className="border-t">
          {FAQ.map(([question, answer], index) => (
            <AccordionItem key={question} value={`q${index}`} data-reveal-item className="border-b">
              <AccordionTrigger className="py-6 text-left font-heading text-lg font-semibold hover:no-underline">
                {question}
              </AccordionTrigger>
              <AccordionContent className="pb-6 text-base text-muted-foreground">{answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="px-3 pb-6 sm:px-4">
      <div data-reveal className="mx-auto max-w-[1400px]">
        <div className="relative overflow-hidden rounded-[2.5rem] bg-highlight px-6 py-16 text-white sm:px-12 lg:py-24">
          <div className="relative z-10 max-w-2xl">
            <h2 data-split="words" className="display text-4xl sm:text-6xl">Une pièce perdue n&apos;est pas une pièce disparue.</h2>
            <p className="mt-5 max-w-lg text-lg text-white/85">
              Rejoins Orea en 30 secondes. Et si un jour tu trouves une pièce, tu sauras quoi faire.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Magnetic>
                <Button asChild size="xl">
                  <Link href="/inscription">Créer mon compte <ArrowBadge /></Link>
                </Button>
              </Magnetic>
              <Button asChild size="xl" variant="ghost" className="text-white hover:bg-white/15">
                <Link href="/declarer/trouve"><Camera /> J&apos;ai trouvé une pièce</Link>
              </Button>
            </div>
          </div>
          <span data-parallax="40" className="absolute -top-10 right-[22%] hidden size-24 rounded-full border-[3px] border-white/70 md:block" aria-hidden />
          <span data-parallax="-24" className="shape-leaf absolute -right-10 -bottom-10 hidden size-72 bg-glow-300 md:block" aria-hidden />
          <div data-parallax="30" className="absolute right-6 bottom-6 hidden md:block lg:right-16">
            <Mascot mood="party" className="h-52" />
          </div>
        </div>
      </div>
    </section>
  );
}
