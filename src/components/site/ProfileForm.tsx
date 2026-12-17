"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { authClient } from "~/lib/auth-client";
import { BIO_MAX, PROFILE_LINKS } from "~/lib/maker-profile";

type Fields = {
  name: string;
  bio: string;
  website: string;
  x: string;
  github: string;
  linkedin: string;
};

/** Crops to the middle square and shrinks it to 256px. */
async function square(file: File) {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type) || file.size > 15_000_000)
    throw new Error("Choose a PNG, JPEG or WebP up to 15 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Cannot read that image.");
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    256,
    256,
  );
  bitmap.close();
  // Safari can’t write WebP and returns a PNG; the server converts it.
  return canvas.toDataURL("image/webp", 0.88);
}

export function ProfileForm({
  initial,
  image,
}: {
  initial: Fields;
  image: string | null;
}) {
  const router = useRouter();
  const { refetch } = authClient.useSession();
  const [fields, setFields] = useState(initial);
  const [photo, setPhoto] = useState<string | null | undefined>();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const shown = photo === undefined ? image : photo;
  const set = (key: keyof Fields, value: string) => {
    setSaved(false);
    setFields((all) => ({ ...all, [key]: value }));
  };

  async function choose(file?: File) {
    if (!file) return;
    setError("");
    setSaved(false);
    try {
      setPhoto(await square(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Cannot read that image.");
    } finally {
      if (picker.current) picker.current.value = "";
    }
  }

  async function save() {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const response = await fetch("/api/account/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, photo }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) throw new Error(result.error);
      setSaved(true);
      void refetch();
      router.refresh();
    } catch (e) {
      setError(
        (e instanceof Error && e.message) ||
          "Couldn’t save your profile. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="acct-card acct-form"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="acct-photo">
        {shown ? (
          <Image
            className="maker-avatar"
            src={shown}
            alt="Your photo"
            width={72}
            height={72}
            unoptimized
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="maker-avatar" aria-hidden="true">
            {(fields.name.trim()[0] ?? "?").toUpperCase()}
          </span>
        )}
        <input
          ref={picker}
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => void choose(e.target.files?.[0])}
        />
        <button
          type="button"
          className="acct-button"
          onClick={() => picker.current?.click()}
        >
          {shown ? "Change photo" : "Upload photo"}
        </button>
        {shown && (
          <button
            type="button"
            className="acct-text-button"
            onClick={() => {
              setSaved(false);
              setPhoto(null);
            }}
          >
            Remove
          </button>
        )}
      </div>
      <label>
        Name
        <input
          required
          maxLength={60}
          autoComplete="name"
          value={fields.name}
          onChange={(e) => set("name", e.target.value)}
        />
      </label>
      <label>
        Bio
        <textarea
          rows={3}
          maxLength={BIO_MAX}
          placeholder="What do you build?"
          value={fields.bio}
          onChange={(e) => set("bio", e.target.value)}
        />
        <small>
          {fields.bio.length}/{BIO_MAX}
        </small>
      </label>
      <div className="acct-pair">
        {PROFILE_LINKS.map((link) => (
          <label key={link.key}>
            {link.label}
            <input
              inputMode="url"
              maxLength={500}
              placeholder={link.placeholder}
              value={fields[link.key]}
              onChange={(e) => set(link.key, e.target.value)}
            />
          </label>
        ))}
      </div>
      <div className="acct-save">
        <button className="acct-primary" disabled={busy || !fields.name.trim()}>
          {busy ? "Saving…" : "Save profile"}
        </button>
        <span role="status">{saved && "Saved"}</span>
        {error && <p role="alert">{error}</p>}
      </div>
    </form>
  );
}
