import {
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_WINDOW_MS,
} from "../config/constants";
import { MongoConnectorError } from "../utils/errors";
import { consumeRateLimitToken } from "../../shared/rateLimit.middleware";

export function enforceRateLimit(
  orgId: string,
  routeKey: "connect" | "test",
  maxRequests: number = RATE_LIMIT_MAX_REQUESTS,
  windowMs: number = RATE_LIMIT_WINDOW_MS
): void {
  const { allowed } = consumeRateLimitToken({
    key: `mongodb:${orgId}:${routeKey}`,
    maxRequests,
    windowMs,
  });

  if (!allowed) {
    throw new MongoConnectorError(
      "RATE_LIMITED",
      429,
      "Too many connection requests. Please wait a minute before trying again."
    );
  }
}
