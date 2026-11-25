import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { moreWaiting, reading, shelves, wantToRead, type Book } from "../data";
import { SectionHead } from "./bits";

type Status = "reading" | "finished" | "next";
type Item = Book & { shelf: string; status: Status };

const TABS = ["All", ...shelves.map((s) => s.name), "Up next"] as const;

// designed fallback covers, in the site palette
const TONES = [
  { bg: "var(--emerald)", fg: "var(--bg)" },
  { bg: "var(--spark)", fg: "var(--bg)" },
  { bg: "var(--paper)", fg: "var(--ink)" },
  { bg: "var(--ink)", fg: "var(--bg)" },
];
const tone = (title: string) => TONES[[...title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length];

function Cover({ book, ribbon }: { book: Item; ribbon: boolean }) {
  const [failed, setFailed] = useState(!book.isbn && !book.coverId);
  const src = book.coverId ? `https://covers.openlibrary.org/b/id/${book.coverId}-L.jpg` : `https://covers.openlibrary.org/b/isbn/${book.isbn}-L.jpg?default=false`;
  const t = tone(book.title);
  return (
    <>
      {ribbon && <span aria-hidden className="absolute right-3 top-[-2px] z-10 h-14 w-[18px] bg-spark [clip-path:polygon(0_0,100%_0,100%_100%,50%_78%,0_100%)]" />}
      <div className="absolute inset-0 flex flex-col justify-between p-4" style={{ background: t.bg, color: t.fg }}>
        <span className="label !text-[9px] opacity-80">{book.shelf}</span>
        <span className="font-serif text-[1.65rem] leading-[1.02]">{book.title}</span>
        <span className="label !text-[9px] opacity-80">{book.author ?? ""}</span>
      </div>
      {!failed && (
        <img alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover"
          src={src} onError={() => setFailed(true)} />
      )}
    </>
  );
}

/** Madame peeks in from the side, holding the selected book. */
function Peek({ book, visible }: { book: Item; visible: boolean }) {
  const t = tone(book.title);
  const short = book.title.length > 16 ? book.title.slice(0, 15) + "…" : book.title;
  return (
    <div aria-hidden className="pointer-events-none absolute bottom-0 left-0 z-[140] w-[150px] transition-transform duration-700 [transition-timing-function:cubic-bezier(.2,.8,.2,1)] sm:w-[190px]"
      style={{ transform: visible ? "translateX(-18%) rotate(4deg)" : "translateX(-110%) rotate(-6deg)" }}>
      <svg viewBox="0 0 200 230" className="w-full">
        <path d="M30 230 C34 182 64 168 100 168 C136 168 166 182 170 230Z" fill="#e8dccb" />
        <path d="M46 104 C42 50 70 24 100 24 C130 24 158 50 154 104 C156 134 162 160 176 186 L24 186 C38 160 44 134 46 104Z" fill="#1e1a19" />
        <path d="M60 100 C60 66 78 52 100 52 C122 52 140 66 140 100 C140 136 124 156 100 156 C76 156 60 136 60 100Z" fill="#c58c67" />
        <path d="M68 88 Q78 82 92 86" stroke="#2a1812" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <path d="M108 86 Q122 82 132 88" stroke="#2a1812" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <circle cx="84" cy="101" r="4.5" fill="#2b170f" /><circle cx="120" cy="101" r="4.5" fill="#2b170f" />
        <circle cx="85.5" cy="99.5" r="1.3" fill="#fff" /><circle cx="121.5" cy="99.5" r="1.3" fill="#fff" />
        <rect x="68" y="90" width="32" height="24" rx="8" fill="#fff" fillOpacity=".06" stroke="#4a2b1b" strokeWidth="3.5" />
        <rect x="104" y="90" width="32" height="24" rx="8" fill="#fff" fillOpacity=".06" stroke="#4a2b1b" strokeWidth="3.5" />
        <path d="M100 100 Q102 97 104 100" stroke="#4a2b1b" strokeWidth="3" fill="none" />
        <path d="M90 130 Q100 138 110 130" stroke="#7a3b30" strokeWidth="3" fill="#9a4a3e" strokeLinecap="round" />
        <path d="M42 112 C36 52 66 16 100 16 C134 16 164 52 158 112" fill="none" stroke="#161414" strokeWidth="10" strokeLinecap="round" />
        <rect x="30" y="92" width="26" height="46" rx="12" fill="#1b1918" /><rect x="144" y="92" width="26" height="46" rx="12" fill="#1b1918" />
        {/* the selected book, held up */}
        <g transform="rotate(-8 132 196)">
          <rect x="96" y="160" width="74" height="70" rx="3" style={{ fill: t.bg }} stroke="rgba(0,0,0,.25)" />
          <rect x="96" y="160" width="6" height="70" fill="rgba(0,0,0,.2)" />
          <text x="108" y="182" fontFamily="Instrument Serif, serif" fontSize="10" style={{ fill: t.fg }}>{short}</text>
        </g>
        <circle cx="104" cy="214" r="9" fill="#c58c67" /><circle cx="168" cy="200" r="9" fill="#c58c67" />
      </svg>
    </div>
  );
}

export function Library() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("All");
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  const [wide, setWide] = useState(() => window.innerWidth >= 760);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const wheelLock = useRef(0);

  const items: Item[] = useMemo(() => {
    const finished = shelves.flatMap((s) => s.books.map((b) => ({ ...b, shelf: s.name, status: "finished" as Status })));
    if (tab === "Up next") return wantToRead.map((b) => ({ ...b, shelf: "Up next", status: "next" as Status }));
    const now: Item = { ...reading, shelf: "Reading now", status: "reading" };
    if (tab === "All") return [now, ...finished];
    return finished.filter((b) => b.shelf === tab);
  }, [tab]);

  useEffect(() => setActive(0), [tab]);
  useEffect(() => {
    const on = () => setWide(window.innerWidth >= 760);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  useEffect(() => {
    const el = stage.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const go = (i: number) => setActive(Math.max(0, Math.min(items.length - 1, i)));
  const book = items[active];
  const step = wide ? 150 : 96;

  const onUp = (e: RPointerEvent) => {
    if (drag.current === null) return;
    const d = e.clientX - drag.current; drag.current = null;
    if (Math.abs(d) > 40) go(active + (d < 0 ? 1 : -1));
  };

  return (
    <section id="library" className="relative scroll-mt-16 px-4 py-24 sm:px-8 md:py-32 md:pt-[34vh]">
      <div className="mx-auto max-w-[1400px]">
        <SectionHead file="005" id="library" title="The" italic="library.">
          Non-fiction only — real, technical, Islamic, psychology. No novels, no romance.
        </SectionHead>

        {/* shelf tabs */}
        <div className="reveal flex flex-wrap gap-2" role="tablist" aria-label="Shelves">
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`label rounded-full border px-3.5 py-2 transition-colors ${tab === t ? "border-emerald bg-emerald text-bg" : "border-line hover:border-emerald"}`}>
              {t}
            </button>
          ))}
        </div>

        {/* cover carousel */}
        <div ref={stage} tabIndex={0} aria-roledescription="carousel" aria-label={`${tab} books. Use left and right arrow keys.`}
          onKeyDown={(e) => { if (e.key === "ArrowRight") { e.preventDefault(); go(active + 1); } if (e.key === "ArrowLeft") { e.preventDefault(); go(active - 1); } }}
          onPointerDown={(e) => (drag.current = e.clientX)} onPointerUp={onUp} onPointerLeave={() => (drag.current = null)}
          onWheel={(e) => { if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; const now = performance.now(); if (now - wheelLock.current < 280) return; wheelLock.current = now; go(active + (e.deltaX > 0 ? 1 : -1)); }}
          className="reveal relative mt-8 h-[340px] touch-pan-y select-none overflow-hidden outline-none [perspective:1400px] focus-visible:ring-2 focus-visible:ring-spark sm:h-[400px]">
          {items.map((b, i) => {
            const off = i - active, a = Math.abs(off);
            const x = off * step + (off ? Math.sign(off) * (wide ? 70 : 40) : 0);
            return (
              <button key={tab + b.title} onClick={() => go(i)} tabIndex={-1} aria-label={b.title}
                className="absolute left-1/2 top-8 h-[240px] w-[160px] -ml-[80px] overflow-hidden rounded-[4px] shadow-[0_24px_44px_-18px_rgba(0,0,0,.7)] transition-[transform,opacity] duration-700 [transition-timing-function:cubic-bezier(.2,.8,.2,1)] sm:h-[285px] sm:w-[190px] sm:-ml-[95px]"
                style={{ transform: `translateX(${x}px) translateZ(${off ? -a * 30 : 90}px) rotateY(${off ? -Math.sign(off) * 42 : 0}deg) rotateX(${off ? 0 : 4}deg) scale(${off ? 0.8 : 1.14})`, zIndex: 100 - a, opacity: a > 5 ? 0 : 1 - a * 0.1 }}>
                <Cover book={b} ribbon={b.status === "reading"} />
              </button>
            );
          })}
          <div className="pointer-events-none absolute inset-x-0 top-1/2 z-[150] flex -translate-y-1/2 justify-between px-1">
            <button aria-label="Previous book" onClick={() => go(active - 1)} disabled={active === 0}
              className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-line bg-bg transition-opacity disabled:opacity-30">←</button>
            <button aria-label="Next book" onClick={() => go(active + 1)} disabled={active === items.length - 1}
              className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-line bg-bg transition-opacity disabled:opacity-30">→</button>
          </div>
          {book && <Peek key={book.title} book={book} visible={inView} />}
        </div>

        {/* selected book */}
        <div className="min-h-[96px] text-center" aria-live="polite">
          {book && (
            <>
              <p className="font-serif text-[clamp(1.8rem,3.5vw,2.6rem)] leading-tight">{book.title}</p>
              <p className="label mt-2 text-muted">
                {book.author ? `${book.author} · ` : ""}
                {book.status === "reading" ? <span className="text-spark">📖 Reading now</span> : book.status === "next" ? "Up next" : `Finished · ${book.shelf}`}
              </p>
              {book.note && <p className="mx-auto mt-3 max-w-md font-serif text-xl italic text-emerald-ink">“{book.note}”</p>}
              {tab === "Up next" && <p className="label mt-2 text-muted">+ {moreWaiting} more waiting</p>}
            </>
          )}
        </div>

        {/* bookshelf of spines */}
        <div className="mt-6 flex items-end justify-start gap-1 overflow-x-auto px-1 pt-6 sm:justify-center">
          {items.map((b, i) => {
            const t = tone(b.title), on = i === active;
            return (
              <button key={tab + b.title + "-spine"} onClick={() => go(i)} aria-label={`Show ${b.title}`} aria-current={on}
                className={`flex shrink-0 items-start justify-center rounded-t-[3px] px-1 pt-2 transition-transform duration-500 [transition-timing-function:cubic-bezier(.2,.8,.2,1)] hover:-translate-y-2 ${on ? "-translate-y-4 ring-2 ring-spark" : ""}`}
                style={{ background: t.bg, color: t.fg, height: 120 + ((b.title.length * 7) % 50), width: 26 + Math.min(14, b.title.length / 2) }}>
                <span className="font-serif text-[12px] leading-none [writing-mode:vertical-rl] rotate-180 max-h-[90%] overflow-hidden">{b.title.replace(/’/g, "'")}</span>
              </button>
            );
          })}
        </div>
        <div className="h-[6px] rounded-sm bg-ink" />
      </div>
    </section>
  );
}
