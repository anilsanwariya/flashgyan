// Admin layout: grouped sidebar navigation on desktop, a slide-out menu on
// phones, and a page header for the current section.
import { useState, type ComponentType, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Timer,
  BarChart3,
  BadgeIndianRupee,
  FileStack,
  MessageSquareQuote,
  ReceiptText,
  LayoutDashboard,
  TicketPercent,
  PhoneCall,
  UserCheck,
  BookOpenCheck,
  CalendarRange,
  ClipboardList,
  Bot,
  ExternalLink,
  FileQuestion,
  Gauge,
  Home,
  Keyboard,
  Layers,
  Library,
  ListChecks,
  LogOut,
  Megaphone,
  Menu,
  Newspaper,
  MessageSquareText,
  NotebookPen,
  PlugZap,
  ScrollText,
  ShieldCheck,
  Settings2,
  Sparkles,
  SquarePen,
  Target,
  TrendingUp,
  Users,
  UserSquare2,
  Images,
  MapPinned,
  Compass,
} from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type Icon = ComponentType<{ className?: string }>;

export type AdminSectionId =
  | "home"
  | "flashcards"
  | "mcq"
  | "mcqPractice"
  | "cardStudio"
  | "atlas"
  | "saathi"
  | "saathiAnswers"
  | "ca.daily"
  | "ca.monthly"
  | "ca.custom"
  | "ca.infographics"
  | "ca.gk"
  | "ca.schemes"
  | "ca.syllabus"
  | "ca.papers"
  | "ca.team"
  | "ca.settings"
  | "bot.broadcast"
  | "bot.commands"
  | "bot.replies"
  | "bot.messages"
  | "bot.stats"
  | "bot.users"
  | "bot.connection"
  | "bot.flashcards"
  | "bot.mcq"
  | "aw.overview"
  | "aw.questions"
  | "aw.copies"
  | "aw.plans"
  | "aw.series"
  | "aw.sales"
  | "aw.coupons"
  | "aw.staff"
  | "aw.calls"
  | "users"
  | "sessions"
  | "security"
  | "aiUsage";

type SectionDef = { id: AdminSectionId; label: string; icon: Icon; description: string };

