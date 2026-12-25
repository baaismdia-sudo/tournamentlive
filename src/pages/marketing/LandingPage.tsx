import {usePlatformSettings} from "../../contexts/PlatformSettingsContext";
import {marketingContent} from "../../features/marketing/hooks/siteContent";
import {PlatformAd} from "../../features/marketing/components/PlatformAd";
import { Suspense, lazy } from "react";
import { Seo, OrganizationSchema } from "../../components/seo/Seo";
import { useTheme } from "../../contexts/ThemeContext";
import { AnnouncementBar } from "../../features/marketing/sections/AnnouncementBar";
import { Navbar } from "../../features/marketing/sections/Navbar";
import { Hero } from "../../features/marketing/sections/Hero";
import { TrustedBy } from "../../features/marketing/sections/TrustedBy";
import { Features } from "../../features/marketing/sections/Features";
import { Footer } from "../../features/marketing/sections/Footer";

/**
 * Sections below the fold are code-split so the initial bundle only pays
 * for what's visible on load (Hero/Features render eagerly); everything
 * else streams in as the user scrolls, keeping first paint fast.
 */
const LiveDemo = lazy(() => import("../../features/marketing/sections/LiveDemo").then((m) => ({ default: m.LiveDemo })));
const HowItWorks = lazy(() => import("../../features/marketing/sections/HowItWorks").then((m) => ({ default: m.HowItWorks })));
const SupportedSports = lazy(() => import("../../features/marketing/sections/SupportedSports").then((m) => ({ default: m.SupportedSports })));
const WhyChooseUs = lazy(() => import("../../features/marketing/sections/WhyChooseUs").then((m) => ({ default: m.WhyChooseUs })));
const LiveScoreShowcase = lazy(() => import("../../features/marketing/sections/LiveScoreShowcase").then((m) => ({ default: m.LiveScoreShowcase })));
const Pricing = lazy(() => import("../../features/marketing/sections/Pricing").then((m) => ({ default: m.Pricing })));
const Testimonials = lazy(() => import("../../features/marketing/sections/Testimonials").then((m) => ({ default: m.Testimonials })));
const Faq = lazy(() => import("../../features/marketing/sections/Faq").then((m) => ({ default: m.Faq })));
const BlogPreview = lazy(() => import("../../features/marketing/sections/BlogPreview").then((m) => ({ default: m.BlogPreview })));
const CtaSection = lazy(() => import("../../features/marketing/sections/CtaSection").then((m) => ({ default: m.CtaSection })));

function SectionFallback() {
  return <div className="h-40" aria-hidden="true" />;
}

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const sections=marketingContent(usePlatformSettings().marketing_content).sections;

  return (
    <div className="min-h-screen bg-[var(--color-surface)]">
      <Seo
        title="Scorio — Rent a tournament website in minutes"
        description="Create a fully branded tournament website with live scores, fixtures, standings, and sponsors — no code required. Rent by the day, week, or month."
        path="/"
      />
      <OrganizationSchema />

      <AnnouncementBar />
      <Navbar isDark={theme === "dark"} onToggleDark={toggleTheme} />

      <main>
        <Hero />
        <PlatformAd placement="header"/>
        <TrustedBy />
        {sections.includes("features")&&<Features />}
        <PlatformAd placement="in_feed"/><PlatformAd placement="sidebar"/>

        {sections.includes("demo")&&<Suspense fallback={<SectionFallback />}><LiveDemo /></Suspense>}
        {sections.includes("steps")&&<Suspense fallback={<SectionFallback />}><HowItWorks /></Suspense>}
        {sections.includes("sports")&&<Suspense fallback={<SectionFallback />}><SupportedSports /></Suspense>}
        {sections.includes("why")&&<Suspense fallback={<SectionFallback />}><WhyChooseUs /></Suspense>}
        {sections.includes("scores")&&<Suspense fallback={<SectionFallback />}><LiveScoreShowcase /></Suspense>}
        {sections.includes("pricing")&&<Suspense fallback={<SectionFallback />}><Pricing /></Suspense>}
        {sections.includes("testimonials")&&<Suspense fallback={<SectionFallback />}><Testimonials /></Suspense>}
        {sections.includes("faq")&&<Suspense fallback={<SectionFallback />}><Faq /></Suspense>}
        {sections.includes("blog")&&<Suspense fallback={<SectionFallback />}><BlogPreview /></Suspense>}
        {sections.includes("cta")&&<Suspense fallback={<SectionFallback />}><CtaSection /></Suspense>}
      </main>

      <PlatformAd placement="footer"/><Footer />
    </div>
  );
}
