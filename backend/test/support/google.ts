import "./environment.js";

import { createSign, generateKeyPairSync, type KeyObject } from "node:crypto";

import { OAuth2Client } from "google-auth-library";

const KEY_ID = "test-key";
const HOUR_SECONDS = 60 * 60;

const googleKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });

/** A key that Google does not know. */
export const strangerKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;

// The app checks tokens as always, but against the key above instead of Google's own.
OAuth2Client.prototype.getFederatedSignonCertsAsync = async () => ({
  certs: { [KEY_ID]: googleKeys.publicKey.export({ type: "spki", format: "pem" }) },
  format: "PEM" as never,
});

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** The token that "Continue with Google" hands over for these claims. */
export const googleToken = (
  claims: Record<string, unknown>,
  {
    key = googleKeys.privateKey,
    algorithm = "RS256",
  }: { key?: KeyObject; algorithm?: string } = {},
) => {
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = encode({ alg: algorithm, kid: KEY_ID, typ: "JWT" });
  const payload = encode({
    iss: "https://accounts.google.com",
    aud: process.env.GOOGLE_CLIENT_ID,
    iat: issuedAt,
    exp: issuedAt + HOUR_SECONDS,
    email_verified: true,
    ...claims,
  });
  const signature =
    algorithm === "none"
      ? ""
      : createSign("RSA-SHA256").update(`${header}.${payload}`).sign(key, "base64url");

  return `${header}.${payload}.${signature}`;
};
