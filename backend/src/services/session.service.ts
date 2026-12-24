import { randomUUID } from "crypto";
import { StatusCodes } from "http-status-codes";

import { redisClient } from "../config/redis.js";
import type { Customer, Session } from "../types/domain.js";
import { ApiError } from "../utils/api-error.js";
import { createEmptyCart } from "../utils/cart.js";

import { restaurantService } from "./index.js";

const SESSION_TTL_SECONDS = 60 * 30; // 30 minutes of inactivity

const MAX_NAME_LENGTH = 80;

const LOCK_TTL_MS = 10_000;
const LOCK_RETRY_DELAY_MS = 40;
const LOCK_MAX_WAIT_MS = 3_000;

/**
 * Only deletes the lock when it is still ours.
 */
const RELEASE_LOCK_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
end
return 0
`;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class SessionService {
  private getKey(sessionId: string) {
    return `session:${sessionId}`;
  }

  private getLockKey(sessionId: string) {
    return `session-lock:${sessionId}`;
  }

  async createSession(restaurantId: unknown, userId?: string): Promise<Session> {
    const restaurant = await restaurantService.getRestaurantById(String(restaurantId ?? ""));

    const sessionId = randomUUID();

    const session: Session = {
      sessionId,
      restaurantId: String(restaurant._id),
      userId,
      customer: null,
      cart: createEmptyCart(),
      currentState: "active",
      createdAt: Date.now(),
    };

    await redisClient.set(this.getKey(sessionId), JSON.stringify(session), {
      EX: SESSION_TTL_SECONDS,
    });

    return session;
  }

  /**
   * Reads a session. Every read extends the idle timeout, so a session lives
   * as long as somebody keeps using it.
   */
  async getSession(sessionId: string): Promise<Session> {
    const session = await redisClient.getEx(this.getKey(sessionId), {
      EX: SESSION_TTL_SECONDS,
    });

    if (!session) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Session not found");
    }

    const parsed = JSON.parse(session) as Session;

    // Sessions from before restaurants were selectable cannot be used any more.
    if (!parsed.restaurantId) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Session not found");
    }

    return parsed;
  }

  /**
   * Once a session belongs to an account, everybody else gets the same "not
   * found" as for a session that does not exist.
   */
  async assertAccess(sessionId: string, userId?: string) {
    this.assertOwner(await this.getSession(sessionId), userId);
  }

  /**
   * Gives a guest's session to the account that uses it now, which is how a cart
   * survives signing in.
   */
  async joinAccount(sessionId: string, userId?: string) {
    const session = await this.getSession(sessionId);

    this.assertOwner(session, userId);

    if (session.userId || !userId) return;

    await this.mutate(sessionId, (current) => {
      this.assertOwner(current, userId);
      current.userId = userId;
    });
  }

  /**
   * Saves the guest's contact details. They come straight from a public form.
   */
  async setCustomer(sessionId: string, input: { name?: unknown; phone?: unknown }) {
    const customer = this.parseCustomer(input);

    await this.mutate(sessionId, (session) => {
      session.customer = customer;
    });

    return customer;
  }

  /**
   * Atomic read-modify-write of a session.
   *
   * The session is locked while `mutate` runs, so concurrent writers (REST,
   * the voice agent, a double click) can never overwrite each other. `mutate`
   * edits the session in place; it is saved only if `mutate` does not throw.
   */
  async mutate<T>(sessionId: string, mutate: (session: Session) => T | Promise<T>): Promise<T> {
    const release = await this.acquireLock(sessionId);

    try {
      const session = await this.getSession(sessionId);

      const result = await mutate(session);

      await redisClient.set(this.getKey(sessionId), JSON.stringify(session), {
        EX: SESSION_TTL_SECONDS,
      });

      return result;
    } finally {
      await release();
    }
  }

  async deleteSession(sessionId: string) {
    await redisClient.del(this.getKey(sessionId));
  }

  private assertOwner(session: Session, userId?: string) {
    if (session.userId && session.userId !== userId) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Session not found");
    }
  }

  private parseCustomer({ name, phone }: { name?: unknown; phone?: unknown }): Customer {
    const cleanName = typeof name === "string" ? name.trim() : "";

    if (!cleanName || cleanName.length > MAX_NAME_LENGTH) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Enter your name");
    }

    // Spaces, dashes, dots and brackets are how people write numbers; drop them.
    const cleanPhone = typeof phone === "string" ? phone.replace(/[\s().-]/g, "") : "";

    if (!/^\+?\d{7,15}$/.test(cleanPhone)) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Enter a valid phone number");
    }

    return { name: cleanName, phone: cleanPhone };
  }

  private async acquireLock(sessionId: string) {
    const lockKey = this.getLockKey(sessionId);
    const token = randomUUID();
    const deadline = Date.now() + LOCK_MAX_WAIT_MS;

    while (true) {
      const acquired = await redisClient.set(lockKey, token, {
        NX: true,
        PX: LOCK_TTL_MS,
      });

      if (acquired) {
        return async () => {
          try {
            await redisClient.eval(RELEASE_LOCK_SCRIPT, {
              keys: [lockKey],
              arguments: [token],
            });
          } catch (error) {
            console.warn("[SESSION LOCK RELEASE ERROR]", {
              sessionId,
              error,
            });
          }
        };
      }

      if (Date.now() >= deadline) {
        throw new ApiError(StatusCodes.CONFLICT, "The session is busy, please try again");
      }

      await sleep(LOCK_RETRY_DELAY_MS);
    }
  }
}
