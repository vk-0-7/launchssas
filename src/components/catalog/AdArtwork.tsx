import Image from "next/image";
export function AdArtwork({
  logo,
  previewImage,
  name,
}: {
  logo?: string | null;
  previewImage?: string | null;
  name: string;
}) {
  const icon = logo ? (
    <Image
      className="ad-artwork-logo"
      unoptimized
      src={logo}
      alt="Product logo"
      width={45}
      height={45}
    />
  ) : (
    <span className="sidebar-ad-initial ad-artwork-logo">
      {name[0]?.toUpperCase() ?? "P"}
    </span>
  );
  if (!previewImage) return icon;
  return (
    <div className="ad-artwork">
      <Image
        className="ad-preview-cover"
        unoptimized
        src={previewImage}
        alt="Website preview"
        fill
        sizes="200px"
      />
      {icon}
    </div>
  );
}
