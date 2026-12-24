import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { getHomeData, type HomeData } from "@/lib/home.functions";
import { getRandomFlashcards, type Flashcard } from "@/lib/flashcards.functions";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDown,
  Brain,
  ChevronRight,
  Compass,
  ExternalLink,
  GraduationCap,
  Layers,
  ListChecks,
  Lock,
  Newspaper,
  PenLine,
  RotateCcw,
  Sparkles,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import finalLogo from "@/assets/final-logo.png";
import tgIcon from "@/assets/tg-icon.svg";
import { useDisplayName } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AppDownloadPopup } from "@/components/app-download-popup";
import { AndroidInstallBar } from "@/components/android-install-bar";
import playStoreQr from "@/assets/play-store-qr.svg";
import {
  PLAY_STORE_URL,
  SITE_URL,
  openPlayStore,
  playStoreUrl,
  shouldShowAppPrompt,
  useAndroidInstallBar,
  usePlatform,
} from "@/lib/app-promo";
<script src="https://telegram.org/js/telegram-web-app.js"></script>;

const homeQO = queryOptions({ queryKey: ["homeData"], queryFn: () => getHomeData() });
const demoCardsQO = queryOptions({
  queryKey: ["homepage-demo-cards"],
  queryFn: () => getRandomFlashcards(),
  staleTime: Number.POSITIVE_INFINITY,
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FlashGyan: Flashcards & MCQs for RAS, REET, PSI & Patwari" },
      {
        name: "description",
        content:
          "FlashGyan uses active recall & spaced repetition to boost memory! Practise free flashcards and MCQs for RAS, REET, PSI and Patwari in English and Hindi, or get the Android app.",
      },
      { property: "og:title", content: "FlashGyan: Flashcards & MCQs for RAS, REET, PSI & Patwari" },
      { name: "twitter:title", content: "FlashGyan: Flashcards & MCQs for RAS, REET, PSI & Patwari" },
      {
        property: "og:description",
        content:
          "Learn faster with active recall, spaced repetition, exam-focused flashcards, and MCQ practice in English and Hindi.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        "script:ld+json": {
          "@context": "https://schema.org",
          "@type": "MobileApplication",
          name: "FlashGyan",
          operatingSystem: "ANDROID",
          applicationCategory: "EducationalApplication",
          description:
            "Flashcards and MCQ practice with active recall and spaced repetition for RAS, REET, PSI and Patwari exams.",
          installUrl: PLAY_STORE_URL,
          url: SITE_URL,
          offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
          publisher: { "@type": "Organization", name: "FlashGyan EdTech LLP" },
        },
      },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/` }],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(homeQO),
      context.queryClient.ensureQueryData(demoCardsQO),
    ]),
  component: Home,
});

function greetingFor(date: Date) {
  const h = date.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function Home() {
  const { data: home } = useSuspenseQuery(homeQO);
  const { data: demoCards } = useSuspenseQuery(demoCardsQO);
  const displayName = useDisplayName();
  const [greeting, setGreeting] = useState(() => greetingFor(new Date()));
  const platform = usePlatform();
  const installBar = useAndroidInstallBar();
  const showAppStore = !home.settings.hide_app_store && platform !== "android";
  const showGooglePlay = !home.settings.hide_google_play && platform !== "ios";
  // With no banners, the app badges move into the empty right column on desktop.
  const hasBanners = home.banners.length > 0;
  const appsOnRight = !hasBanners && (showAppStore || showGooglePlay);

  useEffect(() => {
    const t = setInterval(() => setGreeting(greetingFor(new Date())), 60_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="min-h-dvh bg-background relative selection:bg-primary/20">
      {/* GLASSMORPHIC HEADER */}
      <header className="sticky top-0 z-50 backdrop-blur-xl bg-background/70 border-b border-border/40 shadow-[0_8px_30px_rgba(0,0,0,0.04)] transition-all">
        <div className="max-w-6xl mx-auto px-5 py-3 flex items-center justify-between">
          <Link to="/" aria-label="Go to Home">
            <img src={finalLogo} alt="Flashgyan" className="h-10 w-auto object-contain drop-shadow-sm" />
          </Link>
          <img
            src="https://ueldzqtaqepehyeivppm.supabase.co/storage/v1/object/public/my-images/RASbandhu-logo-green.png"
            alt="RASbandhu"
            className="h-10 w-auto object-contain drop-shadow-sm"
          />
        </div>
      </header>

      <main className="px-5 max-w-2xl md:max-w-4xl lg:max-w-6xl mx-auto pb-12 space-y-7 pt-6">
        {/* Top section: stacked on mobile/tablet, 2-column split on desktop */}
        <div
          className={`space-y-7 lg:grid lg:gap-12 lg:items-center lg:space-y-0 ${
            hasBanners
              ? "lg:grid-cols-[2fr_1fr]"
              : appsOnRight
                ? "lg:grid-cols-[3fr_2fr]"
                : "lg:max-w-3xl"
          }`}
        >
          {/* Left column (desktop): greeting + description */}
          <div className="text-center space-y-1.5 animate-in fade-in slide-in-from-bottom-3 duration-700 lg:text-left lg:col-start-1 lg:row-start-1">
            <p className="text-[15px] font-bold tracking-tight text-[#910000]">
              {greeting}
              {displayName ? `, ${displayName}` : ""}!
            </p>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground drop-shadow-sm">
              Smart Flashcards for RAS, PSI and all competitive exams
            </h1>
            <p className="text-foreground/80 font-medium text-[15px] leading-relaxed max-w-md mx-auto lg:mx-0">
              Practise free right here, or get the FlashGyan Android app to study faster with offline access.
            </p>
          </div>

          {/* Right column (desktop): banner spans the full left column height */}
          {hasBanners && (
            <div className="w-full md:max-w-2xl md:mx-auto lg:max-w-none lg:col-start-2 lg:row-start-1 lg:row-span-3 animate-in fade-in slide-in-from-bottom-4 duration-700 delay-100 fill-mode-both">
              <BannerCarousel banners={home.banners} />
            </div>
          )}

          {/* Left column (desktop): app store badges */}
          <div
            className={`flex flex-col items-center gap-4 w-full max-w-sm mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700 delay-100 fill-mode-both ${
              !appsOnRight
                ? "lg:mx-0 lg:items-start lg:col-start-1 lg:row-start-2"
                : "lg:max-w-none lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:rounded-3xl lg:border lg:border-border/50 lg:bg-card/70 lg:p-8 lg:shadow-soft lg:backdrop-blur-xl"
            }`}
          >
            {appsOnRight && (
              <p className="hidden lg:block text-center text-lg font-bold text-foreground">
                Study on the go with the FlashGyan app
              </p>
            )}
            <div
              className={`flex justify-center gap-4 items-center w-full ${appsOnRight ? "" : "lg:justify-start"}`}
            >
              {showAppStore && (
                <button
                  onClick={() => toast.info("iOS app is coming soon!")}
                  className="transition-all hover:scale-105 hover:-translate-y-1 active:scale-95 block drop-shadow-md"
                  aria-label="Download on the App Store (Coming Soon)"
                >
                  <img
                    src="https://ueldzqtaqepehyeivppm.supabase.co/storage/v1/object/public/my-images/Download_on_the_App_Store_Badge_US-UK_RGB_blk_092917.svg"
                    alt="Download on the App Store"
                    className="h-[48px] w-auto object-contain"
                  />
                </button>
              )}

              {showGooglePlay && (
                <a
                  href={playStoreUrl("home_badge", "website")}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.preventDefault();
                    openPlayStore("home_badge");
                  }}
                  className="transition-all hover:scale-105 hover:-translate-y-1 active:scale-95 block drop-shadow-md"
                  aria-label="Get it on Google Play"
                >
                  <img
                    src="https://ueldzqtaqepehyeivppm.supabase.co/storage/v1/object/public/my-images/GetItOnGooglePlay_Badge_Web_color_English.svg"
                    alt="Get it on Google Play"
                    className="h-[48px] w-auto object-contain"
                  />
                </a>
              )}
            </div>
            {platform === "desktop" && showGooglePlay && (
              <div className="flex items-center gap-3 rounded-2xl border border-border/50 bg-white p-2 pr-4 shadow-sm">
                <img src={playStoreQr} alt="QR code for FlashGyan on Google Play" className="h-20 w-20 shrink-0" />
                <p className="text-[13px] font-semibold leading-snug text-neutral-700">
                  Scan with your Android phone
                  <span className="block font-medium text-neutral-500">to install the FlashGyan app</span>
                </p>
              </div>
            )}
          </div>

          {/* Left column (desktop): CTA + caption */}
          <div
            className={`animate-in fade-in slide-in-from-bottom-5 duration-700 delay-200 fill-mode-both lg:col-start-1 ${
              appsOnRight ? "lg:row-start-2" : "lg:row-start-3"
            }`}
          >
            {home.settings.cta_url.trim() && home.settings.cta_label.trim() && (
              <ExternalCtaButton
                label={home.settings.cta_label}
                subtitle={home.settings.cta_subtitle}
                url={home.settings.cta_url}
                locked={home.settings.lock_cta}
              />
            )}

            <Button
              type="button"
              variant="outline"
              onClick={() => document.getElementById("why-flashgyan")?.scrollIntoView({ behavior: "smooth" })}
              className={`w-full bg-background/60 backdrop-blur-sm ${
                home.settings.cta_url.trim() && home.settings.cta_label.trim() ? "mt-3" : ""
              }`}
            >
              Why FlashGyan?
              <ArrowDown aria-hidden="true" />
            </Button>

            {home.settings.cta_caption.trim() && (
              <p className="mt-3 mb-2 text-center lg:text-left text-[#910000] font-medium text-[14px] opacity-90">
                {home.settings.cta_caption}
              </p>
            )}
          </div>
        </div>

        <div className="animate-in fade-in slide-in-from-bottom-6 duration-700 delay-300 fill-mode-both">
          <FeaturePicker
            settings={
              // TASK-025: moved to RAS Bandhu.
              home.moved
                ? { ...home.settings, hide_saathi: true, hide_answer_writing: true }
                : home.settings
            }
          />
        </div>

        <WhyFlashGyan cards={demoCards} />
      </main>

      <footer className={`border-t border-border/50 bg-background/40 backdrop-blur-md ${installBar.visible ? "pb-20" : ""}`}>
        <div className="max-w-6xl mx-auto px-5 py-8 flex flex-col items-center justify-center text-center gap-4 text-xs text-muted-foreground">
          <p className="uppercase tracking-widest font-semibold opacity-70">
            <span className="block">© 2026 FLASHGYAN EDTECH LLP.</span>
            <span className="block mt-1">ALL RIGHTS RESERVED.</span>
          </p>
          <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-medium">
            <Link to="/privacy-policy" className="hover:text-primary transition-colors">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-primary transition-colors">
              Terms of Service
            </Link>
            <a href="mailto:flashgyanedtech@gmail.com" className="hover:text-primary transition-colors">
              Contact Support
            </a>
          </nav>
        </div>
      </footer>
      <TelegramFloatingButton raised={installBar.visible} />
      {installBar.visible && <AndroidInstallBar onDismiss={installBar.dismiss} />}
    </div>
  );
}

type LandingLanguage = "en" | "hi";

const whyContent = {
  en: {
    eyebrow: "WHY FLASHGYAN?",
    scienceTitle: "The Science of Learning",
    worksTitle: "How FlashGyan Works",
    demoLabel: "5 CARD DEMO",
    scienceCards: [
      {
        title: "Power of Active Recall",
        description:
          "Stop passively reading PDFs. FlashGyan forces your brain to actively retrieve information, which is scientifically proven to build stronger neural pathways and lock in facts faster.",
      },
      {
        title: "Smart Spaced Repetition",
        description:
          "Our algorithm tracks what you know and what you forget. Hard questions reappear right before you are about to forget them, maximizing retention while minimizing study time.",
      },
      {
        title: "Laser-Focused for Exams",
        description:
          "Built specifically for state competitive exams. Master complex Hindi vocabulary, dates, and polity articles with decks tailored for RAS, REET, PSI, and Patwari.",
      },
    ],
    steps: [
      {
        title: "Test Yourself",
        description: "Read the prompt and try to recall the exact answer from memory before flipping.",
      },
      {
        title: "Flip & Review",
        description: "Tap the card to reveal the answer. Compare your mental response with the exact fact.",
      },
      {
        title: "Swipe & Master",
        description:
          "Rate how hard it was to remember. FlashGyan uses this rating to schedule the card's next appearance.",
      },
    ],
    mock: {
      progress: "of",
      reveal: "Reveal Answer",
      answerLabel: "ANSWER",
      hard: "Hard",
      medium: "Medium",
      easy: "Easy",
      completed: "Demo complete",
      completedDescription: "You rated all five cards.",
      practiceMore: "Study 5 More Cards",
      downloadTitle: "Loved Flashgyan?",
      downloadDescription: "Download our official app to study more efficiently, get offline access, and ace your exams!",
      downloadLabel: "Download Official App",
      loadError: "Couldn't load more cards. Please try again.",
      noCards: "No flashcards are available yet.",
      loading: "Loading flashcards…",
    },
  },
  hi: {
    eyebrow: "FLASHGYAN क्यों?",
    scienceTitle: "सीखने का विज्ञान",
    worksTitle: "FlashGyan कैसे काम करता है",
    demoLabel: "5 कार्ड डेमो",
    scienceCards: [
      {
        title: "सक्रिय स्मरण (Active Recall)",
        description:
          "पीडीएफ को निष्क्रिय रूप से पढ़ना बंद करें। फ्लैशज्ञान आपके मस्तिष्क को सक्रिय रूप से जानकारी याद करने के लिए मजबूर करता है, जिससे चीजें तेजी से और लंबे समय तक याद रहती हैं।",
      },
      {
        title: "स्मार्ट स्पेस रिपीटीशन",
        description:
          "हमारा एल्गोरिदम ट्रैक करता है कि आप क्या जानते हैं और क्या भूल रहे हैं। कठिन प्रश्न आपके भूलने से ठीक पहले दोबारा दिखाई देते हैं, जिससे कम समय में बेहतरीन तैयारी होती है।",
      },
      {
        title: "परीक्षाओं के लिए सटीक",
        description:
          "राज्य स्तरीय प्रतियोगी परीक्षाओं के लिए विशेष रूप से निर्मित। RAS, REET, PSI और पटवारी के लिए तैयार किए गए डेक के साथ जटिल शब्दावली, तिथियों और राजनीति के अनुच्छेदों में महारत हासिल करें।",
      },
    ],
    steps: [
      {
        title: "खुद का परीक्षण करें",
        description: "प्रश्न पढ़ें और कार्ड पलटने से पहले उत्तर को याद करने का प्रयास करें।",
      },
      {
        title: "पलटें और जांचें",
        description: "उत्तर देखने के लिए कार्ड पर टैप करें। अपने सोचे गए उत्तर की सही तथ्य से तुलना करें।",
      },
      {
        title: "स्वाइप करें और मास्टर बनें",
        description:
          "कार्ड को रेटिंग दें कि इसे याद करना कितना कठिन था। फ्लैशज्ञान इसी आधार पर कार्ड को अगली बार दिखाएगा।",
      },
    ],
    mock: {
      progress: "में से",
      reveal: "उत्तर देखें",
      answerLabel: "उत्तर",
      hard: "कठिन",
      medium: "मध्यम",
      easy: "आसान",
      completed: "डेमो पूरा हुआ",
      completedDescription: "आपने सभी पाँच कार्डों को रेट किया।",
      practiceMore: "5 और कार्ड पढ़ें",
      downloadTitle: "Flashgyan पसंद आया?",
      downloadDescription: "बेहतर पढ़ाई, ऑफलाइन एक्सेस और परीक्षा की तैयारी के लिए हमारा आधिकारिक ऐप डाउनलोड करें!",
      downloadLabel: "आधिकारिक ऐप डाउनलोड करें",
      loadError: "और कार्ड लोड नहीं हो सके। कृपया फिर से कोशिश करें।",
      noCards: "अभी कोई फ्लैशकार्ड उपलब्ध नहीं है।",
      loading: "फ्लैशकार्ड लोड हो रहे हैं…",
    },
  },
} as const;

const scienceIcons = [Brain, RotateCcw, GraduationCap] as const;
const scienceStyles = ["grad-pink", "grad-lavender", "grad-mint"] as const;

function WhyFlashGyan({ cards }: { cards: Flashcard[] }) {
  const [lang, setLang] = useState<LandingLanguage>("en");
  const content = whyContent[lang];

  return (
    <section
      id="why-flashgyan"
      lang={lang === "hi" ? "hi" : "en"}
      className="scroll-mt-28 border-t border-border/60 pt-10 md:pt-14"
      aria-labelledby="why-flashgyan-title"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase text-primary">{content.eyebrow}</p>
          <h2 id="why-flashgyan-title" className="mt-2 text-3xl font-bold text-foreground md:text-4xl">
            {content.scienceTitle}
          </h2>
        </div>
        <div className="inline-flex w-fit rounded-xl border border-border bg-card/80 p-1 shadow-sm backdrop-blur-xl" aria-label="Language">
          {(["en", "hi"] as const).map((language) => (
            <Button
              key={language}
              type="button"
              variant={lang === language ? "default" : "ghost"}
              size="sm"
              aria-pressed={lang === language}
              onClick={() => setLang(language)}
              className="min-w-12 border-b-0 hover:border-b-0 active:translate-y-0"
            >
              {language.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>

      <div className="mt-7 grid gap-4 md:grid-cols-2 lg:grid-cols-3 md:[&>:last-child:nth-child(odd)]:col-span-2 lg:[&>:last-child:nth-child(odd)]:col-span-1">
        {content.scienceCards.map((card, index) => {
          const Icon = scienceIcons[index];
          return (
            <article
              key={card.title}
              className={`group rounded-3xl border border-border/50 p-6 shadow-soft transition-transform duration-300 motion-safe:hover:-translate-y-1 ${scienceStyles[index]}`}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-card/80 bg-card/70 shadow-sm backdrop-blur-sm">
                <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
              </div>
              <h3 className="mt-5 text-xl font-bold text-foreground">{card.title}</h3>
              <p className="mt-3 text-sm font-medium leading-6 text-foreground/75">{card.description}</p>
            </article>
          );
        })}
      </div>

      <div className="mt-12 md:mt-16">
        <p className="text-xs font-bold uppercase text-primary">{content.demoLabel}</p>
        <h2 className="mt-2 text-3xl font-bold text-foreground md:text-4xl">{content.worksTitle}</h2>

        <FlashcardDemo cards={cards} content={content.mock} />
      </div>
    </section>
  );
}

type DemoRating = "hard" | "medium" | "easy";

function FlashcardDemo({
  cards: initialCards,
  content,
}: {
  cards: Flashcard[];
  content: (typeof whyContent)[LandingLanguage]["mock"];
}) {
  const [cards, setCards] = useState(initialCards);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const ratingPending = useRef(false);
  const loadingPending = useRef(false);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [ratings, setRatings] = useState<DemoRating[]>([]);
  const [mounted, setMounted] = useState(false);
  const platform = usePlatform();
  const completed = cards.length > 0 && ratings.length === cards.length;
  const card = cards[index];

  useEffect(() => setMounted(true), []);

  const rate = (rating: DemoRating) => {
    if (ratingPending.current || completed) return;
    ratingPending.current = true;
    const nextRatings = [...ratings, rating];
    setRatings(nextRatings);
    if (index < cards.length - 1) {
      setTimeout(() => {
        setIndex((current) => current + 1);
        setFlipped(false);
        ratingPending.current = false;
      }, 300);
    } else if (shouldShowAppPrompt()) {
      setDownloadOpen(true);
    }
  };

  const studyMore = async () => {
    if (loadingPending.current) return;
    loadingPending.current = true;
    setLoadingMore(true);
    try {
      const nextCards = await getRandomFlashcards();
      if (nextCards.length === 0) {
        toast.info(content.noCards);
        return;
      }
      setCards(nextCards);
      setIndex(0);
      setFlipped(false);
      setRatings([]);
      ratingPending.current = false;
      setDownloadOpen(false);
    } catch {
      toast.error(content.loadError);
    } finally {
      loadingPending.current = false;
      setLoadingMore(false);
    }
  };

  if (!mounted) {
    return (
      <div className="mx-auto mt-7 flex h-[28rem] max-w-2xl items-center justify-center rounded-3xl border border-border/40 bg-card/70 font-medium text-muted-foreground shadow-soft backdrop-blur-3xl sm:h-[30rem]">
        {content.loading}
      </div>
    );
  }

  if (!card) {
    return (
      <div className="mx-auto mt-7 max-w-2xl rounded-3xl border border-dashed border-border bg-muted/30 px-6 py-12 text-center font-medium text-muted-foreground">
        {content.noCards}
      </div>
    );
  }

  if (completed) {
    const counts = {
      hard: ratings.filter((rating) => rating === "hard").length,
      medium: ratings.filter((rating) => rating === "medium").length,
      easy: ratings.filter((rating) => rating === "easy").length,
    };
    return (
      <>
      <div className="mx-auto mt-7 max-w-2xl rounded-3xl border border-border/70 bg-card/65 p-6 text-center shadow-soft backdrop-blur-xl md:p-8">
        <h3 className="text-2xl font-bold text-foreground">{content.completed}</h3>
        <p className="mt-2 text-sm font-medium text-muted-foreground">{content.completedDescription}</p>
        <div className="mt-6 grid grid-cols-3 gap-3">
          <DemoScore label={content.hard} count={counts.hard} tone="destructive" />
          <DemoScore label={content.medium} count={counts.medium} tone="warning" />
          <DemoScore label={content.easy} count={counts.easy} tone="success" />
        </div>
        <Button
          type="button"
          onClick={() => void studyMore()}
          disabled={loadingMore}
          className="mt-6 h-14 w-full rounded-2xl text-base"
        >
          {loadingMore ? content.loading : content.practiceMore}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
        {platform !== "ios" && (
          <Button
            type="button"
            variant="outline"
            onClick={() => openPlayStore("home_demo")}
            className="mt-3 h-12 w-full rounded-2xl text-base"
          >
            {content.downloadLabel}
          </Button>
        )}
      </div>
      <AppDownloadPopup
        isOpen={downloadOpen}
        onClose={() => setDownloadOpen(false)}
        onContinue={() => void studyMore()}
        title={content.downloadTitle}
        description={content.downloadDescription}
        downloadLabel={content.downloadLabel}
        continueLabel={loadingMore ? content.loading : content.practiceMore}
        continueDisabled={loadingMore}
        placement="home_demo"
      />
      </>
    );
  }

  return (
    <div className="mx-auto mt-7 max-w-2xl">
      <div className="mb-3 flex items-center justify-between px-1 text-xs font-bold text-muted-foreground">
        <span>{card.subject} · {card.topic}</span>
        <span>{index + 1} {content.progress} {cards.length}</span>
      </div>
      <div className="relative h-[22rem] w-full [perspective:1200px] sm:h-[24rem]">
        <AnimatePresence mode="wait">
          <motion.div
            key={card.id}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.25 }}
            className="relative h-full w-full"
          >
            <motion.div
              initial={false}
              animate={{ rotateY: flipped ? 180 : 0 }}
              transition={{ duration: 0.5, type: "spring", bounce: 0.2 }}
              className="relative h-full w-full"
              style={{ transformStyle: "preserve-3d" }}
            >
              <div
                className="absolute inset-0 flex h-full w-full flex-col overflow-hidden rounded-3xl border border-border/40 bg-card/70 shadow-soft backdrop-blur-3xl"
                style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", transform: "translateZ(1px)" }}
              >
                <ScrollArea className="h-full flex-1 [&_[data-radix-scroll-area-viewport]>div]:!flex [&_[data-radix-scroll-area-viewport]>div]:min-h-full [&_[data-radix-scroll-area-viewport]>div]:flex-col">
                  <div className="flex flex-1 flex-col justify-center p-7 md:p-9">
                    <p className="text-center text-[11px] font-bold uppercase text-primary">{card.prompt}</p>
                    <p className="mt-7 text-center text-xl font-semibold leading-snug text-foreground md:text-2xl">{card.question}</p>
                    {card.image_url && <img src={card.image_url} alt="" className="mt-6 aspect-[2/1] w-full rounded-2xl border border-border/30 object-cover" />}
                  </div>
                </ScrollArea>
              </div>
              <div
                className="absolute inset-0 flex h-full w-full flex-col overflow-hidden rounded-3xl border border-primary/25 bg-card/75 shadow-soft backdrop-blur-3xl"
                style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", transform: "rotateY(180deg) translateZ(1px)" }}
              >
                <ScrollArea className="h-full flex-1">
                  <div className="p-7 md:p-9">
                    <p className="text-[11px] font-bold uppercase text-primary">{card.prompt}</p>
                    <p className="mt-2 text-sm font-medium leading-relaxed text-muted-foreground">{card.question}</p>
                    <div className="my-6 border-t border-border/30" />
                    <p className="text-[11px] font-bold uppercase text-success">{content.answerLabel}</p>
                    <p className="mt-2 text-xl font-semibold leading-snug text-foreground md:text-2xl">{card.answer}</p>
                    {card.image_url && <img src={card.image_url} alt="" className="mt-6 aspect-[2/1] w-full rounded-2xl border border-border/30 object-cover" />}
                    {card.sections.map((section, sectionIndex) => (
                      <div key={`${section.title}-${sectionIndex}`} className="mt-6 border-t border-border/30 pt-6">
                        <p className="text-[11px] font-bold uppercase text-primary">{section.title}</p>
                        <p className="mt-2 whitespace-pre-wrap text-sm font-medium leading-relaxed text-foreground/75">{section.body}</p>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </div>
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="mt-4">
        {flipped ? (
          <div className="grid grid-cols-3 gap-3">
            <DemoRatingButton label={content.hard} tone="destructive" onClick={() => rate("hard")} />
            <DemoRatingButton label={content.medium} tone="warning" onClick={() => rate("medium")} />
            <DemoRatingButton label={content.easy} tone="success" onClick={() => rate("easy")} />
          </div>
        ) : (
          <Button type="button" onClick={() => setFlipped(true)} className="h-14 w-full rounded-2xl text-base">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {content.reveal}
          </Button>
        )}
      </div>
    </div>
  );
}

type DemoTone = "destructive" | "warning" | "success";

function DemoRatingButton({ label, tone, onClick }: { label: string; tone: DemoTone; onClick: () => void }) {
  const classes = tone === "destructive"
    ? "border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20"
    : tone === "warning"
      ? "border-warning/30 bg-warning/15 text-warning hover:bg-warning/25"
      : "border-success/30 bg-success/10 text-success hover:bg-success/20";
  return <Button type="button" variant="outline" onClick={onClick} className={`h-13 rounded-2xl ${classes}`}>{label}</Button>;
}

function DemoScore({ label, count, tone }: { label: string; count: number; tone: DemoTone }) {
  const classes = tone === "destructive"
    ? "bg-destructive/10 text-destructive"
    : tone === "warning"
      ? "bg-warning/15 text-warning"
      : "bg-success/10 text-success";
  return <div className={`rounded-2xl px-3 py-4 ${classes}`}><strong className="block text-2xl">{count}</strong><span className="text-xs font-bold">{label}</span></div>;
}

function BannerCarousel({ banners }: { banners: HomeData["banners"] }) {
  const [idx, setIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Touch & Swipe states
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);
  const pauseTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const len = banners.length;
  const minSwipeDistance = 50;

  // Auto-rotate logic
  useEffect(() => {
    if (len <= 1 || isPaused) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % len), 4500);
    return () => clearInterval(t);
  }, [len, isPaused]);

  // Pause rotation for 5 seconds upon user interaction
  const handleInteraction = () => {
    setIsPaused(true);
    if (pauseTimeoutRef.current) clearTimeout(pauseTimeoutRef.current);
    pauseTimeoutRef.current = setTimeout(() => setIsPaused(false), 5000);
  };

  // --- SWIPE HANDLERS ---
  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
    handleInteraction();
  };

  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (touchStart === null || touchEnd === null) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;

    if (isLeftSwipe) setIdx((i) => (i + 1) % len);
    if (isRightSwipe) setIdx((i) => (i - 1 + len) % len);

    setTouchStart(null);
    setTouchEnd(null);
  };

  const onMouseDown = (e: React.MouseEvent) => {
    setTouchEnd(null);
    setTouchStart(e.clientX);
    handleInteraction();
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (touchStart !== null) setTouchEnd(e.clientX);
  };

  const onMouseUp = () => {
    if (touchStart !== null && touchEnd !== null) {
      const distance = touchStart - touchEnd;
      if (distance > minSwipeDistance) setIdx((i) => (i + 1) % len);
      if (distance < -minSwipeDistance) setIdx((i) => (i - 1 + len) % len);
    }
    setTouchStart(null);
    setTouchEnd(null);
  };

  if (len === 0) return null;

  return (
    <section
      className="relative w-full cursor-grab active:cursor-grabbing"
      aria-label="Featured banners"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseUp}
    >
      <div className="relative w-full overflow-hidden rounded-3xl shadow-[0_12px_40px_rgba(0,0,0,0.12)] bg-muted border border-border/50 aspect-[2/1]">
        <div
          className="flex h-full transition-transform duration-700 ease-out"
          style={{ transform: `translateX(-${idx * 100}%)` }}
        >
          {banners.map((b) => (
            <img
              key={b.id}
              src={b.url}
              alt=""
              className="w-full h-full object-cover lg:object-contain shrink-0 select-none"
              draggable={false}
            />
          ))}
        </div>


        {/* Pagination Dots (Inside the image track) */}
        {len > 1 && (
          <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-2">
            {banners.map((b, i) => (
              <button
                key={b.id}
                aria-label={`Show banner ${i + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setIdx(i);
                  handleInteraction();
                }}
                className={`h-2 rounded-full transition-all duration-300 shadow-sm ${
                  i === idx ? "w-6 bg-white" : "w-2 bg-white/50 hover:bg-white/80"
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function FeaturePicker({ settings }: { settings: HomeData["settings"] }) {
  const navigate = useNavigate();
  if (settings.hide_flashcards && settings.hide_mcq_practice && settings.hide_mcq && settings.hide_saathi && settings.hide_atlas && settings.hide_current_affairs && settings.hide_answer_writing) return null;
  return (
    <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {!settings.hide_flashcards && <FeatureCard
        title="Flashcards"
        subtitle="Flip cards and rate recall."
        icon={<Layers className="h-6 w-6 text-pink-600" />}
        gradient="bg-gradient-to-br from-pink-100 to-pink-50 border-pink-200"
        locked={settings.lock_flashcards}
        onClick={() => navigate({ to: "/flashcards" })}
      />}
      {!settings.hide_mcq_practice && <FeatureCard
        title="MCQ Practice"
        subtitle="Q&A with instant feedback."
        icon={<Target className="h-6 w-6 text-emerald-600" />}
        gradient="bg-gradient-to-br from-emerald-100 to-emerald-50 border-emerald-200"
        locked={settings.lock_mcq_practice}
        onClick={() => navigate({ to: "/mcq-practice" })}
      />}
      {!settings.hide_mcq && <FeatureCard
        title="MCQ Tests"
        subtitle="Timed multiple choice tests."
        icon={<ListChecks className="h-6 w-6 text-violet-600" />}
        gradient="bg-gradient-to-br from-violet-100 to-violet-50 border-violet-200"
        locked={settings.lock_mcq}
        onClick={() => navigate({ to: "/mcq-tests" })}
      />}
      {!settings.hide_saathi && <FeatureCard
        title="SAATHI"
        subtitle="Ask the AI study assistant."
        icon={<Sparkles className="h-6 w-6 text-amber-600" />}
        gradient="bg-gradient-to-br from-amber-100 to-amber-50 border-amber-200"
        locked={settings.lock_saathi}
        onClick={() => navigate({ to: "/saathi" })}
      />}
      {!settings.hide_current_affairs && (
        <div className="md:col-span-2 lg:col-span-4">
          <FeatureCard
            title="Current Affairs"
            subtitle="Every day's exam news in Hindi and English, with MCQ practice."
            icon={<Newspaper className="h-6 w-6 text-orange-600" />}
            gradient="bg-gradient-to-br from-orange-100 to-amber-50 border-orange-200"
            onClick={() => navigate({ to: "/current-affairs" })}
          />
        </div>
      )}
      {!settings.hide_answer_writing && (
        <div className="md:col-span-2 lg:col-span-4">
          <FeatureCard
            title="RAS Mains Answer Writing"
            subtitle="Write answers daily and get them checked by mentors, with marks and feedback."
            icon={<PenLine className="h-6 w-6 text-teal-700" />}
            gradient="bg-gradient-to-br from-teal-100 to-emerald-50 border-teal-200"
            onClick={() => navigate({ to: "/answer-writing" })}
          />
        </div>
      )}
      {!settings.hide_atlas && (
        <div className="md:col-span-2 lg:col-span-4">
          <FeatureCard
            title="Rajasthan Atlas"
            subtitle="Every district, fort, river, mine and pass on one map, with exam facts."
            icon={<Compass className="h-6 w-6 text-sky-700" />}
            gradient="bg-gradient-to-br from-sky-100 to-amber-50 border-sky-200"
            onClick={() => navigate({ to: "/atlas" })}
          />
        </div>
      )}
    </section>
  );
}

function ExternalCtaButton({
  label,
  subtitle,
  url,
  locked,
}: {
  label: string;
  subtitle: string;
  url: string;
  locked: boolean;
}) {
  const handle = () => {
    if (locked) {
      toast.info(`${label} is coming soon!`);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };
  return (
    <button
      onClick={handle}
      aria-disabled={locked}
      className={`w-full rounded-2xl bg-primary px-6 py-4 text-left text-primary-foreground transition-all duration-150 border-b-[6px] border-primary/80 hover:-translate-y-1 hover:border-b-[8px] active:translate-y-[6px] active:border-b-0 shadow-sm ${
        locked ? "opacity-80 cursor-not-allowed" : ""
      }`}
    >
      <div className="flex items-center gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm border border-white/30 shadow-inner">
          {locked ? <Lock className="h-6 w-6" /> : <ExternalLink className="h-6 w-6" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-lg font-bold leading-snug tracking-tight drop-shadow-sm">{label}</div>
          {subtitle && <div className="mt-0.5 line-clamp-2 text-sm font-medium text-primary-foreground/80">{subtitle}</div>}
        </div>
        {!locked && <ChevronRight className="h-6 w-6 shrink-0 text-primary-foreground/90" />}
      </div>
    </button>
  );
}

function FeatureCard({
  title,
  subtitle,
  icon,
  gradient,
  locked = false,
  onClick,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  gradient: string;
  locked?: boolean;
  onClick: () => void;
}) {
  const handle = () => {
    if (locked) {
      toast.info(`${title} is coming soon!`);
      return;
    }
    onClick();
  };
  return (
    <button
      onClick={handle}
      aria-disabled={locked}
      className={`group w-full text-left flex items-center gap-4 rounded-[28px] border-[1.5px] p-5 transition-all duration-200 shadow-[0_8px_20px_rgba(0,0,0,0.04)] hover:shadow-[0_12px_25px_rgba(0,0,0,0.08)] hover:-translate-y-1 active:translate-y-0.5 active:shadow-sm relative overflow-hidden ${gradient} ${
        locked ? "opacity-80 cursor-not-allowed" : ""
      }`}
    >
      <div className="relative h-14 w-14 rounded-2xl bg-white/60 backdrop-blur-md border border-white flex items-center justify-center shrink-0 shadow-[inset_0_2px_4px_rgba(255,255,255,0.8)] z-10">
        {icon}
      </div>

      <div className="min-w-0 flex-1 z-10">
        <div className="text-[17px] font-bold text-foreground/90 tracking-tight drop-shadow-sm">{title}</div>
        <div className="mt-0.5 text-[14px] font-medium text-foreground/70">{subtitle}</div>
      </div>

      {locked ? (
        <Lock className="h-5 w-5 text-foreground/40 shrink-0 z-10" aria-label="Locked" />
      ) : (
        <ChevronRight className="h-6 w-6 text-foreground/40 shrink-0 group-hover:translate-x-1 group-hover:text-foreground/70 transition-all z-10" />
      )}

      <div className="absolute -right-8 -top-8 w-32 h-32 bg-white/40 blur-3xl rounded-full pointer-events-none" />
    </button>
  );
}

function TelegramFloatingButton({ raised = false }: { raised?: boolean }) {
  // Slides away while scrolling down (so it doesn't sit on top of cards) and
  // comes back when scrolling up or near the top.
  const [away, setAway] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setAway(y > last && y > 160);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <div
      className={`fixed right-4 sm:right-6 z-50 pointer-events-none transition-[bottom,opacity,translate] duration-300 ${raised ? "bottom-28" : "bottom-5 sm:bottom-6"} ${away ? "opacity-0 translate-y-6" : "opacity-100"}`}
      style={{ animation: "float-bob 3s ease-in-out infinite" }}
      aria-hidden={away || undefined}
    >
      {/* The style block injects the keyframes safely into React. 
        It floats the wrapper, keeping the button's native hover effects perfectly intact.
      */}
      <style>{`
        @keyframes float-bob {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-12px); }
        }
      `}</style>
      <a
        href="https://t.me/RASbandhu"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Join Telegram"
        tabIndex={away ? -1 : undefined}
        className={`flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-white/90 dark:bg-black/60 backdrop-blur-xl border border-[#229ed9]/40 shadow-[0_8px_32px_rgba(34,158,217,0.3)] transition-all hover:scale-110 active:scale-95 overflow-hidden ${away ? "pointer-events-none" : "pointer-events-auto"}`}
      >
        <img src={tgIcon} alt="Telegram" className="h-8 w-8 object-contain drop-shadow-md" />
      </a>
    </div>
  );
}
