import Image from "next/image";

export function Mark({ size = 36, className = "" }: { size?: number; className?: string }) {
  return (
    <Image src="/brand/room-mark.svg" alt="" width={size} height={size} unoptimized className={className} priority />
  );
}

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2" aria-label="ROOM">
      <Mark size={size} />
      <span className="font-extrabold tracking-[-0.06em]" style={{ fontSize: size * 0.8 }}>
        room<span className="text-coral">.</span>
      </span>
    </span>
  );
}
