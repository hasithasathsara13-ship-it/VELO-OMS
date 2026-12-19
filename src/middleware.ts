import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import {
  evaluateMerchantAccess,
  isProtectedMerchantPath,
  isSuperAdminPath,
  sanitizeRedirectPath,
} from "@/lib/auth-org";
import { VELO_SESSION_COOKIE, verifyLocalSessionToken } from "@/lib/local-auth";
import {
  checkUserIsSuperAdmin,
  fetchUserOrganizationEntitlements,
} from "@/lib/supabase/auth-helpers";

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const isRoot = pathname === "/";
  const isMerchant = isProtectedMerchantPath(pathname);
  const isAdmin = isSuperAdminPath(pathname);
  const isLogin = pathname === "/login";
  const isExpiredPage = pathname === "/subscription-expired";

  // Skip public routes & API routes
  if (!isRoot && !isMerchant && !isAdmin && !isLogin && !isExpiredPage) {
    return NextResponse.next();
  }

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  // 1. Check signed Velo session cookie first (works in local & live environments)
  const localToken = request.cookies.get(VELO_SESSION_COOKIE)?.value;
  const localSession = await verifyLocalSessionToken(localToken);

  if (localSession) {
    if (isRoot) {
      return NextResponse.redirect(
        new URL(localSession.isSuperAdmin ? "/velo-admin" : "/dashboard", request.url)
      );
    }

    if (isLogin) {
      const nextUrl = request.nextUrl.searchParams.get("next");
      const target = nextUrl
        ? sanitizeRedirectPath(nextUrl, localSession.isSuperAdmin ? "/velo-admin" : "/dashboard")
        : localSession.isSuperAdmin
          ? "/velo-admin"
          : "/dashboard";
      return NextResponse.redirect(new URL(target, request.url));
    }

    if (isAdmin && !localSession.isSuperAdmin) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    return response;
  }

  // 2. Check Supabase SSR session when Supabase env vars are configured
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    // No Supabase configured and no valid local session -> enforce /login on all protected paths
    if (isLogin) {
      return response;
    }
    const loginUrl = new URL("/login", request.url);
    if (!isRoot && !isExpiredPage) {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({
          request: {
            headers: request.headers,
          },
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isRoot) {
    if (!user) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    const isSuperAdmin = await checkUserIsSuperAdmin(user, supabase);
    return NextResponse.redirect(
      new URL(isSuperAdmin ? "/velo-admin" : "/dashboard", request.url)
    );
  }

  if (isLogin) {
    if (user) {
      const isSuperAdmin = await checkUserIsSuperAdmin(user, supabase);
      const nextUrl = request.nextUrl.searchParams.get("next");
      const target = nextUrl
        ? sanitizeRedirectPath(nextUrl, isSuperAdmin ? "/velo-admin" : "/dashboard")
        : isSuperAdmin
          ? "/velo-admin"
          : "/dashboard";
      return NextResponse.redirect(new URL(target, request.url));
    }
    return response;
  }

  // Strictly protect /velo-admin for Super Admins only
  if (isAdmin) {
    if (!user) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }

    const isSuperAdmin = await checkUserIsSuperAdmin(user, supabase);
    if (!isSuperAdmin) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    return response;
  }

  // Protect merchant routes: require authentication AND active subscription (unless Super Admin)
  if (isMerchant) {
    if (!user) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }

    const isSuperAdmin = await checkUserIsSuperAdmin(user, supabase);
    if (isSuperAdmin) {
      return response;
    }

    const memberships = await fetchUserOrganizationEntitlements(user.id, supabase);
    const decision = evaluateMerchantAccess({
      isAuthenticated: true,
      isSuperAdmin: false,
      memberships,
    });

    if (!decision.allowed && decision.redirectTo) {
      const redirectUrl = new URL(decision.redirectTo, request.url);
      if (decision.redirectTo === "/login") {
        redirectUrl.searchParams.set("next", `${pathname}${search}`);
      }
      return NextResponse.redirect(redirectUrl);
    }

    return response;
  }

  if (isExpiredPage && !user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
