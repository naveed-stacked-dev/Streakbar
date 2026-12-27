"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, MapPin, Dumbbell, ScanQrCode } from "lucide-react";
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
    <a className="home-start" href="/today?auth=signup">
      Get started <ArrowUpRight aria-hidden="true" size={18} />
    </a>
  );
}

export default function Homepage({ workspaceUrl }: { workspaceUrl: string }) {
  const router = useRouter();
  useEffect(() => {
    if (hasSession()) router.replace(workspaceUrl);
  }, [router, workspaceUrl]);

  return (
    <div className="marketing" id="top">
      <header className="home-nav">
        <Wordmark />
        <nav aria-label="Portal access">
          <a className="home-gym-link" href={process.env.NEXT_PUBLIC_GYM_URL || "http://localhost:3001"}>Gym Portal</a>
          <a href="/today?auth=signin">Sign in</a>
          <Start />
        </nav>
      </header>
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
            <a href="/today?auth=signin">Sign in</a>
            <a href="/today?auth=signup">Create an account</a>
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
