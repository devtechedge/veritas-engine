import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, buildSecurityHeaders } from "./headers";

describe("buildContentSecurityPolicy", () => {
  it("ships a strict production policy", () => {
    const directives = buildContentSecurityPolicy({ isDev: false }).split("; ");
    expect(directives[0]).toBe("default-src 'self'");
    expect(directives[1]).toBe("script-src 'self' 'unsafe-inline'");
    expect(directives[5]).toBe("connect-src 'self'");
    expect(directives).toContain("frame-ancestors 'none'");
    expect(directives).toContain("object-src 'none'");
    expect(directives).toContain("base-uri 'self'");
  });

  it("enables eval and websockets only in development", () => {
    const directives = buildContentSecurityPolicy({ isDev: true }).split("; ");
    expect(directives[1]).toBe("script-src 'self' 'unsafe-inline' 'unsafe-eval'");
    expect(directives[5]).toBe("connect-src 'self' ws: wss:");
  });
});

describe("buildSecurityHeaders", () => {
  it("ships the complete response header set", () => {
    const headers = Object.fromEntries(
      buildSecurityHeaders({ isDev: false }).map(({ key, value }) => [key, value]),
    );
    expect(headers["Strict-Transport-Security"]).toBe("max-age=63072000; includeSubDomains; preload");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toBe("camera=(), microphone=(), geolocation=()");
    expect(headers["X-DNS-Prefetch-Control"]).toBe("off");
  });
});
