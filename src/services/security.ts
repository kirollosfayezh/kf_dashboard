import { api } from "./http";
import type { AdminUser } from "@/store/auth";

/** `GET /admin/auth/me` — the signed-in account plus what the Security screen shows. */
export interface SecurityAccount extends AdminUser {
  recoveryCodesLeft: number;
  passwordChangedAt: string | null;
}

/** How one request from this browser looked to the server (`GET /admin/diagnostics/request-ip`). */
export interface ConnectionInfo {
  ip: string | null;
  ips: string[];
  trustProxyHops: number;
  forwardedFor: string | null;
  cfConnectingIp: string | null;
  trueClientIp: string | null;
  remoteAddress: string | null;
}

export const PASSWORD_MIN_LENGTH = 12;

export const security = {
  account: () => api.get<SecurityAccount>("/admin/auth/me"),
  /** Signs every other device out; the answer carries this device's new session. */
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post<{ token: string; user: AdminUser }>("/admin/auth/password", { currentPassword, newPassword }),
  signOutEverywhere: () => api.post<{ ok: true }>("/admin/auth/logout-all", {}),
  beginTwoStep: () => api.post<{ secret: string; otpauthUrl: string }>("/admin/auth/2fa/setup", {}),
  /** The recovery codes come back here once and are never shown again. */
  enableTwoStep: (code: string) => api.post<{ recoveryCodes: string[] }>("/admin/auth/2fa/enable", { code }),
  disableTwoStep: (password: string, code: string) => api.post<{ ok: true }>("/admin/auth/2fa/disable", { password, code }),
  newRecoveryCodes: (password: string) => api.post<{ recoveryCodes: string[] }>("/admin/auth/2fa/recovery-codes", { password }),
  connection: () => api.get<ConnectionInfo>("/admin/diagnostics/request-ip"),
};

/** "ABCD EFGH IJKL …" — the setup key in groups, the way authenticator apps show it. */
export function groupSecret(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}
