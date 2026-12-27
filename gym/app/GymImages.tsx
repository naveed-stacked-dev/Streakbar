"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Pencil,
  Trash2,
} from "lucide-react";
import { Modal } from "./shared/UI";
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
  const [editing, edit] = useState<"banner" | "logo">();
  const gallery = useRef<HTMLInputElement>(null);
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
      if (slot !== "ambience") edit(undefined);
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

  async function remove(slot: Slot, url: string) {
    if (
      busy ||
      !window.confirm("Remove this " + labels[slot] + " from your gym profile?")
    )
      return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await api(path + "/" + slot, "DELETE", { url });
      await reload();
      edit(undefined);
      setStatus("Image removed from your profile.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function pencil(slot: "logo" | "banner") {
    return (
      <button
        type="button"
        className="gp-photo-pencil"
        aria-label={"Edit " + labels[slot]}
        title={"Edit " + labels[slot]}
        disabled={busy}
        onClick={() => {
          setStatus("");
          setError("");
          edit(slot);
        }}
      >
        <Pencil size={16} />
      </button>
    );
  }

  const notice = (
    <>
      {status && (
        <p role="status" className="gp-status-msg">
          <CheckCircle2 size={15} />
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="gp-alert-error">
          <AlertCircle size={15} />
          {error}
        </p>
      )}
    </>
  );

  return (
    <>
      <section
        className="card gp-card gp-account-profile"
        aria-label="Gym profile"
      >
        <div className="gp-banner-wrap">
          <img
            className="gp-account-banner"
            src={gym.bannerUrl || gym.photos?.[0] || "/photos/club.jpg"}
            alt={gym.name + " banner"}
          />
          {pencil("banner")}
        </div>
        <div className="gp-account-summary">
          <div className="gp-avatar-wrap">
            <div className="gp-account-avatar">
              {gym.logoUrl ? (
                <img src={gym.logoUrl} alt={gym.name + " profile image"} />
              ) : (
                <span aria-hidden="true">
                  {gym.name
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((word) => word[0])
                    .join("")
                    .toUpperCase()}
                </span>
              )}
            </div>
            {pencil("logo")}
          </div>
          <div>
            <p className="eyebrow">
              <i />
              Gym profile
            </p>
            <h2>{gym.name}</h2>
            <p className="gp-account-bio">
              {gym.bio?.trim() ||
                "Add a gym bio in Club details to introduce your gym."}
            </p>
          </div>
        </div>
      </section>

      {editing && (
        <Modal
          title={"Edit " + labels[editing]}
          close={() => {
            edit(undefined);
            setError("");
          }}
        >
          <PhotoEditor
            slot={editing}
            current={editing === "logo" ? gym.logoUrl : gym.bannerUrl}
            busy={busy}
            save={(file) => upload(editing, [file])}
            remove={(url) => remove(editing, url)}
          />
          {notice}
        </Modal>
      )}
      <section className="card gp-card gp-images-section">
        <div className="gp-gallery-heading">
          <div>
            <p className="eyebrow">
              <i />
              Ambience photos
            </p>
            <h2>Visual gallery</h2>
          </div>
          <span className="gp-badge gp-tabular">
            {ambience.length} / 20 used
          </span>
        </div>
        <input
          hidden
          type="file"
          ref={gallery}
          accept={imageTypes}
          multiple
          aria-label="Ambience photos"
          disabled={busy}
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = "";
            void upload("ambience", files);
          }}
        />
        <div className="ambienceEditor">
          {ambience.map((url, index) => (
            <figure key={url} className="gp-ambience-card">
              <img src={url} alt={`Ambience photo ${index + 1}`} />
              <button
                type="button"
                className="gp-ambience-remove"
                aria-label={`Remove photo ${index + 1}`}
                disabled={busy}
                onClick={() => void remove("ambience", url)}
              >
                <Trash2 size={14} /> Remove
              </button>
            </figure>
          ))}
        </div>
        <div className="gp-gallery-upload">
          <div>
            <b>Show members your space</b>
            <p className="gp-section-sub">JPG, PNG or WebP up to 10 MB each.</p>
          </div>
          <button
            type="button"
            className="primary gp-shadow-btn"
            disabled={busy || ambience.length >= 20}
            onClick={() => gallery.current?.click()}
          >
            <ImagePlus size={17} /> Add photos
          </button>
        </div>
        {!editing && notice}
      </section>
    </>
  );
}

