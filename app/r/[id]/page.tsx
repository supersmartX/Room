import type { Metadata } from "next";
import { RoomView } from "@/components/room-view";

export const metadata: Metadata = { title: "Room", robots: { index: false, follow: false } };

export default async function RoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { id } = await params;
  const { new: isNew } = await searchParams;
  return <RoomView id={id} justCreated={isNew === "1"} />;
}
