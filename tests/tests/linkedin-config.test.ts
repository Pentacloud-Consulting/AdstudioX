import assert from "node:assert/strict";
import { test } from "vitest";
import { getLinkedInAppConfig } from "../../src/Backend/lib/linkedin/config";

test("LinkedIn OAuth rejects placeholder client IDs without exposing their value", () => {
  const previousClientId = process.env.LINKEDIN_ADS_CLIENT_ID;
  process.env.LINKEDIN_ADS_CLIENT_ID = "your_client_id_here";

  try {
    assert.throws(
      () => getLinkedInAppConfig("ads"),
      (error: unknown) =>
        error instanceof Error &&
        error.message.includes("LINKEDIN_ADS_CLIENT_ID") &&
        !error.message.includes("your_client_id_here")
    );
  } finally {
    if (previousClientId === undefined) {
      delete process.env.LINKEDIN_ADS_CLIENT_ID;
    } else {
      process.env.LINKEDIN_ADS_CLIENT_ID = previousClientId;
    }
  }
});
