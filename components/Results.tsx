import type { PlayerView, RoomView } from "@/lib/types";
import { WEAPONS } from "@/lib/weapons";

interface Props {
  room: RoomView;
  onRematch: () => void;
  onLeave: () => void;
}

export default function Results({ room, onRematch, onLeave }: Props) {
  const me = room.players.find((p) => p.id === room.youId)!;
  const opponent = room.players.find((p) => p.id !== room.youId);
  const won = room.winnerId === room.youId;

  let reason: string;
  if (room.endReason === "forfeit") reason = won ? "Your opponent left the match." : "You were disconnected for too long.";
  else reason = won ? "Target eliminated." : `Eliminated by ${opponent?.name ?? "your opponent"}.`;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-6 px-4 py-8 text-center animate-fade-in">
      <div className="text-7xl">{won ? "🏆" : "💀"}</div>
      <div>
        <h1 className={`font-orbitron neon-text text-4xl font-black ${won ? "text-green-400" : "text-red-400"}`}>
          {won ? "VICTORY" : "DEFEATED"}
        </h1>
        <p className="mt-2 text-gray-400">{reason}</p>
      </div>

      <div className="panel overflow-x-auto p-4">
        <table className="w-full text-sm">
          <thead className="font-orbitron text-xs text-gray-400">
            <tr>
              <th className="pb-2 text-left"></th>
              <th className="pb-2">SHOTS</th>
              <th className="pb-2">HITS</th>
              <th className="pb-2">ACC.</th>
              <th className="pb-2">HEAD</th>
              <th className="pb-2">DMG</th>
            </tr>
          </thead>
          <tbody>
            <StatRow player={me} label="You" />
            {opponent && <StatRow player={opponent} label={opponent.name} />}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <button onClick={onRematch} disabled={!opponent} className="btn btn-blue flex-1 py-4">
          {opponent ? "REMATCH" : "OPPONENT LEFT"}
        </button>
        <button onClick={onLeave} className="btn btn-red flex-1 py-4">
          LEAVE ROOM
        </button>
      </div>
    </main>
  );
}

function StatRow({ player, label }: { player: PlayerView; label: string }) {
  const { shots, hits, headshots, damage } = player.stats;
  const acc = shots ? Math.round((hits / shots) * 100) : 0;
  return (
    <tr className="border-t border-white/10">
      <td className="py-2 text-left">
        <div className="font-bold">{label}</div>
        <div className="text-xs" style={{ color: WEAPONS[player.weapon].color }}>
          {WEAPONS[player.weapon].name}
        </div>
      </td>
      <td>{shots}</td>
      <td>{hits}</td>
      <td>{acc}%</td>
      <td>{headshots}</td>
      <td>{damage}</td>
    </tr>
  );
}
