import {PlatformSettingsProvider,usePlatformSettings} from "./contexts/PlatformSettingsContext";
import { BrowserRouter, useRoutes,useLocation } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { authRoutes } from "./routes/authRoutes";
import { marketingRoutes } from "./routes/marketingRoutes";
import { adminRoutes } from "./routes/adminRoutes";
import { organizerRoutes } from "./routes/organizerRoutes";
import { liveRoutes } from "./routes/liveRoutes";
import { publicSiteRoutes } from "./routes/publicSiteRoutes";

function AppRoutes() {
  const element = useRoutes([...marketingRoutes, ...authRoutes, ...adminRoutes, ...organizerRoutes, ...liveRoutes, ...publicSiteRoutes]);
  const settings=usePlatformSettings();const {pathname}=useLocation();
  if(settings.maintenance_mode===true&&!/^\/(admin|login|tournament)(\/|$)/.test(pathname))return <main className="min-h-screen flex items-center justify-center p-6 text-center"><div><h1 className="text-3xl font-bold">Scorio is undergoing maintenance</h1><p className="mt-3 text-[var(--color-muted)]">Please check back shortly.</p><a className="mt-4 inline-block text-[var(--color-primary-ink)]" href="/login">Sign in</a></div></main>;
  return element;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ThemeProvider>
          <AuthProvider>
            <PlatformSettingsProvider><AppRoutes /></PlatformSettingsProvider>
          </AuthProvider>
        </ThemeProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
