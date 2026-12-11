// Mirror of the server's weapons.js. The server is authoritative for damage
// and cooldowns; this copy drives the UI and the size of the aiming circle.
// Keep the two files in sync.

export type WeaponId = "pistol" | "sniper" | "shotgun";
export type Zone = "head" | "body" | "legs";

export interface Weapon {
  id: WeaponId;
  name: string;
  short: string;
  blurb: string;
  cooldownMs: number;
  damage: Record<Zone, number>;
  /** Aim circle radius as a fraction of the shorter side of the camera view. */
  aimRadius: number;
  /** Damage multiplier when the target is far away (small on screen). */
  farMultiplier: number;
  color: string;
}

export const WEAPONS: Record<WeaponId, Weapon> = {
  pistol: {
    id: "pistol",
    name: "Tactical Pistol",
    short: "PST",
    blurb: "Fast and steady. Best all-rounder.",
    cooldownMs: 400,
    damage: { head: 20, body: 12, legs: 8 },
    aimRadius: 0.07,
    farMultiplier: 1,
    color: "#f87171",
  },
  sniper: {
    id: "sniper",
    name: "Sniper Rifle",
    short: "SNP",
    blurb: "Tiny aim circle, huge damage. Slow to reload.",
    cooldownMs: 1500,
    damage: { head: 60, body: 35, legs: 20 },
    aimRadius: 0.035,
    farMultiplier: 1,
    color: "#4ade80",
  },
  shotgun: {
    id: "shotgun",
    name: "Combat Shotgun",
    short: "SHG",
    blurb: "Big aim circle. Half damage at long range.",
    cooldownMs: 1000,
    damage: { head: 40, body: 30, legs: 20 },
    aimRadius: 0.12,
    farMultiplier: 0.5,
    color: "#facc15",
  },
};

export const WEAPON_ORDER: WeaponId[] = ["pistol", "sniper", "shotgun"];

export const ZONE_LABEL: Record<Zone, string> = {
  head: "HEADSHOT",
  body: "BODY",
  legs: "LEGS",
};

export function isWeaponId(value: unknown): value is WeaponId {
  return typeof value === "string" && value in WEAPONS;
}
