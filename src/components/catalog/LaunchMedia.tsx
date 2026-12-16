"use client";
import Image from "next/image";
import { useRef } from "react";
import { CloudUpload, Rocket, X } from "lucide-react";
async function compress(file: File, logo: boolean) {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type) || file.size > 15000000)
    throw new Error("Choose a PNG, JPEG or WebP up to 15 MB.");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const size = logo ? 256 : 1400;
  const ratio = Math.min(size / bitmap.width, size / bitmap.height, 1);
  const w = Math.max(1, Math.round(bitmap.width * ratio)),
    h = Math.max(1, Math.round(bitmap.height * ratio));
  canvas.width = logo ? Math.max(w, h) : w;
  canvas.height = logo ? canvas.width : h;
  canvas
    .getContext("2d")!
    .drawImage(bitmap, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  bitmap.close();
  for (const quality of [0.88, 0.72, 0.5, 0.32]) {
    const result = canvas.toDataURL("image/webp", quality);
    if (result.length < 570000) return result;
  }
  throw new Error("Choose a smaller image.");
}
export function LaunchMedia({
  logo = false,
  images,
  change,
  busy,
  setBusy,
  error,
  maxImages = 6,
}: {
  logo?: boolean;
  maxImages?: number;
  images: string[];
  change: (values: string[]) => void;
  busy: boolean;
  setBusy: (v: boolean) => void;
  error: (s: string) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  async function upload(files: FileList) {
    if (busy || !files.length) return;
    const selected = Array.from(files);
    if (
      logo ? selected.length > 1 : images.length + selected.length > maxImages
    )
      return error(
        logo
          ? "Choose one logo."
          : `Choose up to ${maxImages} image${maxImages === 1 ? "" : "s"}.`,
      );
    setBusy(true);
    error("");
    try {
      const result = logo ? [] : [...images];
      for (const file of selected) result.push(await compress(file, logo));
      change(result);
    } catch (e) {
      error(e instanceof Error ? e.message : "Cannot read that image.");
    } finally {
      setBusy(false);
      if (field.current) field.current.value = "";
    }
  }
  return (
    <div
      className="lf-upload"
      onPaste={(e) => {
        if (e.clipboardData.files.length) {
          e.preventDefault();
          void upload(e.clipboardData.files);
        }
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void upload(e.dataTransfer.files);
      }}
    >
      <input
        hidden
        type="file"
        ref={field}
        multiple={!logo && maxImages > 1}
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => e.target.files && void upload(e.target.files)}
      />
      <div className={logo ? "lf-logo" : "lf-gallery"}>
        {logo && !images.length && (
          <button
            type="button"
            aria-label="Choose product logo"
            onClick={() => field.current?.click()}
          >
            <Rocket />
          </button>
        )}
        {images.map((src, i) => (
          <div key={i}>
            <Image
              unoptimized
              src={src}
              fill
              alt={logo ? "Product logo" : "Screenshot " + (i + 1)}
            />
            <button
              disabled={busy}
              type="button"
              aria-label="Remove image"
              onClick={() => change(images.filter((_, index) => index !== i))}
            >
              <X />
            </button>
          </div>
        ))}
        {(logo || images.length < maxImages) && (
          <button
            type="button"
            disabled={busy}
            onClick={() => field.current?.click()}
          >
            <CloudUpload />
            {logo
              ? images.length
                ? "Replace logo"
                : "Upload logo"
              : maxImages === 1
                ? "Upload preview image"
                : "Add screenshot"}
          </button>
        )}
      </div>
      <small>
        {logo ? "Square image" : `Up to ${maxImages}`} · Drop, paste or click ·
        Large images are compressed automatically
      </small>
    </div>
  );
}
