import { start } from "./app.js";
import { readConfig } from "./config.js";

const { port, stop } = await start(readConfig(process.env));
console.log(`Quire live server on port ${port}`);

// Render asks nicely before it replaces the server. Pages reconnect by themselves.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => void stop().then(() => process.exit(0)));
}
