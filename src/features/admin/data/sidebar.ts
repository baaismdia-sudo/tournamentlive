import type { LucideIcon } from "lucide-react";
import {
  HeartPulse,
  LayoutDashboard, Globe, Home, Navigation, PanelBottom, Palette, Ticket, CreditCard,
  Users, ShieldCheck, KeyRound, Building2, Trophy, Dumbbell, ShieldHalf, User, Swords,
  Radio, Newspaper, Image, Handshake, FileText, BookOpen, HelpCircle, MessageSquareQuote,
  Megaphone, Bell, Wallet, BadgePercent, Receipt, BarChart3, FileBarChart,
  LifeBuoy, Inbox, FolderOpen, Link2, Flag, Webhook, DatabaseBackup,
  Settings, History, Activity, UserCircle, LogOut, MessageCircle, Paintbrush,
} from "lucide-react";

export interface SidebarItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

export interface SidebarGroup {
  title: string;
  items: SidebarItem[];
}

export const SIDEBAR_GROUPS: SidebarGroup[] = [
  { title: "Overview", items: [
    { label: "Dashboard", to: "/admin", icon: LayoutDashboard },
    { label: "Business Dashboard", to: "/admin/business", icon: BarChart3 },
  ] },
  {
    title: "Website",
    items: [
      { label: "Website Builder", to: "/admin/website-builder", icon: Globe },
      { label: "Homepage Builder", to: "/admin/homepage-builder", icon: Home },
      { label: "Navigation Builder", to: "/admin/navigation-builder", icon: Navigation },
      { label: "Footer Builder", to: "/admin/footer-builder", icon: PanelBottom },
      { label: "Poster Templates", to: "/admin/poster-templates", icon: Paintbrush },
      { label: "Tournament Showcase", to: "/admin/tournament-showcase", icon: Trophy },
      { label: "Theme Manager", to: "/admin/themes", icon: Palette },
    ],
  },
  {
    title: "Billing",
    items: [
      { label: "Rental Plans", to: "/admin/rental-plans", icon: Ticket },
      { label: "Rental Enquiries", to: "/admin/rental-enquiries", icon: MessageCircle },
      { label: "Subscriptions", to: "/admin/subscriptions", icon: CreditCard },
      { label: "Coupons", to: "/admin/coupons", icon: BadgePercent },
      { label: "Taxes", to: "/admin/taxes", icon: Receipt },
      { label: "Payment Settings", to: "/admin/payment-settings", icon: Wallet },
    ],
  },
  {
    title: "People & Access",
    items: [
      { label: "Users", to: "/admin/users", icon: Users },
      { label: "Roles & Permissions", to: "/admin/roles", icon: ShieldCheck },
      { label: "Customers", to: "/admin/customers", icon: Building2 },
    ],
  },
  {
    title: "Competition",
    items: [
      { label: "Tournaments", to: "/admin/tournaments", icon: Trophy },
      { label: "Sports", to: "/admin/sports", icon: Dumbbell },
      { label: "Teams", to: "/admin/teams", icon: ShieldHalf },
      { label: "Players", to: "/admin/players", icon: User },
      { label: "Matches", to: "/admin/matches", icon: Swords },
      { label: "Live Scores", to: "/admin/live-scores", icon: Radio },
    ],
  },
  {
    title: "Content",
    items: [
      { label: "News", to: "/admin/news", icon: Newspaper },
      { label: "Gallery", to: "/admin/gallery", icon: Image },
      { label: "Sponsors", to: "/admin/sponsors", icon: Handshake },
      { label: "CMS", to: "/admin/cms", icon: FileText },
      { label: "Blog", to: "/admin/blog", icon: BookOpen },
      { label: "FAQ", to: "/admin/faq", icon: HelpCircle },
      { label: "Testimonials", to: "/admin/testimonials", icon: MessageSquareQuote },
      { label: "Advertisements", to: "/admin/advertisements", icon: Megaphone },
    ],
  },
  {
    title: "Communication",
    items: [
      { label: "Notifications", to: "/admin/notifications", icon: Bell },
      { label: "Messages", to: "/admin/messages", icon: MessageCircle },
      { label: "Support Tickets", to: "/admin/support-tickets", icon: LifeBuoy },
      { label: "Contact Messages", to: "/admin/contact-messages", icon: Inbox },
    ],
  },
  {
    title: "Insights",
    items: [
      { label: "Analytics", to: "/admin/analytics", icon: BarChart3 },
      { label: "Reports", to: "/admin/reports", icon: FileBarChart },
    ],
  },
  {
    title: "Platform",
    items: [
      { label: "Media Library", to: "/admin/media-library", icon: FolderOpen },
      { label: "Domains", to: "/admin/custom-domains", icon: Link2 },
      { label: "Feature Flags", to: "/admin/feature-flags", icon: Flag },
      { label: "White Label", to: "/admin/white-label", icon: Paintbrush },
      { label: "API Keys", to: "/admin/api-keys", icon: KeyRound },
      { label: "Webhook Logs", to: "/admin/webhook-logs", icon: Webhook },
      { label: "Monitoring", to: "/admin/monitoring", icon: HeartPulse },
      { label: "Backup & Restore", to: "/admin/backup", icon: DatabaseBackup },
      { label: "System Settings", to: "/admin/system-settings", icon: Settings },
      { label: "Audit Logs", to: "/admin/audit-logs", icon: History },
      { label: "Activity Logs", to: "/admin/activity-logs", icon: Activity },
    ],
  },
  {
    title: "Account",
    items: [
      { label: "Profile", to: "/account/profile", icon: UserCircle },
      { label: "Change Password", to: "/account/settings#password", icon: Settings },
      { label: "Logout", to: "/logout", icon: LogOut },
    ],
  },
];
