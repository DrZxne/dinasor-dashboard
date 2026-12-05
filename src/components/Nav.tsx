"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { NavEditor, type NavChoice } from "./NavEditor";

export type NavCustom = { pages: NavChoice[]; pins: string[]; defaults: string[]; lang: "ar" | "en" };

/** state: a platform's connection, shown as a small dot (on, stopped, off, by hand). */
export type Item = { href: string; icon: string; label: string; count?: number; fab?: boolean; also?: string[]; state?: string; hint?: string };
/** fold: the group sits behind one button, closed unless you are on one of its pages.
 *  sort: the person's own pages ("top") and the ones under More ("more"); long-press and drag to reorder or move between them. */
export type NavGroup = { label?: string; items: Item[]; fold?: boolean; sort?: "top" | "more" };
const active = (path: string, i: Item) => (i.href === "/" ? path === "/" : [i.href, ...(i.also ?? [])].some((h) => path.startsWith(h)));

const HOLD_MS = 380;      // long-press before an item lifts
const SLOP = 8;           // px a finger may wobble before it counts as a scroll or a click
const GLIDE = "cubic-bezier(.32,.72,0,1)";
type List = "top" | "more";

function Row({ i, path, sort, lifted, onDown }: { i: Item; path: string; sort?: List; lifted?: boolean; onDown?: (e: React.PointerEvent<HTMLAnchorElement>, href: string) => void }) {
  return (
    <Link href={i.href} aria-current={active(path, i) ? "page" : undefined} title={i.hint} data-flip={i.href} data-sort={sort}
      className={lifted ? "lifted" : undefined} draggable={false} onDragStart={(e) => e.preventDefault()}
      onPointerDown={onDown ? (e) => onDown(e, i.href) : undefined}>
      <Icon name={i.icon} />{i.label}
      {i.count ? <span className="count num">{i.count}</span> : i.state ? <span className={`ndot ${i.state}`} aria-label={i.hint} /> : null}
    </Link>
  );
}

