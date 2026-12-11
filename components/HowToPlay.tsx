import { WEAPONS, WEAPON_ORDER } from "@/lib/weapons";

export default function HowToPlay() {
  return (
    <section className="panel space-y-4 p-5 text-sm leading-relaxed text-gray-300">
      <h2 className="font-orbitron text-lg font-bold text-green-400">HOW TO PLAY</h2>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          You need <b>two phones</b> (or a phone and a laptop), one per player. One player creates a room and shares the
          code, link or QR code.
        </li>
        <li>
          Allow camera access and use the <b>back camera</b>. Stand <b>2–6 m apart</b>, in good light, so your opponent&apos;s
          upper body is in view.
        </li>
        <li>
          Point your camera at your opponent. Green outlines show where they&apos;re being tracked. When the aim circle touches them
          it turns <span className="text-red-400">red</span> and shows the zone you&apos;ll hit.
        </li>
        <li>
          Tap <b>FIRE</b> (or press Space). Headshots do the most damage. First to bring the other to 0 HP wins.
        </li>
      </ol>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="font-orbitron text-gray-400">
            <tr>
              <th className="py-1 pr-2">WEAPON</th>
              <th className="py-1 pr-2">HEAD</th>
              <th className="py-1 pr-2">BODY</th>
              <th className="py-1 pr-2">LEGS</th>
              <th className="py-1">RELOAD</th>
            </tr>
          </thead>
          <tbody>
            {WEAPON_ORDER.map((id) => {
              const w = WEAPONS[id];
              return (
                <tr key={id} className="border-t border-white/10">
                  <td className="py-1 pr-2 font-bold" style={{ color: w.color }}>
                    {w.name}
                  </td>
                  <td className="py-1 pr-2">{w.damage.head}</td>
                  <td className="py-1 pr-2">{w.damage.body}</td>
                  <td className="py-1 pr-2">{w.damage.legs}</td>
                  <td className="py-1">{(w.cooldownMs / 1000).toFixed(1)}s</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-gray-500">The shotgun does half damage when the target is far away (looks small on screen).</p>
      </div>
      <p className="text-xs text-gray-500">
        Tips: keep the phone steady, avoid backlighting (don&apos;t aim towards a bright window), and make sure only your opponent is
        in the shot.
      </p>
    </section>
  );
}
