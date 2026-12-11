import type { WeaponId, Zone } from "./weapons";

export type Phase = "waiting" | "countdown" | "playing" | "ended";

export interface PlayerStats {
  shots: number;
  hits: number;
  headshots: number;
  damage: number;
}

export interface PlayerView {
  id: string;
  name: string;
  health: number;
  ready: boolean;
  weapon: WeaponId;
  isHost: boolean;
  connected: boolean;
  reconnectMsLeft: number | null;
  stats: PlayerStats;
}

export interface RoomView {
  code: string;
  phase: Phase;
  isPublic: boolean;
  countdownMsLeft: number | null;
  winnerId: string | null;
  endReason: "eliminated" | "forfeit" | null;
  youId: string;
  players: PlayerView[];
}

export interface HitEvent {
  by: string;
  target: string;
  weapon: WeaponId;
  zone: Zone;
  damage: number;
  targetHealth: number;
}

export interface ShotFiredEvent {
  by: string;
  weapon: WeaponId;
}

export interface Ack {
  ok: boolean;
  error?: string;
  reason?: string;
  code?: string;
  created?: boolean;
  hit?: boolean;
  zone?: Zone;
  damage?: number;
  targetHealth?: number;
}
