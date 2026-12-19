"use client";

import { useEffect, useRef, useState } from "react";

import { ABOUT, OFFER } from "./content";

type Tab = "about" | "services";

/** About | Services in the top bar. Hover only brightens a name; a click opens its
    black glass panel. Both panels share one box, so they are always the same size. */
export function Menu({ shown }: { shown: boolean }) {
  const [tab, setTab] = useState<Tab | null>(null);
  const [view, setView] = useState<Tab>("about"); // stays put while the panel fades out
  const [open, setOpen] = useState(-1); // service opened by a tap; a mouse uses hover
  const pointer = useRef("mouse");
  const bar = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // scrolled back above slide 3: the bar is gone, so is its panel
  useEffect(() => {
    if (!shown) setTab(null);
  }, [shown]);
  useEffect(() => setOpen(-1), [tab]);

  useEffect(() => {
    if (!tab) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!bar.current?.contains(t) && !panel.current?.contains(t)) setTab(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      bar.current?.querySelector<HTMLButtonElement>(`[aria-controls="panel-${tab}"]`)?.focus();
      setTab(null);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [tab]);

  const link = (id: Tab, label: string) => (
    <button
      type="button"
      aria-expanded={tab === id}
      aria-controls={`panel-${id}`}
      onClick={() => {
        setView(id);
        setTab((t) => (t === id ? null : id));
      }}
    >
      {label}
    </button>
  );

  return (
    <>
      <nav ref={bar} className="menu" aria-label="Main">
        {link("about", "About")}
        <i aria-hidden="true" />
        {link("services", "Services")}
      </nav>

      <div ref={panel} className="glass" data-open={tab !== null} data-tab={view} data-lenis-prevent>
        <section id="panel-about" className="glass-page about" aria-label="About" inert={tab !== "about"}>
          <h2>{ABOUT.title}</h2>
          <p>{ABOUT.body}</p>
          <p className="tagline">{ABOUT.tagline}</p>
        </section>

        <section id="panel-services" className="glass-page" aria-label="Services" inert={tab !== "services"}>
          <ul className="offer" data-some-open={open >= 0}>
            {OFFER.map((s, i) => (
              <li key={s.name}>
                <button
                  type="button"
                  className="offer-item"
                  data-open={open === i}
                  aria-expanded={open === i}
                  onPointerDown={(e) => void (pointer.current = e.pointerType)}
                  onPointerEnter={(e) => {
                    // a mouse shows services by hover; never leave a tapped one open beside it
                    if (e.pointerType === "mouse" && !matchMedia("(max-width: 720px)").matches) setOpen(-1);
                  }}
                  onClick={() => {
                    // a narrow window lists services in one column with no hover, so a click opens them there too
                    if (pointer.current !== "mouse" || matchMedia("(max-width: 720px)").matches) setOpen((o) => (o === i ? -1 : i));
                  }}
                >
                  {/* both layers fill the same cell, so the cell always has room for the description */}
                  <span className="offer-name">{s.name}</span>
                  <span className="offer-detail">
                    <span className="offer-small">{s.name}</span>
                    <span className="offer-text">{s.text}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
