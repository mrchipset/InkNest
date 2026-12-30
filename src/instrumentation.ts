export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { config } = await import("./core/config");
    config();
    const { startScheduler } = await import("./modules/operations/scheduler");
    startScheduler();
  }
}
