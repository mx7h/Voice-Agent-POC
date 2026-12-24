import { StatusCodes } from "http-status-codes";
import { OAuth2Client } from "google-auth-library";

import { ApiError } from "./api-error.js";

export interface GoogleIdentity {
  /** Google's permanent id of the account. The email address can change, this cannot. */
  sub: string;
  email: string;
  name?: string;
  picture?: string;
  /**
   * Google runs this mailbox (Gmail or Workspace), so the visitor surely owns
   * it now. For other addresses Google only checked it once, maybe years ago.
   */
  ownsEmail: boolean;
}

const client = new OAuth2Client();

const refused = () =>
  new ApiError(StatusCodes.UNAUTHORIZED, "Google sign-in did not work. Please try again.");

/**
 * Checks an ID token from the "Continue with Google" button: its signature,
 * that it was issued by Google for this app, and that it has not expired.
 */
export const verifyGoogleToken = async (credential: string): Promise<GoogleIdentity> => {
  const audience = process.env.GOOGLE_CLIENT_ID;

  if (!audience) {
    throw new ApiError(StatusCodes.SERVICE_UNAVAILABLE, "Google sign-in is not set up");
  }

  const ticket = await client.verifyIdToken({ idToken: credential, audience }).catch((error) => {
    console.warn("[GOOGLE SIGN-IN REFUSED]", (error as Error).message.slice(0, 80));
    throw refused();
  });

  const claims = ticket.getPayload();

  if (!claims?.sub || !claims.email || claims.email_verified !== true) throw refused();

  const email = claims.email.trim().toLowerCase();

  return {
    sub: claims.sub,
    email,
    name: claims.name,
    picture: claims.picture,
    ownsEmail: email.endsWith("@gmail.com") || Boolean(claims.hd),
  };
};
