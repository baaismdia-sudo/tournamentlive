import {foregroundPolling} from "../lib/observability/foregroundPolling";
import { useChatUnread } from "../features/chat/useChatUnread";
import {supabase} from "../lib/supabaseClient";
import { useState,useEffect } from "react";
import { BrandLogo } from "../components/brand/BrandLogo";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Bell, Sun, Moon, Menu, X, ChevronRight, Plus, MessageCircle } from "lucide-react";
import { ORGANIZER_SIDEBAR_GROUPS } from "../features/organizer/data/sidebar";
import { GlobalSearch } from "../features/organizer/components/GlobalSearch";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";

export default function OrganizerLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { profile, roleName } = useAuth();
  const chatUnread=useChatUnread(false);
  const [unread,setUnread]=useState(0);
  useEffect(()=>{if(!profile?.id)return;let active=true;const refresh=()=>supabase.from("notifications").select("id",{count:"exact",head:true}).eq("profile_id",profile.id).eq("is_read",false).then(({count,error})=>{if(active&&!error)setUnread(count??0);});const stop=foregroundPolling(refresh,10000);return()=>{active=false;stop();};},[profile?.id]);
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();

  const breadcrumb = ORGANIZER_SIDEBAR_GROUPS.flatMap((g) => g.items).find((item) => item.to === location.pathname) ?? ORGANIZER_SIDEBAR_GROUPS.flatMap(g=>g.items).find(item=>item.to!=="/dashboard"&&location.pathname.startsWith(item.to+"/"));

  return (
    <div className="flex min-h-screen bg-[var(--color-background)]">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col self-start border-r border-[var(--color-border)] bg-[var(--color-surface)] lg:flex">
        <SidebarContent />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-[var(--color-surface)] shadow-2xl">
            <div className="flex justify-end p-3">
              <button onClick={() => setMobileOpen(false)} aria-label="Close menu" className="rounded-lg p-2 hover:bg-[var(--color-surface-secondary)]">
                <X size={20} />
              </button>
            </div>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[var(--color-border)] bg-[color:color-mix(in_srgb,var(--color-surface)_90%,transparent)] px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileOpen(true)} aria-label="Open menu" className="rounded-lg p-2 hover:bg-[var(--color-surface-secondary)] lg:hidden">
              <Menu size={20} />
            </button>
            <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-sm text-[var(--color-muted)] sm:flex">
              <Link to="/dashboard" className="hover:text-[var(--color-text)]">Dashboard</Link>
              {breadcrumb && breadcrumb.to !== "/dashboard" && (
                <>
                  <ChevronRight size={14} />
                  <span className="text-[var(--color-heading)]">{breadcrumb.label}</span>
                </>
              )}
            </nav>
          </div>

          <GlobalSearch />

          <div className="flex items-center gap-2">
            <Link to="/dashboard/tournaments/new" className="hidden items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-sm font-medium text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)] sm:flex">
              <Plus size={16} /> New tournament
            </Link>
            <button onClick={toggleTheme} aria-label="Toggle theme" className="rounded-lg p-2 text-[var(--color-muted)] hover:bg-[var(--color-surface-secondary)]">
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Link to="/dashboard/notifications" aria-label="Notifications" className="relative rounded-lg p-2 text-[var(--color-muted)] hover:bg-[var(--color-surface-secondary)]">
              <Bell size={18} />{unread>0&&<span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-[var(--color-danger)] px-1 text-center text-[10px] text-white">{unread>99?"99+":unread}</span>}
            </Link>
            {roleName==="organizer"&&<Link to="/dashboard/messages" aria-label="Messages" title="Messages" className="relative rounded-lg p-2 text-[var(--color-muted)] hover:bg-[var(--color-surface-secondary)]"><MessageCircle size={18}/>{chatUnread>0&&<span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-[var(--color-danger)] px-1 text-center text-[10px] text-white">{chatUnread>99?"99+":chatUnread}</span>}</Link>}
            <Link to="/account/profile" className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[var(--color-surface-secondary)]">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[color:color-mix(in_srgb,var(--color-primary)_10%,transparent)] text-sm font-semibold text-[var(--color-primary-ink)]">
                {profile?.full_name?.charAt(0).toUpperCase() ?? "O"}
              </div>
            </Link>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const {roleName}=useAuth();
  return (
    <>
      <div className="flex items-center border-b border-[var(--color-border)] px-5 py-5">
        <BrandLogo height={28} />
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {ORGANIZER_SIDEBAR_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">{group.title}</p>
            <div className="mt-1.5 space-y-0.5">
              {group.items.filter(item=>item.to!=="/dashboard/messages"||roleName==="organizer").map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/dashboard"}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive ? "bg-[color:color-mix(in_srgb,var(--color-primary)_10%,transparent)] text-[var(--color-primary-ink)]" : "text-[var(--color-text)] hover:bg-[var(--color-surface-secondary)]"
                    }`
                  }
                >
                  <item.icon size={17} />
                  {item.label}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
    </>
  );
}
