import { createHash, randomBytes } from "crypto";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";

import { redisClient } from "../config/redis.js";
import type { UserDocument } from "../models/user.model.js";
import { isDuplicateKeyError, userRepository } from "../repositories/index.js";
import { ApiError } from "../utils/api-error.js";
import { verifyGoogleToken, type GoogleIdentity } from "../utils/google-token.js";
import {
  hashPassword,
  MAX_PASSWORD_LENGTH,
  passwordProblem,
  verifyNothing,
  verifyPassword,
} from "../utils/password.js";
import { HOUR, MINUTE, useLimit } from "../utils/request-limit.js";

const DAY = 24 * HOUR;

/** A sign-in ends after a week without use, and after a month in any case. */
export const LOGIN_IDLE_SECONDS = 7 * DAY;
const LOGIN_MAX_AGE_MS = 30 * DAY * 1000;

/** Every attempt counts, right or wrong, so parallel guesses cannot slip through. */
const TRIES_PER_EMAIL_AND_VISITOR = {
  name: "login-email-visitor",
  limit: 10,
  windowSeconds: 15 * MINUTE,
};
const TRIES_PER_EMAIL = { name: "login-email", limit: 100, windowSeconds: HOUR };

export type LoginMethod = "google" | "password";

export interface Login {
  user: UserDocument;
  method: LoginMethod;
}

interface StoredLogin {
  userId: string;
  method: LoginMethod;
  /** `loginVersion` of the user when the password or Google token was checked. */
  version: number;
  createdAt: number;
}

/**
 * Google login for an address that already has a password account. Nobody ever
 * checked who created that account, so its password has to be entered once
 * before Google is connected to it.
 */
export class PasswordRequiredError extends ApiError {
  readonly code = "password_required";

  constructor(readonly details: { canStartFresh: boolean }) {
    super(StatusCodes.CONFLICT, "This email address already has an account with a password.");
  }
}

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ error: "Enter a valid email address" }));

const passwordField = z.string().min(1, "Enter your password").max(MAX_PASSWORD_LENGTH);

const registerSchema = z.strictObject({
  name: z.string().trim().min(1, "Enter your name").max(80),
  email: emailField,
  password: z.string(),
});

const passwordLoginSchema = z.strictObject({ email: emailField, password: passwordField });

const googleLoginSchema = z.strictObject({
  credential: z.string().min(1).max(5000),
  password: passwordField.optional(),
  startFresh: z.boolean().optional(),
});

const changePasswordSchema = z.strictObject({
  currentPassword: passwordField,
  newPassword: z.string(),
});

/** Rules without a message of their own are only broken by requests that the website never sends. */
const parse = <T>(schema: z.ZodType<T>, input: unknown): T => {
  const result = schema.safeParse(input, { error: () => "Invalid request" });

  if (result.success) return result.data;

  throw new ApiError(StatusCodes.BAD_REQUEST, result.error.issues[0].message);
};

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Only a hash is stored: reading Redis does not give usable logins. */
const loginKey = (token: string) => `login:${sha256(token)}`;

const wrongPassword = () =>
  new ApiError(StatusCodes.UNAUTHORIZED, "The email or password is not right");

const changedMeanwhile = () =>
  new ApiError(StatusCodes.CONFLICT, "Your account has just changed. Please try again.");

const adminEmails = () =>
  new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );

/**
 * Admin rights need a Google login with an address Google vouches for: anyone
 * can create a password account with somebody else's address.
 */
export const isAdmin = ({ user, method }: Login) =>
  method === "google" &&
  user.emailVerified === true &&
  Boolean(user.email) &&
  adminEmails().has(user.email as string);

