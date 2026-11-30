import { NextResponse } from "next/server";
import { SESSION_COOKIE, absoluteUrl } from "@/lib/session";

/** Works from a plain form (redirects to /login) and from fetch. */
export async function POST(req: Request) {
  const res = NextResponse.redirect(absoluteUrl(req, "/login"), 303);
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
