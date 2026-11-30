/**
 * Decides which Tailscale ports Dinasor uses, from `tailscale serve status --json`, without touching anything else.
 * Private UI: 7443 (tailnet only). Public Funnel: 8443, or 10000 if 8443 belongs to another project (Funnel allows only 443/8443/10000).
 * Commands only ever ADD handlers for our own ports; never reset/off/clear.
 */
export type TailscalePlan = { privatePort: 7443; funnelPort: 8443 | 10000; commands: string[][] };

type Status = { TCP?: Record<string, unknown>; Web?: Record<string, { Handlers?: Record<string, { Proxy?: string }> }> };

export function planTailscale(statusJson: unknown, appPort: number): TailscalePlan | { error: string } {
  const s = (statusJson ?? {}) as Status;
  const app = `http://127.0.0.1:${appPort}`;
  const handlers = (port: number) =>
    Object.entries(s.Web ?? {}).filter(([k]) => k.endsWith(`:${port}`)).flatMap(([, v]) => Object.entries(v.Handlers ?? {}));
  const used = (port: number) => String(port) in (s.TCP ?? {}) || handlers(port).length > 0;
  // A port is ours if every handler on it points at our app.
  const ours = (port: number) => handlers(port).length > 0 && handlers(port).every(([, h]) => h.Proxy?.startsWith(app));
  const free = (port: number) => !used(port) || ours(port);

  if (!free(7443)) return { error: "Port 7443 is already used by another Tailscale service; Dinasor will not change it." };
  const funnelPort = free(8443) ? 8443 : free(10000) ? 10000 : null;
  if (!funnelPort) return { error: "Funnel ports 8443 and 10000 are both used by other projects; free one of them first." };

  return {
    privatePort: 7443,
    funnelPort,
    commands: [
      ["serve", "--bg", "--https=7443", app],
      ["funnel", "--bg", `--https=${funnelPort}`, "--set-path=/media", `${app}/media`],
      ["funnel", "--bg", `--https=${funnelPort}`, "--set-path=/hooks", `${app}/hooks`],
    ],
  };
}
