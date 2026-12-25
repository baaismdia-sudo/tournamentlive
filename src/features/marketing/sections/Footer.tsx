import {usePlatformSettings} from "../../../contexts/PlatformSettingsContext";
import {marketingContent} from "../hooks/siteContent";
import { Link } from "react-router-dom";
import { Instagram, Mail, Phone, MessageCircle } from "lucide-react";
import { NewsletterForm } from "../components/NewsletterForm";
import { usePlatformContact } from "../hooks/usePlatformContact";
import { BrandLogo } from "../../../components/brand/BrandLogo";

const COLUMNS = [
  { title: "Product", links: [{ label: "Features", to: "/features" }, { label: "Pricing", to: "/pricing" }] },
  { title: "Company", links: [{ label: "Templates", to: "/templates" }, { label: "Blog", to: "/blog" }] },
  { title: "Support", links: [{ label: "Help & contact", to: "/contact" }, { label: "Sports we support", to: "/sports" }] },
];

export function Footer() {
  const contact=usePlatformContact();
  const content=marketingContent(usePlatformSettings().marketing_content);
  return (
    <footer className="overflow-hidden bg-[#0A0F1D] px-4 pt-16 text-white/70 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <BrandLogo height={34} tone="onDark" />
            <p className="mt-3 text-sm leading-relaxed text-white/60">
              {content.footer}
            </p>
            <a href={"mailto:"+contact.email} className="mt-4 flex items-center gap-2 break-all text-sm text-white/70 hover:text-white"><Mail size={15} className="shrink-0"/> {contact.email}</a>
            <a href={"tel:"+contact.phone.replace(/[^+\d]/g,"")} className="mt-2 flex items-center gap-2 text-sm text-white/70 hover:text-white"><Phone size={15}/> {contact.phone}</a>
            <div className="mt-5 flex gap-3">
              <a href={"https://wa.me/"+contact.whatsapp.replace(/\D/g,"")} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="grid h-10 w-10 place-items-center rounded-full border border-white/15 text-white/70 hover:border-[#00E575] hover:text-[#00E575]"><MessageCircle size={17}/></a>
              {contact.instagram&&<a href={contact.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="grid h-10 w-10 place-items-center rounded-full border border-white/15 text-white/70 hover:border-pink-400 hover:text-pink-400"><Instagram size={17}/></a>}
            </div>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="text-sm font-semibold text-white">{col.title}</p>
              <ul className="mt-3 space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.to}>
                    <Link to={link.to} className="text-sm text-white/60 hover:text-white">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {content.newsletter&&<div>
            <p className="text-sm font-semibold text-white">Subscribe</p>
            <p className="mt-3 text-sm text-white/60">Get the latest tournament tech updates &amp; features.</p>
            <div className="mt-4 [&_input]:!bg-white/5 [&_input]:!border-white/15 [&_input]:!text-[var(--color-on-primary)] [&_input]:placeholder:!text-white/40 [&_button]:!bg-[var(--color-primary)] [&_button]:!text-[#0A0F1D]">
              <NewsletterForm />
            </div>
          </div>}
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/10 py-6 sm:flex-row">
          <p className="text-xs text-white/50">© {new Date().getFullYear()} Scorio. All rights reserved.</p>
          <div className="flex gap-5 text-xs text-white/50">
            <Link to="/privacy" className="hover:text-white">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-white">Terms of Service</Link>
            <Link to="/refund-policy" className="hover:text-white">Refund Policy</Link>
          </div>
        </div>
      </div>


{/* Oversized tonal wordmark using the official Scorio brand asset. */}
<div className="-mb-6 flex justify-center sm:-mb-10">
  <img
    src="/brand/scorio-horizontal-white.svg"
    alt=""
    aria-hidden="true"
    className="h-auto w-[90vw] select-none opacity-[0.10] sm:w-[75vw]"
  />
</div>
      </footer>
  );
}
