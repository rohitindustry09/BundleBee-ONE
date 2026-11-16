import db from "../db.server";

/**
 * A health check for the host to poll. It answers 200 when the app can reach its database, and 503
 * when it cannot, so a broken deploy is noticed. It reveals nothing about any store.
 */
export const loader = async () => {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Health check failed", error);
    return Response.json({ ok: false }, { status: 503 });
  }
};
