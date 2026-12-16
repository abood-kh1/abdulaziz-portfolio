import Image from "next/image";
import { profile } from "@/data/content";

// The source photo is 960x1280. Each crop is a square region of it, so the
// frame can be any size and the face stays put.
const SRC_W = 960;
const SRC_H = 1280;
const crops = {
  // head and shoulders
  portrait: { x: 270, y: 110, size: 600 },
  // face only, for small avatars
  avatar: { x: 390, y: 150, size: 360 },
};

export default function FacePhoto({
  variant,
  alt,
  sizes,
  priority,
}: {
  variant: keyof typeof crops;
  alt: string;
  sizes: string;
  priority?: boolean;
}) {
  const c = crops[variant];
  return (
    <Image
      src={profile.photo}
      alt={alt}
      width={SRC_W}
      height={SRC_H}
      sizes={sizes}
      priority={priority}
      className="absolute max-w-none"
      style={{
        width: `${(SRC_W / c.size) * 100}%`,
        height: "auto",
        left: `${(-c.x / c.size) * 100}%`,
        top: `${(-c.y / c.size) * 100}%`,
      }}
    />
  );
}
