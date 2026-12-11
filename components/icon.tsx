import type { CSSProperties } from "react";

export type IconName =
  | "create-room"
  | "join-room"
  | "capture-moment"
  | "shared-memory"
  | "people-in-room";

export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <span
      aria-hidden
      className={`icon ${className}`}
      style={{ "--icon": `url(/brand/${name}.svg)` } as CSSProperties}
    />
  );
}
