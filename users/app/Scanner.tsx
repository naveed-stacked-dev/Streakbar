"use client";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera } from "lucide-react";
import { api } from "./shared/api";
import { Modal, Form } from "./shared/UI";
import type { Visit, Action } from "./shared/types";
function parse(s: string) {
  try {
    return new URL(s).searchParams.get("scan") || s;
  } catch {
    return s.trim();
  }
}
export default function Scanner({
  close,
  act,
}: {
  close: () => void;
  act: Action;
}) {
  const [code, set] = useState(""),
    [camera, start] = useState(true),
    [error, err] = useState(""),
    [success, ok] = useState(""),
    fix = useRef<GeolocationPosition | null>(null),
    [progress, report] = useState("Requesting your location…"),
    video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!camera) return;
    let stopped = false,
      stream: MediaStream | undefined,
      timer = 0;
    async function read() {
      try {
        report("Requesting your location…");
        const position = await new Promise<GeolocationPosition>(
          (resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              enableHighAccuracy: true,
              timeout: 15000,
              maximumAge: 0,
            }),
        );
        if (stopped) return;
        if (position.coords.accuracy > 100)
          throw Error(
            "Location accuracy exceeds 100 metres. Enable precise location and retry.",
          );
        fix.current = position;
        report("Opening camera…");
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
        report("Point the camera at your QR code.");
        const c = document.createElement("canvas"),
          ctx = c.getContext("2d", { willReadFrequently: true })!;
        const frame = () => {
          if (stopped) return;
          if (Date.now() - position.timestamp > 60000) {
            err("Location expired. Scan again.");
            start(false);
            return;
          }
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
      } catch (e) {
        if (!stopped) {
          err(
            (e as Error)?.message ||
              "Allow location and camera permissions, then retry.",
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
          {camera && <p role="status">{progress}</p>}
          {camera ? (
            <video muted playsInline ref={video} className="scanvideo" />
          ) : (
            <button
              className="secondary foot"
              onClick={() => {
                err("");
                set("");
                start(true);
              }}
            >
              <Camera size={17} />
              Scan again
            </button>
          )}
          <label className="field">
            Attendance code
            <input
              value={code}
              onChange={(e) => {
                start(false);
                set(e.target.value.trim());
              }}
            />
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {code && (
            <Form
              label="Confirm check-in"
              submit={async () => {
                let label = "";
                try {
                  fix.current = await new Promise<GeolocationPosition>(
                    (resolve, reject) =>
                      navigator.geolocation.getCurrentPosition(
                        resolve,
                        reject,
                        {
                          enableHighAccuracy: true,
                          timeout: 15000,
                          maximumAge: 0,
                        },
                      ),
                  );
                  const v = await api<Visit>("/scan", "POST", {
                    code,
                    fix: fix.current && {
                      latitude: fix.current.coords.latitude,
                      longitude: fix.current.coords.longitude,
                      accuracy: fix.current.coords.accuracy,
                      timestamp: fix.current.timestamp,
                    },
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
              <p>Confirm your visit at this location.</p>
            </Form>
          )}
        </>
      )}
    </Modal>
  );
}
