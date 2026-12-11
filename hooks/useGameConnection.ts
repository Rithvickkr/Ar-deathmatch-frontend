"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { getPlayerId } from "@/lib/identity";
import type { Ack, HitEvent, RoomView, ShotFiredEvent } from "@/lib/types";
import type { WeaponId, Zone } from "@/lib/weapons";

const CONFIGURED_SERVER_URL =
  process.env.NEXT_PUBLIC_SERVER_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL || // older name, still honoured
  "https://ar-game-server.onrender.com";

/** "/" means "same origin as the page" (used by `npm run dev:lan`). */
function serverUrl() {
  return CONFIGURED_SERVER_URL === "/" ? window.location.origin : CONFIGURED_SERVER_URL;
}

export type ConnectionStatus = "connecting" | "connected" | "reconnecting";

export interface GameEvents {
  onHit?: (e: HitEvent) => void;
  onShotFired?: (e: ShotFiredEvent) => void;
  onNotice?: (text: string) => void;
}

const ACK_TIMEOUT_MS = 10000;

export function useGameConnection(events: GameEvents) {
  const socketRef = useRef<Socket | null>(null);
  const eventsRef = useRef(events);
  eventsRef.current = events;

  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [connectingSince, setConnectingSince] = useState(() => Date.now());
  // undefined = server hasn't told us yet; null = not in a room.
  const [room, setRoom] = useState<RoomView | null | undefined>(undefined);
  const [roomReceivedAt, setRoomReceivedAt] = useState(0);

  useEffect(() => {
    const socket = io(serverUrl(), {
      auth: { playerId: getPlayerId() },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 4000,
      // Free hosting tiers can take ~50s to wake up; keep trying quietly.
      timeout: 60000,
    });
    socketRef.current = socket;

    socket.on("connect", () => setStatus("connected"));
    socket.on("disconnect", () => {
      setStatus("reconnecting");
      setConnectingSince(Date.now());
    });
    socket.on("connect_error", () => {
      // socket.io retries network errors itself; if the server refused us, retry later.
      if (!socket.active) setTimeout(() => socket.connect(), 3000);
    });
    socket.on("room", (r: RoomView | null) => {
      setRoom(r);
      setRoomReceivedAt(Date.now());
    });
    socket.on("hit", (e: HitEvent) => eventsRef.current.onHit?.(e));
    socket.on("shotFired", (e: ShotFiredEvent) => eventsRef.current.onShotFired?.(e));
    socket.on("notice", ({ text }: { text: string }) => eventsRef.current.onNotice?.(text));

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  const request = useCallback((event: string, payload?: unknown): Promise<Ack> => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      return Promise.resolve({ ok: false, error: "Not connected to the game server yet." });
    }
    return new Promise((resolve) => {
      socket.timeout(ACK_TIMEOUT_MS).emit(event, payload ?? {}, (err: Error | null, res: Ack) => {
        resolve(err ? { ok: false, error: "The server didn't respond. Try again." } : res);
      });
    });
  }, []);

  const send = useCallback((event: string, payload?: unknown) => {
    socketRef.current?.emit(event, payload ?? {});
  }, []);

  const actions = {
    createRoom: useCallback((name: string, weapon: WeaponId) => request("createRoom", { name, weapon }), [request]),
    joinRoom: useCallback(
      (code: string, name: string, weapon: WeaponId) => request("joinRoom", { code, name, weapon }),
      [request]
    ),
    quickMatch: useCallback((name: string, weapon: WeaponId) => request("quickMatch", { name, weapon }), [request]),
    leaveRoom: useCallback(() => {
      setRoom(null);
      return request("leaveRoom");
    }, [request]),
    setReady: useCallback((ready: boolean) => send("setReady", { ready }), [send]),
    setWeapon: useCallback((weapon: WeaponId) => send("setWeapon", { weapon }), [send]),
    shoot: useCallback((zone: Zone | null, far: boolean) => request("shoot", { zone, far }), [request]),
    rematch: useCallback(() => send("rematch"), [send]),
  };

  return { status, connectingSince, room, roomReceivedAt, ...actions };
}

export type GameConnection = ReturnType<typeof useGameConnection>;
