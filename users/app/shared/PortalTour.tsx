"use client";

import { useLayoutEffect, useRef } from "react";
import { ArrowRight, Check } from "lucide-react";
import "./portal-tour.css";

export type TourStep = {
  target: string;
  title: string;
  description: string;
  nav: boolean;
};

export function PortalTour({
  tourSteps,
  guide,
  index,
  change,
}: {
  tourSteps: TourStep[];
  guide: string;
  index: number;
  change: (index: number | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const step = tourSteps[index];
  const last = index === tourSteps.length - 1;

  useLayoutEffect(() => {
    const modal = dialog.current!;
    const previous = window.scrollY;
    const nav = document.querySelector(".navwrap");
    const scroll = nav?.scrollTop ?? 0;
    modal.showModal();
    return () => {
      modal.close();
      window.scrollTo({ top: previous, behavior: "instant" });
      if (nav) nav.scrollTop = scroll;
    };
  }, []);

  useLayoutEffect(() => {
    const button = document.querySelector<HTMLElement>(
      '[data-tour-id="' + step.target + '"]',
    );
    const box = card.current!;
    const highlight = ring.current!;
    const modal = dialog.current!;
    if (!button) {
      change(null);
      return;
    }
    function position() {
      const width = modal.clientWidth,
        height = modal.clientHeight;
      const rect = button!.getBoundingClientRect();
      const gap = 20,
        pad = 12;
      const right = rect.right + gap;
      const left = rect.left - gap - box.offsetWidth;
      const side = right + box.offsetWidth <= width - pad || left >= pad;
      const below = height - rect.bottom > rect.top;
      const available = side
        ? height - pad * 2
        : (below ? height - rect.bottom : rect.top) - gap - pad;
      box.style.maxHeight = Math.max(0, available) + "px";
      const x = side
        ? right + box.offsetWidth <= width - pad
          ? right
          : left
        : Math.max(
            pad,
            Math.min(
              width - box.offsetWidth - pad,
              rect.left + (rect.width - box.offsetWidth) / 2,
            ),
          );
      const y = side
        ? Math.max(
            pad,
            Math.min(
              height - pad - box.offsetHeight,
              rect.top + (rect.height - box.offsetHeight) / 2,
            ),
          )
        : below
          ? rect.bottom + gap
          : rect.top - box.offsetHeight - gap;
      Object.assign(highlight.style, {
        left: rect.left - 4 + "px",
        top: rect.top - 4 + "px",
        width: rect.width + 8 + "px",
        height: rect.height + 8 + "px",
      });
      Object.assign(box.style, { left: x + "px", top: y + "px" });
    }
    function reveal() {
      button!.scrollIntoView({
        block: "center",
        inline: "nearest",
        behavior: "instant",
      });
      position();
    }
    box.scrollTop = 0;
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(button);
    observer.observe(modal);
    observer.observe(box);
    window.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", position, true);
    };
  }, [step.target, change]);

  return (
    <dialog
      className="portal-tour"
      ref={dialog}
      aria-labelledby="tour-title"
      aria-describedby="tour-text"
      onCancel={() => change(null)}
    >
      <div className="tour-ring" ref={ring} />
      <div className="tour-card" ref={card}>
        <div aria-live="polite" aria-atomic="true">
          <div className="tour-progress">
            <span>{guide}</span>
            {index + 1} / {tourSteps.length}
          </div>
          <h2 id="tour-title">{step.title}</h2>
          <p id="tour-text">{step.description}</p>
        </div>
        <div className="tour-controls">
          <button onClick={() => change(null)}>Skip tour</button>
          {index > 0 && <button onClick={() => change(index - 1)}>Back</button>}
          <button
            className="tour-next"
            autoFocus
            onClick={() => change(last ? null : index + 1)}
          >
            {last ? (
              <>
                Finish <Check size={16} />
              </>
            ) : (
              <>
                Next <ArrowRight size={16} />
              </>
            )}
          </button>
        </div>
      </div>
    </dialog>
  );
}
