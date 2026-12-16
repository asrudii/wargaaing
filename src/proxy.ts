import { type NextRequest, NextResponse } from "next/server";

/**
 * Root redirect for signed-in users, decided at the edge. (Next 16 renamed the
 * `middleware` convention to `proxy`.)
 *
 * The redirect used to live in the page itself, which meant awaiting `auth()`
 * (and a Sheets read in the JWT callback) before the browser got any HTML —
 * that wait is the blank screen on first open. Here it's a 307 issued from the
 * session cookie alone, so nothing renders until the real destination does.
 *
 * ponytail: presence check only, no signature verification — the cookie is not
 * trusted for access, it only picks a destination. `(app)/layout.tsx` still
 * runs the real `auth()` gate and bounces invalid sessions to /masuk.
 */
export default function proxy(req: NextRequest) {
	const hasSession =
		req.cookies.has("authjs.session-token") ||
		req.cookies.has("__Secure-authjs.session-token");
	if (hasSession) {
		return NextResponse.redirect(new URL("/dashboard", req.url));
	}
	return NextResponse.next();
}

export const config = { matcher: "/" };
