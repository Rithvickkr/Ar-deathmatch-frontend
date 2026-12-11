import { isWeaponId, type WeaponId } from "./weapons";

// The player id is the reconnect credential: the server uses it to put you
// back in your seat after a reload or network drop. It lives in
// sessionStorage, so it survives reloads but every tab is its own player
// (handy for testing two players on one computer).
const PLAYER_ID_KEY = "d3athsync.playerId";
const NAME_KEY = "d3athsync.name";
const WEAPON_KEY = "d3athsync.weapon";

function randomId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes); // works on plain http too, unlike randomUUID
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function getPlayerId(): string {
  try {
    let id = sessionStorage.getItem(PLAYER_ID_KEY);
    if (!id || !/^[A-Za-z0-9_-]{16,64}$/.test(id)) {
      id = randomId();
      sessionStorage.setItem(PLAYER_ID_KEY, id);
    }
    return id;
  } catch {
    return randomId();
  }
}

export function loadName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {}
}

export function loadWeapon(): WeaponId {
  try {
    const w = localStorage.getItem(WEAPON_KEY);
    return isWeaponId(w) ? w : "pistol";
  } catch {
    return "pistol";
  }
}

export function saveWeapon(weapon: WeaponId) {
  try {
    localStorage.setItem(WEAPON_KEY, weapon);
  } catch {}
}
