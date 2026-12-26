"use client";

import { useState } from "react";
import { api } from "./shared/api";
import type { Gym } from "./shared/types";

type Slot = "logo" | "banner" | "ambience";
type UploadTicket = {
  uploadId: string;
  url: string;
  headers: Record<string, string>;
};

function uploadToStorage(
  ticket: UploadTicket,
  file: File,
  progress: (value: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", ticket.url);
    xhr.timeout = 120000;
    for (const [name, value] of Object.entries(ticket.headers))
      xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable)
        progress(Math.round((100 * event.loaded) / event.total));
    };
    xhr.onload = () => {
      if ((xhr.status >= 200 && xhr.status < 300) || xhr.status === 412)
        resolve();
      else
        reject(
          new Error("Storage rejected the image. Try uploading it again."),
        );
    };
    xhr.onerror = xhr.ontimeout = () =>
      reject(new Error("Could not send the image to storage. Try again."));
    xhr.send(file);
  });
}

const imageTypes = "image/jpeg,image/png,image/webp";
const imageLimit = 10 * 1024 * 1024;

export default function GymImages({
  gym,
  reload,
}: {
  gym: Gym;
  reload: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const path = `/gyms/${gym._id}/photo`;
  const ambience = gym.ambiencePhotos || [];

  async function upload(slot: Slot, files: File[]) {
    if (!files.length || busy) return;
    setError("");
    setStatus("");
    if (
      files.some(
        (file) =>
          !imageTypes.split(",").includes(file.type) ||
          !file.size ||
          file.size > imageLimit,
      )
    ) {
      setError("Choose JPG, PNG, or WebP images up to 10 MB each.");
      return;
    }
    if (slot === "ambience" && ambience.length + files.length > 20) {
      setError("The gallery can hold up to 20 new ambience photos.");
      return;
    }
    let saved = 0;
    setBusy(true);
    try {
      for (const file of files) {
        const item = `${saved + 1} of ${files.length}`;
        setStatus(`Preparing image ${item}…`);
        const ticket = await api<UploadTicket>(path, "POST", {
          slot,
          mimeType: file.type,
          sizeBytes: file.size,
        });
        await uploadToStorage(ticket, file, (percent) => {
          setStatus(`Uploading image ${item} · ${percent}%`);
        });
        setStatus(`Verifying image ${item}…`);
        await api(path + "/confirm", "POST", { uploadId: ticket.uploadId });
        saved++;
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      try {
        if (saved) await reload();
      } finally {
        setStatus(
          saved ? `${saved} image${saved === 1 ? "" : "s"} published.` : "",
        );
        setBusy(false);
      }
    }
  }

  async function remove(url: string) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await api(path + "/ambience", "DELETE", { url });
      await reload();
      setStatus("Ambience photo removed from your profile.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function picker(slot: Slot, label: string) {
    return (
      <label className="field">
        {label}
        <input
          type="file"
          accept={imageTypes}
          multiple={slot === "ambience"}
          disabled={busy}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            void upload(slot, files);
          }}
        />
      </label>
    );
  }

  return (
    <section className="foot">
      <h2>Gym profile images</h2>
      <p className="muted">JPG, PNG, or WebP. Up to 10 MB per image.</p>
      <div className="grid2">
        <section>
          {gym.logoUrl && (
            <img
              className="gymImageLogo"
              src={gym.logoUrl}
              alt="Current gym logo"
            />
          )}
          {picker("logo", "Profile logo")}
        </section>
        <section>
          <img
            className="gymImageBanner"
            src={gym.bannerUrl || gym.photos[0] || "/photos/club.jpg"}
            alt="Current gym banner"
          />
          {picker("banner", "Banner image")}
        </section>
      </div>
      <div className="foot">
        {picker("ambience", "Ambience photos")}
        <p className="muted">{ambience.length} of 20 ambience uploads used</p>
        <div className="ambienceEditor">
          {ambience.map((url, index) => (
            <figure key={url}>
              <img src={url} alt={`Ambience photo ${index + 1}`} />
              <button
                type="button"
                className="textbtn"
                disabled={busy}
                onClick={() => void remove(url)}
              >
                Remove photo {index + 1}
              </button>
            </figure>
          ))}
        </div>
      </div>
      {status && <p role="status">{status}</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
