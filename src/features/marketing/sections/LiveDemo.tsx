import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Monitor, Tablet, Smartphone, Globe2, RefreshCw } from "lucide-react";
import { Button } from "../components/Button";

import { useMarketingDemo, useResolvedDemoPreview } from "../hooks/marketingDemo";
const DEVICES = [
  { id: "desktop", label: "Desktop", width: 1120, height: 620, icon: Monitor },
  { id: "tablet", label: "Tablet", width: 768, height: 700, icon: Tablet },
  { id: "mobile", label: "Mobile", width: 390, height: 640, icon: Smartphone },
] as const;
type Device = typeof DEVICES[number]["id"];

export function LiveDemo() {
  const demo=useMarketingDemo();
  const preview=useResolvedDemoPreview(demo);
  const DEMO_URL=preview.url;
  const [device, setDevice] = useState<Device>(() => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches ? "mobile" : "desktop");
  const [availableWidth, setAvailableWidth] = useState(0);
  const [version, setVersion] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const active = DEVICES.find(d => d.id === device)!;
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => setAvailableWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [preview.embed,preview.pending]);
  const renderedWidth = Math.min(availableWidth || active.width, active.width);
  const scale = renderedWidth / active.width;
  return (
    <section id="demo" aria-labelledby="scorio-demo-title" className="border-y border-[var(--color-border)] bg-[var(--color-background)] px-4 py-12 sm:px-6 sm:py-20">
      <div className="mx-auto max-w-[1312px]">
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="scorio-demo-title" className="font-display text-3xl font-bold tracking-tight text-[var(--color-heading)] sm:text-4xl">See it before you build it.</h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)] sm:text-base">Explore a real Scorio demo tournament website. Browse fixtures, results, teams and standings, and see how it looks on different screen sizes.</p>
        </div>
        {preview.pending?<p role="status" className="my-8 text-center text-sm text-[var(--color-muted)]">Loading tournament preview…</p>:preview.embed&&<><div className="mt-6 flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Preview screen size">
          {DEVICES.map(({id,label,icon:Icon}) => (
            <button type="button" key={id} aria-pressed={device===id} onClick={() => setDevice(id)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors sm:px-4 sm:text-sm ${device===id?"border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-on-primary)]":"border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-heading)]"}`}>
              <Icon size={17} aria-hidden="true"/>{label}
            </button>
          ))}
        </div>
        <div ref={stage} className="mx-auto mt-6 w-full max-w-[1120px] min-w-0">
          <div style={{width:renderedWidth,maxWidth:"100%"}} className="mx-auto overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-lg transition-[width] duration-200">
            <div className="flex min-w-0 items-center gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface-secondary)] px-3 py-2.5 sm:px-4">
              <div aria-hidden="true" className="hidden shrink-0 gap-1.5 sm:flex"><span className="h-2 w-2 rounded-full bg-red-400"/><span className="h-2 w-2 rounded-full bg-amber-400"/><span className="h-2 w-2 rounded-full bg-green-400"/></div>
              <div className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs text-[var(--color-muted)]"><Globe2 size={14} className="shrink-0" aria-hidden="true"/><span className="truncate">{preview.label} · Tournament demo</span></div>
              <button type="button" onClick={()=>setVersion(v=>v+1)} aria-label="Reload tournament preview" title="Reload preview" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-border)]"><RefreshCw size={16}/></button>
              <a href={DEMO_URL} target="_blank" rel="noopener noreferrer" aria-label="Open tournament preview in new tab" title="Open full website" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-border)]"><ArrowUpRight size={18}/></a>
            </div>
            <div style={{height: active.height * scale}} className="relative overflow-hidden bg-[var(--color-surface)]">
              <iframe key={DEMO_URL+version} src={DEMO_URL} title="Interactive tournament website demo" loading="lazy" style={{width:active.width,height:active.height,transform:`scale(${scale})`,transformOrigin:"top left"}} className="absolute left-0 top-0 block max-w-none border-0"/>
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-xs text-[var(--color-muted)]"><span>Scroll or tap inside the preview to explore. </span></div></>}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {!preview.pending&&<a href={DEMO_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-5 py-3 text-sm font-semibold text-[var(--color-on-primary)] hover:bg-[var(--color-primary-hover)]">Open full demo <ArrowUpRight size={17}/></a>}
          <Button to="/pricing" variant="ghost" size="md">Explore rental plans</Button>
        </div>
      </div>
    </section>
  );
}
