import { describe, expect, it, beforeEach } from "vitest";
import {
  assertSameOrigin,
  assertRateLimit,
  clientIp,
  guardExpensivePost,
  hasOversizedBody,
  __resetRateLimitBucketsForTests,
} from "./http";

function req(init: { origin?: string; referer?: string; host?: string; ip?: string; realIp?: string; contentLength?: string } = {}): Request {
  const headers = new Headers();
  headers.set("host", init.host ?? "veritas-engine-woad.vercel.app");
  if (init.origin) headers.set("origin", init.origin);
  if (init.referer) headers.set("referer", init.referer);
  if (init.ip) headers.set("x-forwarded-for", init.ip);
  if (init.realIp) headers.set("x-real-ip", init.realIp);
  if (init.contentLength) headers.set("content-length", init.contentLength);
  return new Request("https://veritas-engine-woad.vercel.app/api/run", { method: "POST", headers });
}

describe("clientIp", () => {
  it("prefers x-real-ip and ignores spoofed leftmost XFF hops", () => {
    expect(clientIp(req({ realIp: "203.0.113.9", ip: "1.2.3.4, 5.6.7.8" }))).toBe("203.0.113.9");
    expect(clientIp(req({ ip: "1.2.3.4, 5.6.7.8" }))).toBe("5.6.7.8");
    expect(clientIp(req())).toBe("unknown");
  });
});

describe("hasOversizedBody", () => {
  it("flags bodies over the cap and allows normal requests", () => {
    expect(hasOversizedBody(req({ contentLength: "16385" }))).toBe(true);
    expect(hasOversizedBody(req({ contentLength: "2048" }))).toBe(false);
    expect(hasOversizedBody(req())).toBe(false);
  });
});

describe("assertSameOrigin", () => {
  it("allows matching Origin", () => {
    expect(assertSameOrigin(req({ origin: "https://veritas-engine-woad.vercel.app" })).ok).toBe(true);
  });

  it("rejects cross-origin Origin", () => {
    const r = assertSameOrigin(req({ origin: "https://evil.example" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(403);
  });

  it("allows missing Origin (non-browser / same-site)", () => {
    expect(assertSameOrigin(req({})).ok).toBe(true);
  });

  it("rejects mismatched Referer when Origin absent", () => {
    const r = assertSameOrigin(req({ referer: "https://evil.example/x" }));
    expect(r.ok).toBe(false);
  });
});

describe("assertRateLimit", () => {
  beforeEach(() => {
    __resetRateLimitBucketsForTests();
  });

  it("allows up to 10 requests per IP per minute", () => {
    for (let i = 0; i < 10; i++) {
      expect(assertRateLimit(req({ ip: "1.2.3.4" })).ok).toBe(true);
    }
    const blocked = assertRateLimit(req({ ip: "1.2.3.4" }));
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.status).toBe(429);
  });

  it("isolates buckets by IP", () => {
    for (let i = 0; i < 10; i++) assertRateLimit(req({ ip: "10.0.0.1" }));
    expect(assertRateLimit(req({ ip: "10.0.0.2" })).ok).toBe(true);
  });
});

describe("guardExpensivePost", () => {
  beforeEach(() => __resetRateLimitBucketsForTests());

  it("combines origin + rate limit", () => {
    expect(guardExpensivePost(req({ origin: "https://veritas-engine-woad.vercel.app", ip: "9.9.9.9" })).ok).toBe(
      true,
    );
    expect(guardExpensivePost(req({ origin: "https://evil.example", ip: "9.9.9.9" })).ok).toBe(false);
  });
});
