export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureBackgroundSchedulerStarted } = await import(
      "@/Backend/Publisher/scheduler"
    );
    ensureBackgroundSchedulerStarted();
  }
}

