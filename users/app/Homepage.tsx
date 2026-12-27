"use client";
import Link from "next/link";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, MapPin, Dumbbell, ScanQrCode, Menu, X } from "lucide-react";
import { hasSession } from "./shared/api";
import "./homepage.css";

const steps = [
  {
    title: "Find your gym",
    icon: MapPin,
    photo: "club",
    copy: "Explore the gym directory and compare locations and amenities.",
  },
  {
    title: "Train your way",
    icon: Dumbbell,
    photo: "strength",
    copy: "Build a personal workout plan or follow one assigned by your gym.",
  },
  {
    title: "Build your streak",
    icon: ScanQrCode,
    photo: "training-floor",
    copy: "Scan a QR code to check in, then see your visits in your calendar.",
  },
];

function Wordmark() {
  return (
    <span className="home-word">
      <i aria-hidden="true">
        <b />
        <b />
        <b />
      </i>
      Streakbar
    </span>
  );
}
function Start() {
  return (
    <Link className="home-start" href="/today?auth=signup">
      Get started <ArrowUpRight aria-hidden="true" size={18} />
    </Link>
  );
}

function HomeNav() {
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 601px)");
    const close = () => setOpen(false);
    function outside(event: Event) {
      if (!header.current?.contains(event.target as Node)) close();
    }
    desktop.addEventListener("change", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      desktop.removeEventListener("change", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  return (
    <header className="home-nav" ref={header} onKeyDown={(event) => {
      if (open && event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    }}>
      <Wordmark />
      <nav aria-label="Portal access">
        <Start />
        <button
          type="button"
          className="home-menu-toggle"
          ref={toggle}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="home-links"
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
        <div id="home-links" className="home-links" data-open={open}>
          <a className="home-gym-link" href={process.env.NEXT_PUBLIC_GYM_URL || "http://localhost:3001"}>Gym Portal</a>
          <Link href="/today?auth=signin">Sign in</Link>
        </div>
      </nav>
    </header>
  );
}

export default function Homepage({ workspaceUrl }: { workspaceUrl: string }) {
  const router = useRouter();
  useEffect(() => {
    if (hasSession()) router.replace(workspaceUrl);
  }, [router, workspaceUrl]);

  return (
    <div className="marketing" id="top">
      <HomeNav />
      <main>
        <section className="home-hero">
          <div className="home-pitch">
            <h1>
              Show up.
              <br />
              Train.
              <br />
              Keep your
              <br />
              streak.
            </h1>
            <p>
              Streakbar helps you find a gym, plan your workouts, and track
              every visit.
            </p>
            <Start />
          </div>
          <figure className="home-demo">
            <div className="home-phone">
              <img
                src="/today-preview.webp"
                width="393"
                height="778"
                alt="Today’s dashboard showing the current visit streak, Scan QR action, and workout checklist."
              />
            </div>
            <figcaption>
              Member space <span>/</span> Today
            </figcaption>
          </figure>
        </section>
        <section className="home-how" id="how-it-works">
          <h2>How it works</h2>
          <div className="home-steps">
            {steps.map(({ title, icon: Icon, photo, copy }) => (
              <article key={title}>
                <div
                  className="step-photo"
                  style={{ backgroundImage: `url(/photos/${photo}.jpg)` }}
                >
                  <Icon aria-hidden="true" />
                </div>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="home-close">
          <h2>Your next visit starts here.</h2>
          <Start />
        </section>
      </main>
      <footer className="home-footer">
        <div className="footer-main">
          <Wordmark />
          <nav aria-label="Footer navigation">
            <a href="#how-it-works">How it works</a>
            <Link href="/today?auth=signin">Sign in</Link>
            <Link href="/today?auth=signup">Create an account</Link>
          </nav>
        </div>
        <div className="footer-base">
          <small>? {new Date().getUTCFullYear()} Streakbar</small>
          <a href="#top">Back to top <span aria-hidden="true">?</span></a>
        </div>
      </footer>
    </div>
  );
}
