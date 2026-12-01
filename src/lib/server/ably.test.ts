import { afterEach, describe, expect, it, vi } from "vitest";
import { commentStream, notifyFieldComment } from "./ably";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Ably-Projektkanäle", () => {
  it("verbindet ohne konfigurierte Integration keinen Dienst", async () => {
    vi.stubEnv("ABLY_API_KEY", "");
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    expect(await commentStream("p1")).toBeNull();
    await notifyFieldComment("p1");
    expect(request).not.toHaveBeenCalled();
  });

  it("erteilt nur Leserechte für den Projektkanal und versendet keine Kommentartexte", async () => {
    vi.stubEnv("ABLY_API_KEY", "example.test:fixture");
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json({ token: "fixture-token" }))
      .mockResolvedValueOnce(new Response(null, { status: 201 }));
    vi.stubGlobal("fetch", request);
    const stream = new URL((await commentStream("p1"))!);
    expect(stream.searchParams.get("accessToken")).toBe("fixture-token");
    expect(stream.searchParams.get("channels")).toBe("project-comments:p1");
    const requestBody = JSON.parse(request.mock.calls[0][1].body);
    expect(JSON.parse(requestBody.capability)).toEqual({ "project-comments:p1": ["subscribe"] });
    expect(requestBody.ttl).toBe(300_000);
    await notifyFieldComment("p1");
    expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({ name: "field-comment" });
  });
});
