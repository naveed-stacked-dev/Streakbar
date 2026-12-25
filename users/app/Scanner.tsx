"use client";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera } from "lucide-react";
import { api } from "./shared/api";
import { Modal, Form, Field } from "./shared/UI";
import type { Visit, Action } from "./shared/types";
function parse(s: string) {
  try {
    return new URL(s).searchParams.get("scan") || s;
  } catch {
    return s.trim();
  }
}
export default function Scanner({
  initial,
  close,
  act,
}: {
  initial: string;
  close: () => void;
  act: Action;
}) {
  const [code, set] = useState(initial),
    [camera, start] = useState(false),
    [error, err] = useState(""),
    [success, ok] = useState(""),
    video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!camera) return;
    let stopped = false,
      stream: MediaStream | undefined,
      timer = 0;
    async function read() {
      try {
        if (!navigator.mediaDevices)
          throw Error("Camera needs HTTPS or localhost.");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const c = document.createElement("canvas"),
          ctx = c.getContext("2d", { willReadFrequently: true })!;
        const frame = () => {
          if (stopped) return;
          if (v.readyState >= 2) {
            c.width = 480;
            c.height = Math.round((480 * v.videoHeight) / v.videoWidth);
            ctx.drawImage(v, 0, 0, c.width, c.height);
            const d = ctx.getImageData(0, 0, c.width, c.height),
              qr = jsQR(d.data, d.width, d.height);
            if (qr) {
              set(parse(qr.data));
              start(false);
              return;
            }
          }
          timer = window.setTimeout(frame, 170);
        };
        frame();
      } catch {
        if (!stopped) {
          err(
            "Camera unavailable. Allow camera access, paste a QR link, or ask reception for manual check-in.",
          );
          start(false);
        }
      }
    }
    read();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [camera]);
  return (
    <Modal title={success ? "Checked in" : "Check in"} close={close}>
      {success ? (
        <>
          <p>{success}</p>
          <button className="primary foot" onClick={close}>
            Done
          </button>
        </>
      ) : (
        <>
          <p className="muted">
            Scan your reception or personal location QR, then confirm your
            visit.
          </p>
          {camera ? (
            <video muted playsInline ref={video} className="scanvideo" />
          ) : (
            <button
              className="secondary foot"
              onClick={() => {
                err("");
                start(true);
              }}
            >
              <Camera size={17} />
              Open camera
            </button>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <Form
            label="Confirm check-in"
            submit={async (f) => {
              let label = "";
              try {
                const v = await api<Visit>("/scan", "POST", {
                  code: parse(String(f.get("code"))),
                });
                label =
                  (v.kind === "personal"
                    ? "Personal check-in"
                    : "Gym check-in") +
                  " · " +
                  v.name +
                  " · " +
                  new Date(v.at).toLocaleTimeString("en-GB", {
                    timeZone: v.zone,
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                ok(label);
                await act(async () => true, label);
              } catch (e) {
                err((e as Error).message);
              }
            }}
          >
            <Field
              key={code}
              name="code"
              label="Scanned code or QR link"
              value={code}
            />
          </Form>
        </>
      )}
    </Modal>
  );
}