export class AuthService {
  async register(input: unknown): Promise<Login> {
    const { name, email, password } = parse(registerSchema, input);

    this.assertNewPassword(password, email);

    try {
      const user = await userRepository.create({
        name,
        email,
        passwordHash: await hashPassword(password),
      });

      return { user, method: "password" };
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ApiError(
          StatusCodes.CONFLICT,
          "This email address already has an account. Please sign in instead.",
        );
      }

      throw error;
    }
  }

  async loginWithPassword(input: unknown, visitor: string): Promise<Login> {
    const { email, password } = parse(passwordLoginSchema, input);

    await this.countTry(email, visitor);

    const user = await userRepository.getByEmailWithPassword(email);

    if (!(await this.isPasswordOf(user, password)) || !user) throw wrongPassword();

    return { user, method: "password" };
  }

  async loginWithGoogle(input: unknown, visitor: string): Promise<Login> {
    const { credential, password, startFresh } = parse(googleLoginSchema, input);
    const identity = await verifyGoogleToken(credential);

    const known = await userRepository.getByGoogleSub(identity.sub);

    if (known) return { user: await this.refreshFromGoogle(known, identity), method: "google" };

    const sameEmail = await userRepository.getByEmailWithPassword(identity.email);

    // Another request of the same visitor created or connected it a moment ago.
    if (sameEmail?.googleSub === identity.sub) return { user: sameEmail, method: "google" };

    if (sameEmail?.passwordHash) {
      if (password) {
        await this.countTry(identity.email, visitor);

        return { user: await this.connectGoogle(sameEmail, password, identity), method: "google" };
      }

      if (!startFresh || !identity.ownsEmail) {
        throw new PasswordRequiredError({ canStartFresh: identity.ownsEmail });
      }
    }

    if (sameEmail) {
      if (!identity.ownsEmail) {
        throw new ApiError(
          StatusCodes.CONFLICT,
          "This email address is already used by another account.",
        );
      }

      // The address belongs to this visitor, but the data of the other account may not.
      await userRepository.releaseEmail(String(sameEmail._id), identity.email);
    }

    return { user: await this.createFromGoogle(identity), method: "google" };
  }

  /**
   * Starts a login and returns the secret for the visitor's cookie.
   */
  async startLogin({ user, method }: Login): Promise<string> {
    const token = randomBytes(32).toString("base64url");

    const stored: StoredLogin = {
      userId: String(user._id),
      method,
      version: user.loginVersion ?? 0,
      createdAt: Date.now(),
    };

    await redisClient.set(loginKey(token), JSON.stringify(stored), { EX: LOGIN_IDLE_SECONDS });
    await userRepository.update(stored.userId, { $set: { lastLoginAt: new Date() } });

    return token;
  }

  /**
   * The login behind a cookie, or null. Every use extends it.
   */
  async getLogin(token: string): Promise<Login | null> {
    const raw = await redisClient.getEx(loginKey(token), { EX: LOGIN_IDLE_SECONDS });

    if (!raw) return null;

    const { userId, method, version, createdAt } = JSON.parse(raw) as StoredLogin;
    const user = await userRepository.getById(userId);

    const isValid =
      user && version === (user.loginVersion ?? 0) && Date.now() - createdAt < LOGIN_MAX_AGE_MS;

    if (!isValid) {
      await this.endLogin(token);
      return null;
    }

    return { user, method };
  }

  async endLogin(token: string) {
    await redisClient.del(loginKey(token));
  }

  /**
   * Changes the password and ends every login of the account, on all devices.
   * Returns a new login for the device that asked.
   */
  async changePassword(userId: string, input: unknown, visitor: string): Promise<Login> {
    const { currentPassword, newPassword } = parse(changePasswordSchema, input);
    const user = await userRepository.getByIdWithPassword(userId);

    if (!user?.passwordHash || !user.email) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "This account has no password");
    }

    await this.countTry(user.email, visitor);

    if (!(await this.isPasswordOf(user, currentPassword))) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "The current password is not right");
    }

    this.assertNewPassword(newPassword, user.email);

    const updated = await userRepository.updateAfterPasswordCheck(userId, user.passwordHash, {
      $set: { passwordHash: await hashPassword(newPassword) },
    });

    if (!updated) throw changedMeanwhile();

    return { user: updated, method: "password" };
  }

  /**
   * Remembers the details of an order to prefill the next one.
   */
  async rememberContact(user: UserDocument, { name, phone }: { name: string; phone: string }) {
    await userRepository.update(String(user._id), {
      $set: { phone, ...(user.name ? {} : { name }) },
    });
  }

  /**
   * Whoever created the account may still know its password and be signed in, so
   * both end here: from now on only this Google account opens it.
   */
  private async connectGoogle(
    user: { _id: unknown; passwordHash?: string | null },
    password: string,
    identity: GoogleIdentity,
  ) {
    if (!user.passwordHash || !(await this.isPasswordOf(user, password))) {
      throw new ApiError(StatusCodes.UNAUTHORIZED, "The password is not right");
    }

    const connected = await userRepository.updateAfterPasswordCheck(
      String(user._id),
      user.passwordHash,
      {
        $set: { googleSub: identity.sub, ...this.fromGoogle(identity) },
        $unset: { passwordHash: 1 },
      },
    );

    if (!connected) throw changedMeanwhile();

    return connected;
  }

  private async createFromGoogle(identity: GoogleIdentity) {
    try {
      return await userRepository.create({
        googleSub: identity.sub,
        ...this.fromGoogle(identity),
      });
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;

      // The same visitor signed in twice at once: use the account the other request created.
      const existing = await userRepository.getByGoogleSub(identity.sub);

      // Otherwise somebody registered the address in this very moment.
      if (!existing) throw changedMeanwhile();

      return existing;
    }
  }

  /**
   * Takes over name, picture and address as they are at Google now.
   */
  private async refreshFromGoogle(user: UserDocument, identity: GoogleIdentity) {
    const id = String(user._id);
    const refresh = () => userRepository.update(id, { $set: this.fromGoogle(identity) });

    try {
      return (await refresh()) as UserDocument;
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
    }

    // Another account uses the new address. Keep the old one, unless the new one is surely theirs.
    if (!identity.ownsEmail) {
      const update = { $set: { emailVerified: false } };

      return (await userRepository.update(id, update)) as UserDocument;
    }

    const other = await userRepository.getByEmailWithPassword(identity.email);

    if (other) await userRepository.releaseEmail(String(other._id), identity.email);

    try {
      return (await refresh()) as UserDocument;
    } catch (error) {
      throw isDuplicateKeyError(error) ? changedMeanwhile() : error;
    }
  }

  private fromGoogle({ email, name, picture, ownsEmail }: GoogleIdentity) {
    return {
      email,
      emailVerified: ownsEmail,
      ...(name ? { name: name.slice(0, 80) } : {}),
      ...(picture ? { picture } : {}),
    };
  }

  private async countTry(email: string, visitor: string) {
    const emailHash = sha256(email);

    await useLimit(TRIES_PER_EMAIL_AND_VISITOR, `${emailHash}:${visitor}`);
    await useLimit(TRIES_PER_EMAIL, emailHash);
  }

  private async isPasswordOf(user: { passwordHash?: string | null } | null, password: string) {
    if (user?.passwordHash) return verifyPassword(password, user.passwordHash);

    await verifyNothing(password);
    return false;
  }

  private assertNewPassword(password: string, email: string) {
    const problem = passwordProblem(password, email);

    if (problem) throw new ApiError(StatusCodes.BAD_REQUEST, problem);
  }
}

export const authService = new AuthService();
