"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatRemaining } from "@/lib/format";
import { getRecentRooms, type RecentRoom } from "@/lib/recent-rooms";

export function RecentRooms() {
  const [rooms, setRooms] = useState<RecentRoom[]>([]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is client-only
    setRooms(getRecentRooms());
    setNow(Date.now());
  }, []);
  if (!rooms.length) return null;
  return (
    <div className="mt-6">
      <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">Your rooms</p>
      <ul className="space-y-2">
        {rooms.map((r) => (
          <li key={r.id}>
            <Link href={`/r/${r.id}`} className="card flex items-center justify-between px-4 py-3 active:scale-[0.99]">
              <span className="truncate font-bold">{r.name}</span>
              <span className="ml-3 shrink-0 text-xs text-lime">{formatRemaining(r.expiresAt - now)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
