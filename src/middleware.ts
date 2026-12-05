import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath, verifySession, SESSION_COOKIE, absoluteUrl } from "./lib/session";

/** Changes (POST/PUT/PATCH/DELETE) only from the dashboard's own pages: a link or form on another site can't act as you. */
function crossSite(req: NextRequest): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return false;
  if (req.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  // Behind Tailscale the app may see 127.0.0.1 as its host: the private address counts as ours too.
  const ours = new Set([req.headers.get("x-forwarded-host"), req.headers.get("host")].filter(Boolean) as string[]);
  try { if (process.env.PRIVATE_BASE_URL) ours.add(new URL(process.env.PRIVATE_BASE_URL).host); } catch { /* unset */ }
  try { return !ours.has(new URL(origin).host); } catch { return true; }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/_next/")) return NextResponse.next();
  if (pathname.startsWith("/hooks/")) return NextResponse.next(); // webhooks: checked by their secret
  if (crossSite(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (isPublicPath(pathname)) return NextResponse.next();
  const ok = await verifySession(process.env.SESSION_SECRET ?? "", req.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.redirect(absoluteUrl(req, "/login"));
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