export const ADMIN_GROUPS: { label: string; sections: SectionDef[] }[] = [
  {
    label: "Website",
    sections: [
      {
        id: "home",
        label: "Home page",
        icon: Home,
        description: "Banners, call-to-action and which features show on the homepage.",
      },
    ],
  },
  {
    label: "Study content",
    sections: [
      {
        id: "flashcards",
        label: "Flashcards",
        icon: Layers,
        description: "Flashcard decks by subject and topic.",
      },
      {
        id: "mcq",
        label: "MCQ tests",
        icon: ListChecks,
        description: "Timed multiple-choice tests.",
      },
      {
        id: "mcqPractice",
        label: "MCQ practice",
        icon: Target,
        description: "Practice questions with instant feedback.",
      },
      {
        id: "cardStudio",
        label: "Card studio",
        icon: Layers,
        description: "Make decks from several books: proofread, chunk and download.",
      },
      {
        id: "atlas",
        label: "Rajasthan atlas",
        icon: Compass,
        description:
          "Your master map's places, facts and layers, district overviews, and the students' atlas pages.",
      },
    ],
  },
  {
    label: "SAATHI",
    sections: [
      {
        id: "saathi",
        label: "Knowledge base",
        icon: Sparkles,
        description:
          "Study material SAATHI answers from. SAATHI only answers from what you save here.",
      },
      {
        id: "saathiAnswers",
        label: "Answer writing",
        icon: NotebookPen,
        description: "RAS Mains model answers, and the answer blueprints SAATHI learns from them.",
      },
    ],
  },
  {
    label: "Current affairs",
    sections: [
      {
        id: "ca.daily",
        label: "Daily magazine",
        icon: Newspaper,
        description:
          "Upload the day's sources, review the news items and approve the bilingual magazine for the channel.",
      },
      {
        id: "ca.monthly",
        label: "Monthly magazine",
        icon: CalendarRange,
        description: "The whole month in one magazine, with later corrections applied.",
      },
      {
        id: "ca.custom",
        label: "Custom magazines",
        icon: Library,
        description:
          "Special magazines on a theme over any dates, sorted into sections and subsections by the AI.",
      },
      {
        id: "ca.infographics",
        label: "Infographics",
        icon: Images,
        description:
          "Words in the News: daily image cards of words from the papers, picked, proofread and posted to the channel as an album.",
      },
      {
        id: "ca.gk",
        label: "GK infographics",
        icon: MapPinned,
        description:
          "A subject's topics, a topic a day, as image cards from its books (maps and visuals), posted as Hindi and English albums.",
      },
      {
        id: "ca.schemes",
        label: "Scheme register",
        icon: ClipboardList,
        description:
          "Every government scheme in the news, with all its stories in order. New stories print what came before.",
      },
      {
        id: "ca.syllabus",
        label: "Syllabus",
        icon: BookOpenCheck,
        description:
          "Exams' official syllabi in Hindi and English, read from their PDFs, with each point in a subject section and the scheme of examination.",
      },
      {
        id: "ca.papers",
        label: "Exam papers",
        icon: ScrollText,
        description:
          "RPSC and RSSB papers with their answer keys, read from PDF or Excel, exported to Excel, and checked against the magazine.",
      },
      {
        id: "ca.team",
        label: "Editorial team",
        icon: Users,
        description:
          "The magazine's AI team members, each with a notebook of lessons learnt from your decisions: review new lessons each week and see how often you agreed.",
      },
      {
        id: "ca.settings",
        label: "Magazine settings",
        icon: Settings2,
        description: "Channel, posting time, logos and PDF set-up.",
      },
    ],
  },
  {
    label: "Telegram bot",
    sections: [
      {
        id: "bot.broadcast",
        label: "Broadcast",
        icon: Megaphone,
        description: "Send or schedule messages to bot users.",
      },
      {
        id: "bot.commands",
        label: "Commands",
        icon: Keyboard,
        description: "Commands users type, like /notes, and the / menu.",
      },
      {
        id: "bot.replies",
        label: "Auto-replies",
        icon: MessageSquareText,
        description: "Automatic answers to messages containing keywords.",
      },
      {
        id: "bot.messages",
        label: "Messages & profile",
        icon: SquarePen,
        description: "What the bot says, its name and descriptions, and the menu button.",
      },
      {
        id: "bot.stats",
        label: "Stats",
        icon: BarChart3,
        description: "How the bot is being used.",
      },
      {
        id: "bot.users",
        label: "Bot users",
        icon: Users,
        description: "People who have used the bot.",
      },
      {
        id: "bot.connection",
        label: "Connection",
        icon: PlugZap,
        description: "Webhook status and security.",
      },
      {
        id: "bot.flashcards",
        label: "Bot flashcards",
        icon: BookOpenCheck,
        description: "Flashcards used only inside the bot.",
      },
      {
        id: "bot.mcq",
        label: "Bot MCQs",
        icon: FileQuestion,
        description: "MCQ quizzes used only inside the bot.",
      },
    ],
  },
  {
    label: "Mains answer writing",
    sections: [
      {
        id: "aw.overview",
        label: "Overview",
        icon: LayoutDashboard,
        description:
          "This month's sales, copies waiting and late, how fast copies come back, and each checker's work.",
      },
      {
        id: "aw.questions",
        label: "Questions",
        icon: MessageSquareQuote,
        description:
          "Each day's questions: typed, or as a photo or PDF, for the plans you choose. Students answer them that day only.",
      },
      {
        id: "aw.copies",
        label: "Copies",
        icon: FileStack,
        description: "Answer copies students sent, by status, with their codes.",
      },
      {
        id: "aw.plans",
        label: "Plans",
        icon: BadgeIndianRupee,
        description:
          "The plans students buy: daily answers, full paper checks and mentorship calls. Prices include GST.",
      },
      {
        id: "aw.series",
        label: "Test series",
        icon: Timer,
        description:
          "Test series sold on their own: tests with their paper, dates and deadline, model answers and discussion, and how many sent and got checked.",
      },
      {
        id: "aw.sales",
        label: "Sales",
        icon: ReceiptText,
        description:
          "Plans bought and given: give a plan by hand, record refunds made in Razorpay, and download invoices.",
      },
      {
        id: "aw.coupons",
        label: "Coupons & invoices",
        icon: TicketPercent,
        description:
          "Coupon codes for plans and test series, and the business details printed on GST invoices.",
      },
      {
        id: "aw.staff",
        label: "Staff",
        icon: UserCheck,
        description:
          "Evaluators and mentors who check copies: their pay per copy, current and done work, and what they've earned.",
      },
      {
        id: "aw.calls",
        label: "Calls",
        icon: PhoneCall,
        description:
          "Mentorship calls students asked for, when they're set, and how they went. Mentors set the times on the checking page.",
      },
    ],
  },
  {
    label: "People",
    sections: [
      {
        id: "users",
        label: "Mini App users",
        icon: UserSquare2,
        description: "People who signed in through the Telegram Mini App.",
      },
    ],
  },
  {
    label: "System",
    sections: [
      {
        id: "sessions",
        label: "Practice sessions",
        icon: TrendingUp,
        description: "The north-star number: practice sessions students finished each day.",
      },
      {
        id: "security",
        label: "Sign-in security",
        icon: ShieldCheck,
        description: "Your two-factor sign-in: authenticator apps, and adding a backup one.",
      },
      {
        id: "aiUsage",
        label: "AI usage",
        icon: Gauge,
        description:
          "What the AI costs: tokens by kind of call and by day, and what caching saves.",
      },
    ],
  },
];

