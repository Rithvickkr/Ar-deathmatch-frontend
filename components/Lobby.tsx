"use client";

import { useEffect, useState } from "react";
import type { ConnectionStatus } from "@/hooks/useGameConnection";
import HowToPlay from "./HowToPlay";

interface Props {
  status: ConnectionStatus;
  connectingSince: number;
  name: string;
  onNameChange: (name: string) => void;
  inviteCode: string;
  busy: boolean;
  onCreate: () => void;
  onJoin: (code: string) => void;
  onQuickMatch: () => void;
}

export default function Lobby({ status, connectingSince, name, onNameChange, inviteCode, busy, onCreate, onJoin, onQuickMatch }: Props) {
  const [code, setCode] = useState(inviteCode);
  const [showHelp, setShowHelp] = useState(false);
  const [insecure, setInsecure] = useState(false);
  const online = status === "connected";

  useEffect(() => setCode(inviteCode), [inviteCode]);
  useEffect(() => setInsecure(!window.isSecureContext), []);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-4 py-8 animate-fade-in">
      <header className="text-center">
        <h1 className="font-orbitron neon-text text-5xl font-black tracking-tight text-green-400 sm:text-7xl">D3ATHSYNC</h1>
        <p className="font-orbitron mt-2 text-xs tracking-[0.3em] text-gray-400 sm:text-sm">AR DEATHMATCH · 1 VS 1</p>
      </header>

      <ConnectionBanner status={status} since={connectingSince} />

      {insecure && (
        <div className="panel panel-red p-4 text-sm text-red-200">
          This page isn&apos;t secure (http), so browsers will block the camera. Open the <b>https://</b> link instead.
        </div>
      )}

      <section className="panel p-5">
        <label className="font-orbitron mb-2 block text-xs tracking-widest text-gray-400" htmlFor="callsign">
          YOUR CALLSIGN
        </label>
        <input
          id="callsign"
          value={name}
          onChange={(e) => onNameChange(e.target.value.slice(0, 16))}
          placeholder="e.g. Ghost"
          className="input text-green-300"
          autoComplete="nickname"
        />
      </section>

      {inviteCode && (
        <div className="panel panel-blue p-4 text-center text-sm text-blue-200">
          You&apos;ve been invited to room <span className="font-orbitron font-bold tracking-widest">{inviteCode}</span>
        </div>
      )}

      <section className="panel panel-blue p-5">
        <h2 className="font-orbitron mb-1 text-lg font-bold text-blue-400">JOIN A FRIEND</h2>
        <p className="mb-4 text-sm text-gray-400">Enter the 5-character room code they shared.</p>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length >= 4) onJoin(code);
          }}
        >
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5))}
            placeholder="ABCDE"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            className="input font-orbitron flex-1 text-center text-xl tracking-[0.4em] text-blue-300"
            aria-label="Room code"
          />
          <button type="submit" disabled={!online || busy || code.length < 4} className="btn btn-blue px-5">
            JOIN
          </button>
        </form>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <button onClick={onCreate} disabled={!online || busy} className="btn btn-green py-5 text-base">
          CREATE ROOM
          <span className="mt-1 block text-xs font-normal normal-case tracking-normal text-gray-400">Invite a friend with a code</span>
        </button>
        <button onClick={onQuickMatch} disabled={!online || busy} className="btn btn-yellow py-5 text-base">
          QUICK MATCH
          <span className="mt-1 block text-xs font-normal normal-case tracking-normal text-gray-400">Play anyone who&apos;s waiting</span>
        </button>
      </div>

      <button onClick={() => setShowHelp((v) => !v)} className="font-orbitron text-sm text-gray-400 underline underline-offset-4">
        {showHelp ? "Hide" : "How to play"}
      </button>
      {showHelp && <HowToPlay />}
    </main>
  );
}

function ConnectionBanner({ status, since }: { status: ConnectionStatus; since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (status === "connected") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [status]);

  if (status === "connected") {
    return (
      <div className="font-orbitron flex items-center justify-center gap-2 text-xs text-green-400">
        <span className="h-2 w-2 animate-pulse rounded-full bg-green-400" /> SERVER ONLINE
      </div>
    );
  }
  const seconds = Math.max(0, Math.round((now - since) / 1000));
  return (
    <div className="panel panel-yellow p-4 text-center text-sm text-yellow-200">
      <div className="font-orbitron mb-1 flex items-center justify-center gap-2 font-bold">
        <span className="h-2 w-2 animate-pulse rounded-full bg-yellow-400" />
        {status === "reconnecting" ? "RECONNECTING" : "WAKING UP THE SERVER"}… {seconds}s
      </div>
      {seconds > 5 && <p className="text-yellow-200/80">The free game server sleeps when nobody is playing. It can take up to a minute to wake up. Keep this page open.</p>}
      {seconds > 90 && (
        <button onClick={() => window.location.reload()} className="btn btn-yellow mt-3 px-4 py-2 text-xs">
          RELOAD PAGE
        </button>
      )}
    </div>
  );
}
