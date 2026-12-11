"use client";

export type RecentRoom = { id: string; name: string; expiresAt: number };
const KEY = "room:recent";

export function getRecentRooms(): RecentRoom[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "[]") as RecentRoom[];
    return all.filter((r) => r.expiresAt > Date.now()).slice(0, 5);
  } catch {
    return [];
  }
}

export function rememberRoom(r: RecentRoom) {
  try {
    const rest = getRecentRooms().filter((x) => x.id !== r.id);
    localStorage.setItem(KEY, JSON.stringify([r, ...rest].slice(0, 5)));
  } catch {
    /* storage unavailable (private mode) — recents are a nicety */
  }
}
