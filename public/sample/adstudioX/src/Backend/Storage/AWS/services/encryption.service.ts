import type { SharedEncryptedPayload } from "../../shared/types";
import {
  SharedEncryptionError,
  decryptJsonSecret,
  encryptJsonSecret,
} from "../../shared/encryption.service";
import type { AwsSecretCredentials } from "../types/aws.types";
import { AwsConnectorError } from "../utils/errors";

export function encryptAwsCredentials(
  credentials: AwsSecretCredentials
): SharedEncryptedPayload {
  try {
    return encryptJsonSecret<AwsSecretCredentials>(credentials);
  } catch (err) {
    if (err instanceof SharedEncryptionError) {
      throw new AwsConnectorError("INVALID_INPUT", 500, err.message);
    }
    throw err;
  }
}

export function decryptAwsCredentials(
  payload: SharedEncryptedPayload
): AwsSecretCredentials {
  try {
    return decryptJsonSecret<AwsSecretCredentials>(payload);
  } catch (err) {
    if (err instanceof SharedEncryptionError) {
      throw new AwsConnectorError("ACCESS_DENIED", 500, err.message);
    }
    throw err;
  }
}
