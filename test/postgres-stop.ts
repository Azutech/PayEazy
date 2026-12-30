export default async function stop() {
  const { __postgres } = globalThis as unknown as {
    __postgres?: { stop(): Promise<void> };
  };
  await __postgres?.stop();
}
