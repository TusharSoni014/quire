export type Config = {
  /** Shared with the app, which signs a ticket for everyone who may come in. */
  key: Uint8Array;
  /** The addresses the app is served from. Pages anywhere else can't connect. */
  origins: string[];
  port: number;
};

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const secret = env.LIVE_SECRET ?? "";
  if (secret.length < 32) throw new Error("Set LIVE_SECRET to a random text of at least 32 characters.");
  const origins = (env.APP_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
  if (origins.length === 0) throw new Error("Set APP_ORIGINS to the address of the app.");
  return { key: new TextEncoder().encode(secret), origins, port: Number(env.PORT) || 4000 };
}
