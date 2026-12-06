/** Team-wide product settings (override with env vars). */
export const responseTargetMinutes = () => Number(process.env.RESPONSE_TARGET_MINUTES ?? 15);