const ALL_SECTIONS = ADMIN_GROUPS.flatMap((g) => g.sections);

export function isAdminSection(id: unknown): id is AdminSectionId {
  return typeof id === "string" && ALL_SECTIONS.some((s) => s.id === id);
}

function NavList({
  current,
  onSelect,
}: {
  current: AdminSectionId;
  onSelect: (id: AdminSectionId) => void;
}) {
  return (
    <nav className="space-y-5" aria-label="Admin sections">
      {ADMIN_GROUPS.map((group) => (
        <div key={group.label}>
          <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {group.label}
          </div>
          <ul className="space-y-0.5">
            {group.sections.map((s) => {
              const active = s.id === current;
              const Icon = s.icon;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(s.id)}
                    aria-current={active ? "page" : undefined}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                      active
                        ? "bg-primary/10 font-medium text-primary"
                        : "text-foreground/75 hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{s.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2 px-3">
      <div className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">
        <Bot className="h-4 w-4" />
      </div>
      <div className="leading-tight">
        <div className="text-sm font-semibold">FlashGyan</div>
        <div className="text-xs text-muted-foreground">Admin</div>
      </div>
    </div>
  );
}

function FooterLinks({ onSignOut }: { onSignOut: () => void }) {
  return (
    <div className="space-y-0.5 border-t border-border pt-3">
      <Link
        to="/"
        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-foreground/75 hover:bg-muted hover:text-foreground"
      >
        <ExternalLink className="h-4 w-4" /> View website
      </Link>
      <button
        type="button"
        onClick={onSignOut}
        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-foreground/75 hover:bg-muted hover:text-foreground"
      >
        <LogOut className="h-4 w-4" /> Sign out
      </button>
    </div>
  );
}

export function AdminShell({
  section,
  onNavigate,
  onSignOut,
  children,
}: {
  section: AdminSectionId;
  onNavigate: (id: AdminSectionId) => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const current = ALL_SECTIONS.find((s) => s.id === section) ?? ALL_SECTIONS[0];
  const group = ADMIN_GROUPS.find((g) => g.sections.some((s) => s.id === current.id));

  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[16rem_1fr]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:gap-5 lg:border-r lg:border-border lg:bg-card/60 lg:px-3 lg:py-5">
        <Brand />
        <div className="-mx-3 min-h-0 flex-1 overflow-y-auto px-3">
          <NavList current={current.id} onSelect={onNavigate} />
        </div>
        <FooterLinks onSignOut={onSignOut} />
      </aside>

      {/* Phone top bar */}
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          className="grid h-9 w-9 place-items-center rounded-lg border border-border"
          aria-label="Open admin menu"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <div className="truncate text-xs text-muted-foreground">{group?.label}</div>
          <div className="truncate text-sm font-semibold">{current.label}</div>
        </div>
      </header>
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="flex w-72 flex-col gap-5 overflow-y-auto p-3 pt-5">
          <SheetHeader className="sr-only">
            <SheetTitle>Admin menu</SheetTitle>
          </SheetHeader>
          <Brand />
          <div className="flex-1">
            <NavList
              current={current.id}
              onSelect={(id) => {
                onNavigate(id);
                setMenuOpen(false);
              }}
            />
          </div>
          <FooterLinks onSignOut={onSignOut} />
        </SheetContent>
      </Sheet>

      <main className="min-w-0 px-4 py-6 pb-24 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto w-full max-w-5xl space-y-6">
          <div className="hidden lg:block">
            <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {group?.label}
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">{current.label}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{current.description}</p>
          </div>
          <p className="text-sm text-muted-foreground lg:hidden">{current.description}</p>
          {children}
        </div>
      </main>
    </div>
  );
}
