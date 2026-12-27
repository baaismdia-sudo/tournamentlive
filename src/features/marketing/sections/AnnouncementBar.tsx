import {usePlatformSettings} from "../../../contexts/PlatformSettingsContext";
import { useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";

// Do not flash outdated hardcoded announcements while settings load.
export function AnnouncementBar() {
  const [dismissedMessage, setDismissedMessage] = useState<string | null>(null);
  const {announcement_bar}=usePlatformSettings();
  const message=typeof announcement_bar==="string"?announcement_bar:"";
  if (dismissedMessage===message||!message.trim()) return null;

  return (
    <div className="relative flex items-center justify-center gap-2 bg-[var(--color-primary)] px-10 py-2 text-center text-sm font-medium text-[var(--color-on-primary)]">
      <span>{message}</span>
      <Link to="/register" className="whitespace-nowrap font-bold underline underline-offset-2">
        Start free
      </Link>
      <button
        onClick={() => setDismissedMessage(message)}
        aria-label="Dismiss announcement"
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 opacity-70 hover:opacity-100"
      >
        <X size={16} />
      </button>
    </div>
  );
}
