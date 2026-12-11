"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CameraView from "./CameraView";
import type { PoseTracker } from "@/hooks/usePoseTracker";
import type { ShotAnalysis } from "@/lib/hitDetection";
import { sounds } from "@/lib/sound";
import type { Ack, PlayerView, RoomView } from "@/lib/types";
import { WEAPONS, ZONE_LABEL, type Zone } from "@/lib/weapons";

interface FloatingText {
  id: number;
  text: string;
  tone: "hit" | "miss" | "hurt" | "info";
}

interface Props {
  room: RoomView;
  roomReceivedAt: number;
  tracker: PoseTracker;
  onShoot: (zone: Zone | null, far: boolean) => Promise<Ack>;
  onLeave: () => void;
  /** Bumped by the parent whenever we take damage. */
  hurt: { count: number; text: string };
  /** Bumped by the parent whenever the opponent fires and misses. */
  incoming: number;
}

export default function Arena({ room, roomReceivedAt, tracker, onShoot, onLeave, hurt, incoming }: Props) {
  const me = room.players.find((p) => p.id === room.youId)!;
  const opponent = room.players.find((p) => p.id !== room.youId);
  const weapon = WEAPONS[me.weapon];
  const playing = room.phase === "playing";

  const [lastShotAt, setLastShotAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [floaters, setFloaters] = useState<FloatingText[]>([]);
  const [muzzle, setMuzzle] = useState(0);
  const [hasTarget, setHasTarget] = useState(false);
  const floaterId = useRef(0);

  // Tick for countdown + cooldown ring.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(id);
  }, []);

  // Countdown (server sends remaining ms; we count down locally from receipt).
  const countdownLeft =
    room.phase === "countdown" && room.countdownMsLeft !== null
      ? Math.max(0, room.countdownMsLeft - (now - roomReceivedAt))
      : null;
  const countdownSecond = countdownLeft !== null ? Math.ceil(countdownLeft / 1000) : null;
  const lastBeep = useRef<number | null>(null);
  useEffect(() => {
    if (countdownSecond !== null && countdownSecond !== lastBeep.current && countdownSecond > 0) sounds.beep(false);
    if (lastBeep.current !== null && countdownSecond === null && playing) sounds.beep(true);
    lastBeep.current = countdownSecond;
  }, [countdownSecond, playing]);

  // Keep the screen awake during the match.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = () => {
      navigator.wakeLock
        ?.request("screen")
        .then((l) => (lock = l))
        .catch(() => {});
    };
    request();
    const onVisible = () => document.visibilityState === "visible" && request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => {});
    };
  }, []);

  const pushFloater = useCallback((text: string, tone: FloatingText["tone"]) => {
    const id = ++floaterId.current;
    setFloaters((f) => [...f.slice(-3), { id, text, tone }]);
    setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== id)), 1100);
  }, []);

  useEffect(() => {
    if (hurt.count) pushFloater(hurt.text, "hurt");
  }, [hurt, pushFloater]);

  const cooldownLeft = Math.max(0, lastShotAt + weapon.cooldownMs - now);
  const canFire = playing && cooldownLeft === 0 && !!opponent?.connected;

  const fire = useCallback(async () => {
    const t = Date.now();
    if (!playing || t - lastShotAt < weapon.cooldownMs) return;
    setLastShotAt(t);
    setNow(t);
    setMuzzle((m) => m + 1);
    sounds.gun(me.weapon);

    const analysis = tracker.analyze(weapon.aimRadius);
    const res = await onShoot(analysis?.zone ?? null, analysis?.far ?? false);
    if (res.ok && res.hit && res.zone) {
      sounds.hit(res.zone === "head");
      pushFloater(`${ZONE_LABEL[res.zone]} −${res.damage}`, "hit");
    } else if (res.ok) {
      pushFloater(analysis?.shapes ? "MISS" : "MISS · NO TARGET", "miss");
    } else if (res.reason === "opponent_offline") {
      pushFloater("OPPONENT OFFLINE", "info");
    } else if (res.error) {
      pushFloater("CONNECTION ISSUE", "info");
    }
  }, [playing, lastShotAt, weapon, me.weapon, tracker, onShoot, pushFloater]);

  // Space / Enter fires on desktop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === "Space" || e.code === "Enter") && !e.repeat) {
        e.preventDefault();
        void fire();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fire]);

  const handleAnalysis = (a: ShotAnalysis | null) => {
    const seen = !!a?.shapes;
    if (seen !== hasTarget) setHasTarget(seen);
  };

  const cooldownFrac = cooldownLeft / weapon.cooldownMs;

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-black">
      <CameraView tracker={tracker} aimRadius={weapon.aimRadius} onAnalysis={handleAnalysis} className="absolute inset-0" />

      {/* Muzzle flash + hurt flash */}
      <div key={`m${muzzle}`} className={`pointer-events-none absolute inset-0 ${muzzle ? "animate-muzzle" : "opacity-0"}`} />
      <div key={`h${hurt.count}`} className={`pointer-events-none absolute inset-0 ${hurt.count ? "animate-hurt" : "opacity-0"}`} />
      <div key={`i${incoming}`} className={`pointer-events-none absolute inset-x-0 top-24 text-center ${incoming ? "animate-floater" : "opacity-0"}`}>
        <span className="font-orbitron rounded bg-black/50 px-2 py-1 text-xs text-orange-300">INCOMING FIRE</span>
      </div>

      {/* Health bars */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex gap-2 p-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:gap-4 sm:p-4">
        <HealthBar player={me} label="YOU" color="#4ade80" />
        {opponent && <HealthBar player={opponent} label={opponent.name} color="#f87171" alignRight />}
      </div>

      {/* Floating hit markers */}
      <div className="pointer-events-none absolute inset-x-0 top-[38%] flex flex-col items-center gap-1">
        {floaters.map((f) => (
          <div
            key={f.id}
            className={`font-orbitron animate-floater rounded bg-black/40 px-2 text-lg font-black ${
              f.tone === "hit" ? "text-red-400" : f.tone === "miss" ? "text-gray-300" : f.tone === "hurt" ? "text-orange-400" : "text-yellow-300"
            }`}
          >
            {f.text}
          </div>
        ))}
      </div>

      {/* Hints / banners */}
      {playing && tracker.status === "ready" && !hasTarget && (
        <div className="pointer-events-none absolute inset-x-0 top-[62%] text-center text-xs text-white/80">
          <span className="rounded bg-black/50 px-2 py-1">Point the camera at your opponent</span>
        </div>
      )}
      {tracker.status !== "ready" && (
        <div className="absolute inset-x-4 top-1/3 mx-auto max-w-sm rounded bg-black/80 p-4 text-center text-sm">
          {tracker.status === "error" ? (
            <>
              <p className="mb-3 text-red-300">{tracker.error}</p>
              <button onClick={tracker.retry} className="btn btn-red px-4 py-2 text-xs">
                RETRY CAMERA
              </button>
            </>
          ) : (
            <p className="font-orbitron animate-pulse text-xs text-green-300">STARTING CAMERA…</p>
          )}
        </div>
      )}
      {opponent && !opponent.connected && (
        <div className="absolute inset-x-4 top-20 mx-auto max-w-sm rounded border border-orange-400/50 bg-black/80 p-3 text-center text-sm text-orange-200">
          {opponent.name} lost connection.
          {opponent.reconnectMsLeft !== null && (
            <> They forfeit in {Math.ceil(Math.max(0, opponent.reconnectMsLeft - (now - roomReceivedAt)) / 1000)}s.</>
          )}
        </div>
      )}

      {/* Countdown */}
      {countdownSecond !== null && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/30">
          <div key={countdownSecond} className="font-orbitron neon-text animate-countdown text-8xl font-black text-red-400">
            {countdownSecond || "GO"}
          </div>
          <div className="font-orbitron mt-2 text-sm tracking-[0.3em] text-white">AIM AT YOUR OPPONENT</div>
        </div>
      )}

      {/* Controls */}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-col gap-2">
          <div className="panel px-3 py-2 text-center" style={{ borderColor: weapon.color }}>
            <div className="font-orbitron text-sm font-black" style={{ color: weapon.color }}>
              {weapon.short}
            </div>
            <div className="font-orbitron text-[10px] text-gray-300">{cooldownLeft ? "RELOAD" : "READY"}</div>
          </div>
          <button onClick={onLeave} className="btn btn-red px-3 py-1.5 text-[10px]">
            QUIT
          </button>
        </div>

        <button
          onPointerDown={(e) => {
            e.preventDefault();
            void fire();
          }}
          disabled={!canFire}
          aria-label="Fire"
          className="relative h-28 w-28 shrink-0 touch-none rounded-full border-4 border-red-400 bg-red-600/30 font-orbitron text-xl font-black text-red-100 shadow-[0_0_30px_rgba(248,113,113,0.5)] transition active:scale-95 disabled:border-gray-500 disabled:bg-gray-700/40 disabled:text-gray-400 disabled:shadow-none sm:h-32 sm:w-32"
        >
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100" aria-hidden>
            {cooldownFrac > 0 && (
              <circle cx="50" cy="50" r="46" fill="none" stroke="white" strokeOpacity="0.8" strokeWidth="6" strokeDasharray={`${cooldownFrac * 289} 289`} />
            )}
          </svg>
          {playing ? "FIRE" : "WAIT"}
        </button>

        <div className="flex w-16 flex-col items-end gap-2">
          {tracker.canSwitchCamera && (
            <button onClick={tracker.switchCamera} className="btn btn-green px-3 py-2 text-[10px]" aria-label="Switch camera">
              ⟲ CAM
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function HealthBar({ player, label, color, alignRight }: { player: PlayerView; label: string; color: string; alignRight?: boolean }) {
  const low = player.health <= 30;
  return (
    <div className={`panel flex-1 px-3 py-2 ${alignRight ? "text-right" : ""}`}>
      <div className={`flex items-center justify-between gap-2 ${alignRight ? "flex-row-reverse" : ""}`}>
        <span className="font-orbitron truncate text-xs font-bold" style={{ color }}>
          {label}
        </span>
        <span className={`font-orbitron text-sm font-black tabular-nums ${low ? "animate-pulse text-red-400" : "text-white"}`}>
          {player.health}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-800">
        <div
          className={`h-full transition-all duration-300 ${alignRight ? "ml-auto" : ""}`}
          style={{ width: `${player.health}%`, background: low ? "#f87171" : color }}
        />
      </div>
    </div>
  );
}
