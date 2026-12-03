import { beforeEach, describe, expect, it, vi } from "vitest";

const token = { value: null as string | null };
vi.mock("@/services/session", () => ({
  getToken: () => token.value,
  setToken: (t: string | null) => void (token.value = t),
}));
const disconnectSocket = vi.fn();
vi.mock("@/services/socket", () => ({ disconnectSocket: () => disconnectSocket() }));

class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message);
  }
}
const apiRequest = vi.fn();
vi.mock("@/services/http", () => ({ ApiError, apiRequest: (...args: unknown[]) => apiRequest(...args) }));

const USER = { id: "a1", email: "owner@example.com", name: "Owner", twoFactorEnabled: true };

async function freshStore() {
  vi.resetModules();
  return (await import("./auth")).useAuth;
}

beforeEach(() => {
  token.value = null;
  apiRequest.mockReset();
  disconnectSocket.mockReset();
});

describe("sign-in", () => {
  it("a plain account is signed in by its password", async () => {
    const useAuth = await freshStore();
    apiRequest.mockResolvedValue({ token: "jwt-1", user: { ...USER, twoFactorEnabled: false } });
    expect(await useAuth.getState().login(" owner@example.com ", "pw")).toEqual({ ok: true });
    expect(token.value).toBe("jwt-1");
    expect(apiRequest.mock.calls[0][1].body).toEqual({ email: "owner@example.com", password: "pw" });
  });

  it("with two-step on, the password yields a challenge and no session", async () => {
    const useAuth = await freshStore();
    apiRequest.mockResolvedValue({ twoFactorRequired: true, challenge: "challenge-1" });
    expect(await useAuth.getState().login("owner@example.com", "pw")).toEqual({ ok: false, challenge: "challenge-1" });
    expect(token.value).toBeNull();
    expect(useAuth.getState().user).toBeNull();
  });

  it("the code completes it", async () => {
    const useAuth = await freshStore();
    apiRequest.mockResolvedValue({ token: "jwt-2", user: USER });
    expect(await useAuth.getState().loginWithCode("challenge-1", " 123456 ")).toEqual({ ok: true });
    expect(apiRequest.mock.calls[0]).toEqual([
      "/admin/auth/login/2fa",
      { method: "POST", body: { challenge: "challenge-1", code: "123456" }, auth: false },
    ]);
    expect(token.value).toBe("jwt-2");
    expect(useAuth.getState().user?.twoFactorEnabled).toBe(true);
  });

  it("a wrong code keeps the challenge; an expired challenge sends you back to the password", async () => {
    const useAuth = await freshStore();
    apiRequest.mockRejectedValueOnce(new ApiError("That code is not right.", 400, "INVALID_CODE"));
    expect(await useAuth.getState().loginWithCode("c", "000000")).toEqual({ ok: false, error: "That code is not right.", expired: false });
    apiRequest.mockRejectedValueOnce(new ApiError("That sign-in took too long.", 401));
    expect(await useAuth.getState().loginWithCode("c", "000000")).toEqual({ ok: false, error: "That sign-in took too long.", expired: true });
    apiRequest.mockRejectedValueOnce(new ApiError("Too many wrong codes. Try again in 15 minutes.", 429, "TOO_MANY_CODES"));
    expect((await useAuth.getState().loginWithCode("c", "000000")).ok).toBe(false);
    expect(token.value).toBeNull();
  });

  it("a password change swaps in the new session and drops the old connection", async () => {
    const useAuth = await freshStore();
    apiRequest.mockResolvedValue({ token: "jwt-1", user: USER });
    await useAuth.getState().login("owner@example.com", "pw");
    useAuth.getState().adoptSession({ token: "jwt-new", user: USER });
    expect(token.value).toBe("jwt-new");
    expect(disconnectSocket).toHaveBeenCalledTimes(1);
    expect(useAuth.getState().user?.email).toBe("owner@example.com");
  });
});
