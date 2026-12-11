"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import CameraView from "./CameraView";
import type { PoseTracker } from "@/hooks/usePoseTracker";
import type { ShotAnalysis } from "@/lib/hitDetection";
import type { RoomView } from "@/lib/types";
import { WEAPONS, WEAPON_ORDER, type WeaponId } from "@/lib/weapons";

interface Props {
  room: RoomView;
  tracker: PoseTracker;
  onReady: (ready: boolean) => void;
  onWeapon: (weapon: WeaponId) => void;
  onLeave: () => void;
  onToast: (text: string) => void;
}

export default function WaitingRoom({ room, tracker, onReady, onWeapon, onLeave, onToast }: Props) {
  const me = room.players.find((p) => p.id === room.youId)!;
  const opponent = room.players.find((p) => p.id !== room.youId);
  const weapon = WEAPONS[me.weapon];
  const trackingReady = tracker.status === "ready";
  const [targetSeen, setTargetSeen] = useState(false);

  const handleAnalysis = (a: ShotAnalysis | null) => {
    const seen = !!a?.shapes;
    if (seen !== targetSeen) setTargetSeen(seen);
  };

  let statusText: string;
  if (!opponent) statusText = room.isPublic ? "Looking for an opponent…" : "Waiting for your friend to join. Share the code below.";
  else if (!opponent.connected) statusText = `${opponent.name} lost connection. Waiting for them to come back…`;
  else if (!me.ready) statusText = "Pick a weapon, check your camera, then press READY.";
  else if (!opponent.ready) statusText = `Waiting for ${opponent.name} to get ready…`;
  else statusText = "Both ready!";

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 px-4 py-6 animate-fade-in">
      <header className="flex items-center justify-between gap-3">
        <div>
          <div className="font-orbitron text-xs tracking-widest text-gray-400">{room.isPublic ? "QUICK MATCH" : "PRIVATE ROOM"}</div>
          <div className="font-orbitron neon-text text-3xl font-black tracking-[0.25em] text-green-400">{room.code}</div>
        </div>
        <button onClick={onLeave} className="btn btn-red px-4 py-2 text-xs">
          LEAVE
        </button>
      </header>

      {!room.isPublic && !opponent && <InviteCard code={room.code} onToast={onToast} />}

      <section className="grid grid-cols-2 gap-3">
        <PlayerCard name={me.name} you ready={me.ready} connected weaponId={me.weapon} />
        {opponent ? (
          <PlayerCard name={opponent.name} ready={opponent.ready} connected={opponent.connected} weaponId={opponent.weapon} />
        ) : (
          <div className="panel panel-yellow flex animate-pulse items-center justify-center p-4 text-center text-xs text-yellow-300">
            WAITING FOR
            <br />
            OPPONENT…
          </div>
        )}
      </section>

      <p className="text-center text-sm text-gray-300">{statusText}</p>

      <section className="panel p-3">
        <div className="font-orbitron mb-2 flex items-center justify-between text-xs tracking-widest text-gray-400">
          <span>CAMERA CHECK</span>
          {trackingReady && (
            <span className={targetSeen ? "text-green-400" : "text-yellow-400"}>
              {targetSeen ? "● PERSON TRACKED" : "○ NO PERSON IN VIEW"}
            </span>
          )}
        </div>
        <CameraView tracker={tracker} aimRadius={weapon.aimRadius} onAnalysis={handleAnalysis} className="relative aspect-[3/4] max-h-[45dvh] w-full rounded sm:aspect-video">
          <TrackerOverlay tracker={tracker} />
        </CameraView>
        <p className="mt-2 text-xs text-gray-400">
          Point the camera at your opponent. Green outlines mean they&apos;re being tracked, and the circle turns red when it&apos;s on them.
        </p>
      </section>

      <section>
        <div className="font-orbitron mb-2 text-xs tracking-widest text-gray-400">WEAPON</div>
        <div className="grid grid-cols-3 gap-2">
          {WEAPON_ORDER.map((id) => {
            const w = WEAPONS[id];
            const selected = me.weapon === id;
            return (
              <button
                key={id}
                onClick={() => onWeapon(id)}
                disabled={me.ready}
                className={`panel p-3 text-left transition ${selected ? "" : "opacity-70 hover:opacity-100"} disabled:cursor-not-allowed`}
                style={selected ? { boxShadow: `0 0 0 2px ${w.color}` } : undefined}
                aria-pressed={selected}
              >
                <div className="font-orbitron text-xs font-bold sm:text-sm" style={{ color: w.color }}>
                  {w.name.toUpperCase()}
                </div>
                <div className="mt-1 text-[11px] leading-tight text-gray-400">{w.blurb}</div>
                <div className="mt-2 text-[11px] text-gray-300">
                  HEAD {w.damage.head} · BODY {w.damage.body}
                  <br />
                  RELOAD {(w.cooldownMs / 1000).toFixed(1)}s
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <button
        onClick={() => onReady(!me.ready)}
        disabled={!trackingReady && !me.ready}
        className={`btn sticky bottom-3 py-5 text-lg ${me.ready ? "btn-green" : "btn-red"}`}
      >
        {me.ready ? "READY ✓ (TAP TO CANCEL)" : trackingReady ? "READY" : "WAITING FOR CAMERA…"}
      </button>
    </main>
  );
}

function PlayerCard({ name, you, ready, connected, weaponId }: { name: string; you?: boolean; ready: boolean; connected: boolean; weaponId: WeaponId }) {
  const w = WEAPONS[weaponId];
  return (
    <div className={`panel p-4 ${ready ? "" : "panel-red"}`}>
      <div className="font-orbitron truncate text-sm font-bold text-white">
        {name} {you && <span className="text-xs text-blue-400">(YOU)</span>}
      </div>
      <div className="mt-1 text-xs" style={{ color: w.color }}>
        {w.name}
      </div>
      <div className={`font-orbitron mt-2 text-xs font-bold ${!connected ? "text-orange-400" : ready ? "text-green-400" : "text-red-400"}`}>
        {!connected ? "OFFLINE" : ready ? "READY" : "NOT READY"}
      </div>
    </div>
  );
}

function TrackerOverlay({ tracker }: { tracker: PoseTracker }) {
  if (tracker.status === "ready") {
    return tracker.canSwitchCamera ? (
      <button onClick={tracker.switchCamera} className="btn btn-green absolute bottom-2 right-2 px-3 py-1.5 text-[11px]">
        ⟲ {tracker.facing === "environment" ? "FRONT CAM" : "BACK CAM"}
      </button>
    ) : null;
  }
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 p-4 text-center text-sm">
      {tracker.status === "error" ? (
        <>
          <p className="text-red-300">{tracker.error}</p>
          <button onClick={tracker.retry} className="btn btn-red px-4 py-2 text-xs">
            RETRY
          </button>
        </>
      ) : (
        <p className="font-orbitron animate-pulse text-xs text-green-300">
          {tracker.status === "loading-model" ? "LOADING BODY TRACKING…" : "STARTING CAMERA…"}
        </p>
      )}
    </div>
  );
}

function InviteCard({ code, onToast }: { code: string; onToast: (t: string) => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const [link, setLink] = useState("");

  useEffect(() => {
    const url = `${window.location.origin}/?room=${code}`;
    setLink(url);
    QRCode.toDataURL(url, { margin: 1, width: 220, color: { dark: "#000000", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [code]);

  const share = async () => {
    const text = `Join my D3ATHSYNC match! Room code: ${code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "D3ATHSYNC", text, url: link });
        return;
      } catch {
        // cancelled: fall through to copy
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      onToast("Invite link copied");
    } catch {
      onToast(`Room code: ${code}`);
    }
  };

  return (
    <section className="panel panel-blue flex items-center gap-4 p-4">
      {qr && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={qr} alt={`QR code to join room ${code}`} className="h-28 w-28 shrink-0 rounded bg-white p-1" />
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-sm text-blue-100">Have your opponent scan this QR code, open the link, or type the code.</p>
        <button onClick={share} className="btn btn-blue w-full py-2 text-xs">
          SHARE INVITE LINK
        </button>
      </div>
    </section>
  );
}
