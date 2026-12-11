"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "./icon";
import { rememberRoom } from "@/lib/recent-rooms";

export function CreateRoomForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message ?? "Couldn't create the room.");
      rememberRoom({ id: data.room.id, name: data.room.name, expiresAt: data.room.expiresAt });
      router.push(`/r/${data.room.id}?new=1`);
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "You're offline. Connect to the internet to create a room."
          : err instanceof Error
            ? err.message
            : "Couldn't create the room.",
      );
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <label htmlFor="room-name" className="sr-only">
        Room name
      </label>
      <input
        id="room-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
        autoComplete="off"
        enterKeyHint="go"
        placeholder="Name your room — e.g. Maya's birthday"
        className="h-14 w-full rounded-2xl border border-cream/15 bg-plum-800/80 px-5 text-base text-cream placeholder:text-muted/70 focus:border-lilac focus:outline-none"
      />
      <button type="submit" disabled={busy || !name.trim()} className="btn btn-primary w-full text-lg">
        <Icon name="create-room" />
        {busy ? "Creating…" : "Create Room"}
      </button>
      <p role="alert" className="min-h-5 text-center text-sm text-coral">
        {error}
      </p>
    </form>
  );
}
