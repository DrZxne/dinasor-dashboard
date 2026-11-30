"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";

export type Item = { href: string; icon: string; label: string; count?: number; fab?: boolean; also?: string[] };
export type NavGroup = { label?: string; items: Item[] };
const active = (path: string, i: Item) => (i.href === "/" ? path === "/" : [i.href, ...(i.also ?? [])].some((h) => path.startsWith(h)));

export function NavLinks({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  return (
    <nav className="nav">
      {groups.map((g, gi) => (
        <div key={gi} className="nav-group">
          {g.label && <span className="nav-label">{g.label}</span>}
          {g.items.map((i) => (
            <Link key={i.href} href={i.href} aria-current={active(path, i) ? "page" : undefined}>
              <Icon name={i.icon} />{i.label}{i.count ? <span className="count num">{i.count}</span> : null}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

export function TabBar({ items }: { items: Item[] }) {
  const path = usePathname();
  return (
    <nav className="tabbar" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((i) => (
        <Link key={i.href} href={i.href} className={i.fab ? "fab" : undefined} aria-current={active(path, i) ? "page" : undefined}>
          <Icon name={i.icon} />{i.fab ? null : i.label}{i.fab ? <span className="sr">{i.label}</span> : null}
          {i.count ? <span className="count num">{i.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
