/**
 * Self-hosted scheduler (use instead of Vercel Cron).
 *   npm run worker
 * Calls the cron endpoints: publish every minute, insights every 6 hours.
 */
import "dotenv/config";

const base = process.env.APP_URL ?? "http://localhost:3000";
const headers = { Authorization: `Bearer ${process.env.CRON_SECRET}` };

async function hit(path: string) {
  try {
    const res = await fetch(`${base}${path}`, { headers });
    const body = await res.text();
    if (!res.ok || body.includes("FAILED")) console.log(new Date().toISOString(), path, res.status, body);
  } catch (err) {
    console.error(new Date().toISOString(), path, (err as Error).message);
  }
}

let ticks = 0;
async function tick() {
  await hit("/api/cron/publish");
  if (ticks % 360 === 0) await hit("/api/cron/insights");
  ticks++;
}

console.log(`Inflow worker → ${base}`);
tick();
setInterval(tick, 60_000);
