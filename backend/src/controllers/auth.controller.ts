import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";

import {
  clearLoginCookie,
  readLoginToken,
  setLoginCookie,
  userIdOf,
} from "../middleware/login.middleware.js";
import { visitorAddress } from "../middleware/rate-limit.middleware.js";
import { authService, isAdmin, type Login } from "../services/auth.service.js";
import { successResponse } from "../utils/api-response.js";

/**
 * The only shape in which an account leaves the backend.
 */
const toPublicUser = (login: Login) => {
  const { user, method } = login;

  return {
    id: String(user._id),
    name: user.name ?? "",
    email: user.email ?? "",
    phone: user.phone ?? "",
    picture: user.picture ?? null,
    method,
    isAdmin: isAdmin(login),
  };
};

export class AuthController {
  /**
   * GET /api/v1/auth/me  (user is null for guests)
   */
  getMe = async (req: Request, res: Response) => {
    successResponse(res, {
      user: req.login ? toPublicUser(req.login) : null,
      googleClientId: process.env.GOOGLE_CLIENT_ID || null,
    });
  };

  /**
   * POST /api/v1/auth/register  { name, email, password }
   */
  register = async (req: Request, res: Response) => {
    const login = await authService.register(req.body);

    await this.signIn(req, res, login, StatusCodes.CREATED);
  };

  /**
   * POST /api/v1/auth/login  { email, password }
   */
  loginWithPassword = async (req: Request, res: Response) => {
    const login = await authService.loginWithPassword(req.body, visitorAddress(req));

    await this.signIn(req, res, login);
  };

  /**
   * POST /api/v1/auth/google  { credential, password?, startFresh? }
   */
  loginWithGoogle = async (req: Request, res: Response) => {
    const login = await authService.loginWithGoogle(req.body, visitorAddress(req));

    await this.signIn(req, res, login);
  };

  /**
   * POST /api/v1/auth/logout
   */
  logout = async (req: Request, res: Response) => {
    await this.endCurrentLogin(req);
    clearLoginCookie(res);

    successResponse(res, null, "Signed out");
  };

  /**
   * POST /api/v1/auth/password  { currentPassword, newPassword }
   */
  changePassword = async (req: Request, res: Response) => {
    const login = await authService.changePassword(
      userIdOf(req) as string,
      req.body,
      visitorAddress(req),
    );

    await this.signIn(req, res, login);
  };

  private async signIn(req: Request, res: Response, login: Login, status: number = StatusCodes.OK) {
    await this.endCurrentLogin(req);
    setLoginCookie(res, await authService.startLogin(login));

    successResponse(res, toPublicUser(login), "Signed in", status);
  }

  private async endCurrentLogin(req: Request) {
    const token = readLoginToken(req);

    if (token) await authService.endLogin(token);
  }
}

export const authController = new AuthController();
