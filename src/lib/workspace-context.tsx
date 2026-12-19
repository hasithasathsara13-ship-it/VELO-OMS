"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ACTIVE_SHOP_COOKIE,
  mergeMemberships,
  resolveActiveOrganization,
  type OrganizationEntitlement,
} from "@/lib/auth-org";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export interface WorkspaceUser {
  id: string;
  email: string;
  fullName: string;
  providers: string[];
  isSuperAdmin: boolean;
}

interface WorkspaceContextValue {
  authenticated: boolean;
  mode: "live" | "demo";
  user: WorkspaceUser | null;
  organizations: OrganizationEntitlement[];
  activeShopId: string | null;
  activeOrganization: OrganizationEntitlement | null;
  loading: boolean;
  switchingOrg: boolean;
  switchOrganization: (shopId: string) => Promise<void>;
  addLinkedOrganizations: (orgs: OrganizationEntitlement[], switchToFirst?: boolean) => void;
  refreshWorkspace: () => Promise<void>;
  signOut: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const LOCAL_STORAGE_SHOP_KEY = "velo_active_shop_id";

function persistShopCookieClient(shopId: string) {
  if (typeof document !== "undefined") {
    document.cookie = `${ACTIVE_SHOP_COOKIE}=${encodeURIComponent(shopId)}; path=/; max-age=31536000; samesite=lax`;
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCAL_STORAGE_SHOP_KEY, shopId);
    } catch {
      // Ignore storage quota / private mode errors
    }
  }
}

function readStoredShopId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LOCAL_STORAGE_SHOP_KEY);
  } catch {
    return null;
  }
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState(false);
  const [mode, setMode] = useState<"live" | "demo">("demo");
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [organizations, setOrganizations] = useState<OrganizationEntitlement[]>([]);
  const [activeShopId, setActiveShopId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingOrg, setSwitchingOrg] = useState(false);

  const fetchedOnceRef = useRef(false);

  const fetchWorkspaceContext = useCallback(async () => {
    try {
      const res = await fetch("/api/workspace/context", {
        method: "GET",
        cache: "no-store",
      });
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const data = await res.json();
      const orgs: OrganizationEntitlement[] = Array.isArray(data.organizations)
        ? data.organizations
        : [];
      const storedShopId = readStoredShopId();
      const preferredShopId = data.activeShopId || storedShopId;
      const resolved = resolveActiveOrganization(orgs, preferredShopId);

      setAuthenticated(Boolean(data.authenticated));
      setMode(data.mode === "live" ? "live" : "demo");
      setUser(data.user ?? null);
      setOrganizations(orgs);
      setActiveShopId(resolved?.shopId ?? null);

      if (resolved?.shopId) {
        persistShopCookieClient(resolved.shopId);
      }
    } catch {
      // Keep previous cached state on transient network error
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch workspace metadata once at app root — never re-fetched on sidebar route transitions
  useEffect(() => {
    if (fetchedOnceRef.current) return;
    fetchedOnceRef.current = true;
    void fetchWorkspaceContext();
  }, [fetchWorkspaceContext]);

  // Listen to Supabase auth state transitions (login/logout)
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "TOKEN_REFRESHED") {
        void fetchWorkspaceContext();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchWorkspaceContext]);

  const switchOrganization = useCallback(
    async (shopId: string) => {
      if (!shopId || shopId === activeShopId) return;
      setSwitchingOrg(true);
      // Optimistically switch active shop_id immediately
      setActiveShopId(shopId);
      persistShopCookieClient(shopId);

      try {
        await fetch("/api/workspace/context", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ shopId }),
        });
      } finally {
        setSwitchingOrg(false);
        router.refresh();
      }
    },
    [activeShopId, router]
  );

  const addLinkedOrganizations = useCallback(
    (incoming: OrganizationEntitlement[], switchToFirst = false) => {
      setOrganizations((prev) => {
        const merged = mergeMemberships(prev, incoming);
        if (switchToFirst && incoming[0]?.shopId) {
          setActiveShopId(incoming[0].shopId);
          persistShopCookieClient(incoming[0].shopId);
          void fetch("/api/workspace/context", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ shopId: incoming[0].shopId }),
          });
        } else if (!activeShopId && merged[0]?.shopId) {
          setActiveShopId(merged[0].shopId);
          persistShopCookieClient(merged[0].shopId);
        }
        return merged;
      });
    },
    [activeShopId]
  );

  const signOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => null);
    }
    setAuthenticated(false);
    setUser(null);
    setOrganizations([]);
    setActiveShopId(null);
    router.replace("/login");
    router.refresh();
  }, [router]);

  const activeOrganization = useMemo(
    () => resolveActiveOrganization(organizations, activeShopId),
    [organizations, activeShopId]
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      authenticated,
      mode,
      user,
      organizations,
      activeShopId: activeOrganization?.shopId ?? activeShopId,
      activeOrganization,
      loading,
      switchingOrg,
      switchOrganization,
      addLinkedOrganizations,
      refreshWorkspace: fetchWorkspaceContext,
      signOut,
    }),
    [
      authenticated,
      mode,
      user,
      organizations,
      activeOrganization,
      activeShopId,
      loading,
      switchingOrg,
      switchOrganization,
      addLinkedOrganizations,
      fetchWorkspaceContext,
      signOut,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used inside WorkspaceProvider");
  }
  return ctx;
}