function Fold({ label, items, path, custom, forceOpen, children }: { label?: string; items: Item[]; path: string; custom?: NavCustom; forceOpen: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(() => items.some((i) => active(path, i)));
  const count = items.reduce((s, i) => s + (i.count ?? 0), 0);
  const shown = open || forceOpen;
  return (
    <div className={`nav-group nav-fold${shown ? " open" : ""}`}>
      <button type="button" className="nav-fold-btn" data-flip="more-btn" aria-expanded={shown} onClick={() => setOpen((o) => !o)}>
        <Icon name="grid" />{label}
        {!shown && count ? <span className="count num">{count}</span> : null}
        <Icon name="chevron" size="sm" className="nav-chev" />
      </button>
      <div className="nav-fold-body" inert={!shown}><div data-list="more">{children}{custom && <NavEditor {...custom} variant="rail" />}</div></div>
    </div>
  );
}

/**
 * The sidebar. Long-press a page (about 0.4 s), drag it up or down, let go: the others glide out of the way,
 * and it can move between your pages and "More". Home moves but stays up front. The order is saved per person.
 */
export function NavLinks({ groups, custom }: { groups: NavGroup[]; custom?: NavCustom }) {
  const path = usePathname();
  const router = useRouter();
  const navRef = useRef<HTMLElement>(null);
  const byHref = new Map(groups.flatMap((g) => g.items).map((i) => [i.href, i]));
  const fromProps = (s: List) => (groups.find((g) => g.sort === s)?.items ?? []).map((i) => i.href);
  const [lists, setLists] = useState<Record<List, string[]>>(() => ({ top: fromProps("top"), more: fromProps("more") }));
  const propKey = `${fromProps("top").join()}|${fromProps("more").join()}`;
  useEffect(() => { setLists({ top: fromProps("top"), more: fromProps("more") }); }, [propKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const [dragging, setDragging] = useState<string | null>(null);
  const listsRef = useRef(lists);
  listsRef.current = lists;
  const press = useRef<{ href: string; x: number; y: number; timer: number; el: HTMLElement } | null>(null);
  const drag = useRef<{ href: string; el: HTMLElement; grab: number; natural: number; ty: number; y: number; start: string } | null>(null);
  const flipFrom = useRef<Map<string, number> | null>(null);
  const suppressClick = useRef(false);

  /** Positions of everything that can move, so a reorder can animate from where things were (FLIP). */
  const snapshot = () => {
    const m = new Map<string, number>();
    navRef.current?.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => { if (el.dataset.flip !== drag.current?.href) m.set(el.dataset.flip!, el.getBoundingClientRect().top); });
    return m;
  };
  const place = () => { const d = drag.current; if (d) { d.ty = d.y - d.grab - d.natural; d.el.style.transform = `translateY(${d.ty}px) scale(1.02)`; } };

  // After a reorder: glide everything from its old spot, and keep the lifted item under the pointer.
  useLayoutEffect(() => {
    const before = flipFrom.current; flipFrom.current = null;
    const d = drag.current;
    if (d) {
      const el = navRef.current?.querySelector<HTMLElement>(`[data-flip="${CSS.escape(d.href)}"]`);
      if (el && el !== d.el) { d.el = el; d.natural = el.getBoundingClientRect().top; } // moved to the other list: a new element
      else if (el) d.natural = el.getBoundingClientRect().top - d.ty;
      place();
    }
    if (!before || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    navRef.current?.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => {
      const was = before.get(el.dataset.flip!);
      if (was === undefined || el.dataset.flip === d?.href) return;
      const dy = was - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 0.5) el.animate([{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }], { duration: 240, easing: GLIDE });
    });
  }, [lists]);

  /** Where the pointer would drop the lifted item: which list, at which position. */
  const reorder = useCallback((y: number) => {
    const d = drag.current; const nav = navRef.current;
    if (!d || !nav) return;
    const btn = nav.querySelector<HTMLElement>(".nav-fold-btn");
    const intoMore = d.href !== "/" && !!btn && y > btn.getBoundingClientRect().top + btn.offsetHeight / 2;
    const target: List = intoMore ? "more" : "top";
    const others = [...nav.querySelectorAll<HTMLElement>(`[data-sort="${target}"]`)].filter((el) => el.dataset.flip !== d.href);
    const index = others.filter((el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 < y; }).length;
    setLists((cur) => {
      const next = { top: cur.top.filter((h) => h !== d.href), more: cur.more.filter((h) => h !== d.href) };
      next[target].splice(index, 0, d.href);
      if (next.top.join() === cur.top.join() && next.more.join() === cur.more.join()) return cur;
      flipFrom.current = snapshot();
      return next;
    });
  }, []);

  const save = useCallback(async (next: Record<List, string[]>) => {
    await fetch("/api/me/nav", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ pins: next.top, more: next.more }) }).catch(() => null);
    router.refresh();
  }, [router]);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const p = press.current;
      if (p) { if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > SLOP) { clearTimeout(p.timer); press.current = null; } return; }
      const d = drag.current; if (!d) return;
      e.preventDefault();
      d.y = e.clientY; place(); reorder(e.clientY);
    };
    const up = () => {
      const p = press.current;
      if (p) { clearTimeout(p.timer); press.current = null; return; }
      const d = drag.current; if (!d) return;
      drag.current = null;
      suppressClick.current = true; setTimeout(() => { suppressClick.current = false; }, 60);
      // Settle into place.
      d.el.style.transition = `transform .22s ${GLIDE}`;
      d.el.style.transform = "";
      setTimeout(() => { d.el.style.transition = ""; }, 240);
      setDragging(null);
      const cur = listsRef.current;
      if (`${cur.top.join()}|${cur.more.join()}` !== d.start) void save(cur);
    };
    // While an item is lifted, a finger must drag it, not scroll the page.
    const touch = (e: TouchEvent) => { if (drag.current) e.preventDefault(); };
    const click = (e: MouseEvent) => { if (suppressClick.current) { e.preventDefault(); e.stopPropagation(); } };
    const menu = (e: Event) => { if (press.current || drag.current) e.preventDefault(); };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    document.addEventListener("touchmove", touch, { passive: false });
    document.addEventListener("click", click, true);
    document.addEventListener("contextmenu", menu, true);
    return () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      document.removeEventListener("touchmove", touch); document.removeEventListener("click", click, true); document.removeEventListener("contextmenu", menu, true);
    };
  }, [reorder, save]);

  const onDown = (e: React.PointerEvent<HTMLAnchorElement>, href: string) => {
    if (e.button !== 0 || drag.current) return;
    const el = e.currentTarget;
    const x = e.clientX, y = e.clientY;
    const timer = window.setTimeout(() => {
      press.current = null;
      const r = el.getBoundingClientRect();
      drag.current = { href, el, grab: y - r.top, natural: r.top, ty: 0, y, start: `${lists.top.join()}|${lists.more.join()}` };
      navigator.vibrate?.(8);
      setDragging(href);
      place();
    }, HOLD_MS);
    press.current = { href, x, y, timer, el };
  };

  const rows = (s: List) => lists[s].flatMap((h) => {
    const i = byHref.get(h);
    return i ? [<Row key={h} i={i} path={path} sort={s} lifted={dragging === h} onDown={onDown} />] : [];
  });

  return (
    <nav className={`nav${dragging ? " sorting" : ""}`} ref={navRef}>
      {groups.map((g, gi) => g.sort === "top" ? (
        <div key={gi} className="nav-group" data-list="top">{rows("top")}</div>
      ) : g.sort === "more" ? (
        <Fold key={gi} label={g.label} items={lists.more.flatMap((h) => byHref.get(h) ?? [])} path={path} custom={custom} forceOpen={!!dragging}>{rows("more")}</Fold>
      ) : g.fold ? (
        <Fold key={gi} label={g.label} items={g.items} path={path} custom={custom} forceOpen={false}>{g.items.map((i) => <Row key={i.href} i={i} path={path} />)}</Fold>
      ) : (
        <div key={gi} className="nav-group">
          {g.label && <span className="nav-label" data-flip={`label-${gi}`}>{g.label}</span>}
          {g.items.map((i) => <Row key={i.href} i={i} path={path} />)}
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
