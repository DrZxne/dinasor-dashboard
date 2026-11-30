import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath, verifySession, SESSION_COOKIE, absoluteUrl } from "./lib/session";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/_next/") || isPublicPath(pathname)) return NextResponse.next();
  const ok = await verifySession(process.env.SESSION_SECRET ?? "", req.cookies.get(SESSION_COOKIE)?.value);
  if (ok) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.redirect(absoluteUrl(req, "/login"));
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
