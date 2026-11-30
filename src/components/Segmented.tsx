import Link from "next/link";

type Item = { label: string; href: string; active: boolean };

/** iOS-style segmented control; the thumb slides to the active segment (CSS only). */
export function Segmented({ items, label }: { items: Item[]; label?: string }) {
  const i = Math.max(0, items.findIndex((x) => x.active));
  return (
    <nav className="segmented" aria-label={label} style={{ ["--n" as string]: items.length, ["--i" as string]: i }}>
      {items.map((x) => <Link key={x.href} href={x.href} aria-current={x.active ? "page" : undefined} scroll={false}>{x.label}</Link>)}
    </nav>
  );
}
