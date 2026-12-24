import type { CookieOptions, NextFunction, Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import { authService, type Login } from "../services/auth.service.js";
import { ApiError } from "../utils/api-error.js";
import { getClientUrl } from "../utils/client-url.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set when the visitor is signed in. */
      login?: Login;
    }
  }
}

const isHttps = () => getClientUrl().startsWith("https://");

/** Browsers accept the `__Host-` name only for a secure cookie of exactly this host. */
const cookieName = () => (isHttps() ? "__Host-login" : "login");

const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: isHttps(),
  sameSite: "lax",
  path: "/",
});

/** As long as a login can last at most; the server ends unused ones earlier. */
const COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export const setLoginCookie = (res: Response, token: string) =>
  res.cookie(cookieName(), token, { ...cookieOptions(), maxAge: COOKIE_MAX_AGE_MS });

export const clearLoginCookie = (res: Response) => res.clearCookie(cookieName(), cookieOptions());

export const readLoginToken = (req: Request) => {
  const prefix = `${cookieName()}=`;
  const token = req
    .header("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);

  return token || undefined;
};

export const userIdOf = (req: Request) => (req.login ? String(req.login.user._id) : undefined);

/**
 * Finds out who is asking. Visitors who are not signed in go on as guests.
 */
export const loadLogin = async (req: Request, res: Response, next: NextFunction) => {
  const token = readLoginToken(req);

  if (token) {
    req.login = (await authService.getLogin(token)) ?? undefined;

    if (!req.login) clearLoginCookie(res);
  }

  next();
};

export const requireLogin =
  (message = "Please sign in") =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.login) throw new ApiError(StatusCodes.UNAUTHORIZED, message);

    next();
  };
