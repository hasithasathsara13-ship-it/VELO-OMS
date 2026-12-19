export const VELO_SESSION_COOKIE = "velo_session";

export interface LocalSessionUser {
  id: string;
  email: string;
  fullName: string;
  providers: string[];
  isSuperAdmin: boolean;
  shopIds?: string[];
  veloBusinessName?: string;
  veloWorkspaceId?: string;
  veloUserId?: string;
  exp: number;
}

export function getConfiguredAdminCredentials(): { email: string; password: string } {
  return {
    email: (process.env.VELO_ADMIN_EMAIL || "admin@gmail.com").trim().toLowerCase(),
    password: process.env.VELO_ADMIN_PASSWORD || "123456",
  };
}

export function isMatchingAdminCredentials(email: string, password: string): boolean {
  const creds = getConfiguredAdminCredentials();
  return email.trim().toLowerCase() === creds.email && password === creds.password;
}

function getSessionSecret(): string {
  return (
    process.env.VELO_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "velo-oms-local-session-secret-v1"
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function computeHmacHex(message: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return toBase64Url(new Uint8Array(sigBuffer));
}

export async function signLocalSessionToken(
  user: Omit<LocalSessionUser, "exp">,
  ttlSeconds = 60 * 60 * 24 * 7
): Promise<string> {
  const payload: LocalSessionUser = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encodedPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await computeHmacHex(encodedPayload, getSessionSecret());
  return `${encodedPayload}.${sig}`;
}

export async function verifyLocalSessionToken(
  token: string | null | undefined
): Promise<LocalSessionUser | null> {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encodedPayload, sig] = parts;
  if (!encodedPayload || !sig) return null;

  try {
    const expectedSig = await computeHmacHex(encodedPayload, getSessionSecret());
    if (sig.length !== expectedSig.length) return null;
    // Constant-time string comparison
    let mismatch = 0;
    for (let i = 0; i < sig.length; i++) {
      mismatch |= sig.charCodeAt(i) ^ expectedSig.charCodeAt(i);
    }
    if (mismatch !== 0) return null;

    const jsonStr = new TextDecoder().decode(fromBase64Url(encodedPayload));
    const parsed = JSON.parse(jsonStr) as LocalSessionUser;
    if (!parsed || typeof parsed.exp !== "number" || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (!parsed.id || !parsed.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function deriveDisplayName(fullName?: string | null, email?: string | null): string {
  const cleanName = fullName?.trim();
  if (cleanName) return cleanName;
  if (email && email.includes("@")) {
    const prefix = email.split("@")[0].replace(/[._-]+/g, " ").trim();
    if (prefix) {
      return prefix
        .split(" ")
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
    }
  }
  return "Merchant";
}
