import Link from "next/link";
import { PLATFORM_LABEL, type Line } from "@/lib/page";
import type { translator } from "@/lib/i18n";

const STATE_KEY = { on: "st_on_time", stopped: "st_stopped", off: "st_off", hand: "st_hand" } as const;

/** Connection health set like a transit line: solid running, broken stopped, dashed not connected, dotted by hand. */
export function LineStatus({ lines, t }: { lines: Line[]; t: ReturnType<typeof translator> }) {
  return (
    <div className="lines">
      {lines.map((l) => (
        <Link key={l.platform} href="/settings" className={`line ${l.state}`} title={l.handle ? `@${l.handle}` : undefined}>
          <span>{PLATFORM_LABEL[l.platform]}</span>
          <span className="track" aria-hidden="true" />
          <span className="state">{t(STATE_KEY[l.state])}</span>
        </Link>
      ))}
    </div>
  );
}
