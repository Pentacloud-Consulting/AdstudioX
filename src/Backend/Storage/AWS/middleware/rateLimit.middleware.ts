import {
  RATE_LIMIT_MAX_REQUESTS,
  RATE_LIMIT_WINDOW_MS,
} from "../config/constants";
import { AwsConnectorError } from "../utils/errors";
import { consumeRateLimitToken } from "../../shared/rateLimit.middleware";

export function enforceRateLimit(
  orgId: string,
  routeKey: "connect" | "test",
  maxRequests: number = RATE_LIMIT_MAX_REQUESTS,
  windowMs: number = RATE_LIMIT_WINDOW_MS
): void {
  const { allowed } = consumeRateLimitToken({
    key: `aws:${orgId}:${routeKey}`,
    maxRequests,
    windowMs,
  });

  if (!allowed) {
    throw new AwsConnectorError(
      "RATE_LIMITED",
      429,
      "Too many AWS S3 verification requests. Wait a minute before trying again."
    );
  }
}
