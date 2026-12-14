export type ShareResult = "shared" | "cancelled" | "copied" | "failed";

export type ShareEnv = {
  share?: (d: ShareData) => Promise<void>;
  canShare?: (d: ShareData) => boolean;
  writeText?: (t: string) => Promise<void>;
  fallbackCopy?: (t: string) => boolean;
};

export function watchUrl(origin: string, id: string): string {
  return `${origin.replace(/\/+$/, "")}/watch/${encodeURIComponent(id)}`;
}

function isAbort(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { name?: unknown }).name === "AbortError";
}

async function copy(text: string, env: ShareEnv): Promise<boolean> {
  if (env.writeText) {
    try {
      await env.writeText(text);
      return true;
    } catch {
      // fall through to the fallback
    }
  }
  if (env.fallbackCopy) {
    try {
      return env.fallbackCopy(text) === true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function shareOrCopy(data: { title: string; url: string }, env: ShareEnv): Promise<ShareResult> {
  if (env.share) {
    let allowed = true;
    try {
      allowed = env.canShare ? env.canShare(data) !== false : true;
    } catch {
      allowed = true;
    }
    if (allowed) {
      try {
        await env.share(data);
        return "shared";
      } catch (error) {
        if (isAbort(error)) return "cancelled";
      }
    }
  }
  return (await copy(data.url, env)) ? "copied" : "failed";
}
