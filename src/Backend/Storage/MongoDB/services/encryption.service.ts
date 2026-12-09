import type { EncryptedPayload } from "../types/mongodb.types";
import { MongoConnectorError } from "../utils/errors";
import {
  SharedEncryptionError,
  decryptSecretString,
  encryptSecretString,
} from "../../shared/encryption.service";

export function encryptConnectionUri(plaintextUri: string): EncryptedPayload {
  try {
    return encryptSecretString(plaintextUri);
  } catch (err) {
    if (err instanceof SharedEncryptionError) {
      throw new MongoConnectorError("NETWORK_BLOCKED", 500, err.message);
    }
    throw err;
  }
}

export function decryptConnectionUri(payload: EncryptedPayload): string {
  try {
    return decryptSecretString(payload);
  } catch (err) {
    if (err instanceof SharedEncryptionError) {
      const code = err.kind === "INTEGRITY" ? "INVALID_URI" : "AUTH_FAILED";
      throw new MongoConnectorError(code, 500, err.message);
    }
    throw err;
  }
}
