"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";
import { NavEditor, type NavChoice } from "./NavEditor";

export type NavCustom = { pages: NavChoice[]; pins: string[]; defaults: string[]; lang: "ar" | "en" };

/** state: a platform's connection, shown as a small dot (on, stopped, off, by hand). */
export type Item = { href: string; icon: string; label: string; count?: number; fab?: boolean; also?: string[]; state?: string; hint?: string };
/** fold: the group sits behind one button, closed unless you are on one of its pages. */
export type NavGroup = { label?: string; items: Item[]; fold?: boolean };
const active = (path: string, i: Item) => (i.href === "/" ? path === "/" : [i.href, ...(i.also ?? [])].some((h) => path.startsWith(h)));

function Links({ items, path }: { items: Item[]; path: string }) {
  return items.map((i) => (
    <Link key={i.href} href={i.href} aria-current={active(path, i) ? "page" : undefined} title={i.hint}>
      <Icon name={i.icon} />{i.label}
      {i.count ? <span className="count num">{i.count}</span> : i.state ? <span className={`ndot ${i.state}`} aria-label={i.hint} /> : null}
    </Link>
  ));
}

function Fold({ g, path, custom }: { g: NavGroup; path: string; custom?: NavCustom }) {
  const [open, setOpen] = useState(() => g.items.some((i) => active(path, i)));
  const count = g.items.reduce((s, i) => s + (i.count ?? 0), 0);
  return (
    <div className={`nav-group nav-fold${open ? " open" : ""}`}>
      <button type="button" className="nav-fold-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="grid" />{g.label}
        {!open && count ? <span className="count num">{count}</span> : null}
        <Icon name="chevron" size="sm" className="nav-chev" />
      </button>
      <div className="nav-fold-body" inert={!open}><div><Links items={g.items} path={path} />{custom && <NavEditor {...custom} variant="rail" />}</div></div>
    </div>
  );
}

export function NavLinks({ groups, custom }: { groups: NavGroup[]; custom?: NavCustom }) {
  const path = usePathname();
  return (
    <nav className="nav">
      {groups.map((g, gi) => g.fold ? <Fold key={gi} g={g} path={path} custom={custom} /> : (
        <div key={gi} className="nav-group">
          {g.label && <span className="nav-label">{g.label}</span>}
          <Links items={g.items} path={path} />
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