const labels = {
  logo: "profile image",
  banner: "banner",
  ambience: "ambience photo",
};

function PhotoEditor({
  slot,
  current,
  busy,
  save,
  remove,
}: {
  slot: "logo" | "banner";
  current?: string;
  busy: boolean;
  save: (file: File) => Promise<void>;
  remove: (url: string) => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [crop, setCrop] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [processing, setProcessing] = useState(false);
  const locked = busy || processing;
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const src = preview || current;
  async function submit() {
    if (!src || locked) return;
    setProcessing(true);
    setError("");
    try {
      if (!crop && file) return await save(file);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = src;
      await img.decode();
      const ratio = slot === "logo" ? 1 : 4;
      const width =
        Math.min(img.naturalWidth, img.naturalHeight * ratio) / zoom;
      const height = width / ratio;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(
        ratio,
        Math.round(Math.min(width, slot === "logo" ? 800 : 2000) / ratio) *
          ratio,
      );
      canvas.height = canvas.width / ratio;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error();
      ctx.drawImage(
        img,
        ((img.naturalWidth - width) * x) / 100,
        ((img.naturalHeight - height) * y) / 100,
        width,
        height,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw Error();
      await save(new File([blob], slot + ".png", { type: blob.type }));
    } catch {
      setError(
        "Could not crop this image. Choose the original file from your device and try again.",
      );
    } finally {
      setProcessing(false);
    }
  }
  return (
    <div className="gp-photo-editor">
      {src && (
        <div className={"gp-photo-preview gp-preview-" + slot}>
          <img
            src={src}
            alt={labels[slot] + " preview"}
            style={{
              objectFit: crop || slot === "banner" ? "cover" : "contain",
              objectPosition: x + "% " + y + "%",
              transformOrigin: x + "% " + y + "%",
              transform: "scale(" + zoom + ")",
            }}
          />
        </div>
      )}
      <input
        hidden
        type="file"
        aria-label={"Choose " + labels[slot]}
        ref={input}
        accept={imageTypes}
        disabled={locked}
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = "";
          if (!chosen) return;
          if (
            !imageTypes.split(",").includes(chosen.type) ||
            !chosen.size ||
            chosen.size > imageLimit
          ) {
            setError("Choose a JPG, PNG or WebP file up to 10 MB.");
            return;
          }
          setFile(chosen);
          setError("");
          setCrop(false);
          setX(50);
          setY(50);
          setZoom(1);
        }}
      />
      {crop && (
        <fieldset disabled={locked} className="gp-crop-controls">
          <label>
            Zoom
            <input
              type="range"
              min="1"
              max="3"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(+e.target.value)}
            />
          </label>
          <label>
            Horizontal
            <input
              type="range"
              value={x}
              onChange={(e) => setX(+e.target.value)}
            />
          </label>
          <label>
            Vertical
            <input
              type="range"
              value={y}
              onChange={(e) => setY(+e.target.value)}
            />
          </label>
        </fieldset>
      )}
      <p className="gp-section-sub">JPG, PNG or WebP up to 10 MB.</p>
      <div className="gp-photo-actions">
        <button
          type="button"
          disabled={locked}
          className="secondary"
          onClick={() => input.current?.click()}
        >
          <ImagePlus size={16} />
          {src ? "Replace image" : "Upload image"}
        </button>
        {src && (
          <button
            type="button"
            disabled={locked}
            className="secondary"
            onClick={() => {
              setCrop(!crop);
              setZoom(1);
              setX(50);
              setY(50);
            }}
          >
            {crop ? "Reset crop" : "Crop"}
          </button>
        )}
        {current && !file && !crop && (
          <button
            type="button"
            className="secondary gp-photo-delete"
            disabled={locked}
            onClick={() => void remove(current)}
          >
            <Trash2 size={15} />
            Remove
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="gp-alert-error">
          {error}
        </p>
      )}
      {(file || crop) && (
        <button
          type="button"
          className="primary"
          disabled={locked}
          onClick={() => void submit()}
        >
          Save image
        </button>
      )}
    </div>
  );
}
