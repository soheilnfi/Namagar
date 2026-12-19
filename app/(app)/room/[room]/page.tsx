import { notFound } from "next/navigation";
import { currentUser } from "@/lib/server/auth";
import { findInstrument } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import Room from "@/components/social/Room";
export default async function Page({ params }: { params: Promise<{ room: string }> }) {
  const room = decodeURIComponent((await params).room); await syncInstruments();
  const inst = room.startsWith("s:") ? null : findInstrument(room); if (!inst && !room.startsWith("s:")) notFound();
  const u = await currentUser();
  return <Room room={inst?.symbol ?? room} title={inst ? inst.nameFa : `صنعت ${room.slice(2)}`} loggedIn={!!u} />;
}
