export default async function stop() {
  const { __servers = [] } = globalThis as unknown as {
    __servers?: { stop(): Promise<unknown> }[];
  };
  await Promise.all(__servers.map((server) => server.stop()));
}
