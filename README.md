# D3ATHSYNC web app

The browser client for [D3ATHSYNC](https://github.com/Rithvickkr/D3ATHSYNC), a 1v1 AR deathmatch. Next.js 15 + React 19,
with on-device body tracking via TensorFlow.js MoveNet.

## Run

```bash
npm install
cp .env.example .env.local   # point NEXT_PUBLIC_SERVER_URL at your game server
npm run dev                  # http://localhost:3000
npm run dev:lan              # https on your Wi-Fi IP for phone testing (see scripts/lan-dev.mjs)
npm test                     # hit-detection unit tests
npm run lint && npm run typecheck && npm run build
```

`NEXT_PUBLIC_SERVER_URL` defaults to `https://ar-game-server.onrender.com`. The older name `NEXT_PUBLIC_BACKEND_URL`
is also accepted.

Each browser tab is its own player (the player id lives in `sessionStorage`), so two tabs can play each other.

## Structure

| Path | What it does |
|---|---|
| `app/page.tsx` | Picks the screen from the server's room phase: lobby → waiting room → arena → results |
| `hooks/useGameConnection.ts` | Socket.IO connection, reconnects, room state, actions |
| `hooks/usePoseTracker.ts` | Camera stream, MoveNet detector, continuous pose loop |
| `lib/hitDetection.ts` | Builds head/torso/limb zones from keypoints and tests them against the aim circle |
| `lib/weapons.ts` | Weapon table (mirror of the server's `weapons.js`) |
| `lib/sound.ts` | Web Audio sounds and vibration |
| `components/` | `Lobby`, `WaitingRoom`, `Arena`, `Results`, `CameraView` (video + overlay), `HowToPlay` |

## Hit detection in one paragraph

The camera feed is shown with `object-fit: cover`, so the centre of the screen is always the centre of the video frame.
The aim circle's radius is a fraction of the shorter side of the visible view. That fraction is converted to video
pixels for the test and to screen pixels for drawing, so the circle you see is the circle that's tested. Zones come from
the target's own keypoints (confidence ≥ 0.3), and the zone closest to the aim point wins, with ties going to the head.
The server then validates the shot and applies damage.
