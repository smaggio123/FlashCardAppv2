import { NextResponse, type NextRequest } from "next/server";
import { decideAccess, SESSION_COOKIES } from "@/lib/auth/route-access";

// Sends logged-out visitors to /login for every page except the public ones
// (see src/lib/auth/route-access.ts). This is an optimistic, cookie-only
// check; pages and server actions still verify the session themselves.
export function proxy(request: NextRequest) {
  const hasSessionCookie = SESSION_COOKIES.some((name) =>
    request.cookies.has(name),
  );
  const access = decideAccess(request.nextUrl, hasSessionCookie);

  switch (access.action) {
    case "allow":
      return NextResponse.next();
    case "unauthorized":
      return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    case "redirect":
      return NextResponse.redirect(new URL(access.location, request.url));
  }
}

export const config = {
  // Skip Auth.js's own routes and static files. Without this, the proxy
  // would also gate CSS, JS and images on the login page.
  matcher: [
    "/((?!api/auth(?:/|$)|_next/static|_next/image|favicon\\.ico|sitemap\\.xml|robots\\.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
