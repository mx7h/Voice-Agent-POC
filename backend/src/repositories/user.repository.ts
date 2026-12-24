import type { UpdateQuery } from "mongoose";

import { User, type UserDocument } from "../models/user.model.js";

/** Thrown by MongoDB when a unique value (email, Google id) is already taken. */
export const isDuplicateKeyError = (error: unknown) =>
  (error as { code?: number } | null)?.code === 11000;

export class UserRepository {
  async create(user: Partial<UserDocument>) {
    return (await User.create(user)).toObject();
  }

  async getById(id: string) {
    return User.findById(id).lean();
  }

  async getByIdWithPassword(id: string) {
    return User.findById(id).select("+passwordHash").lean();
  }

  async getByGoogleSub(googleSub: string) {
    return User.findOne({ googleSub }).lean();
  }

  async getByEmailWithPassword(email: string) {
    return User.findOne({ email }).select("+passwordHash").lean();
  }

  /**
   * Updates an account only while it still has the password that was checked,
   * and ends all its logins.
   */
  async updateAfterPasswordCheck(
    id: string,
    checkedHash: string,
    update: { $set: Partial<UserDocument>; $unset?: { passwordHash: 1 } },
  ) {
    return User.findOneAndUpdate(
      { _id: id, passwordHash: checkedHash },
      { ...update, $inc: { loginVersion: 1 } },
      { new: true, runValidators: true },
    ).lean();
  }

  /**
   * Takes an address away from an account, and ends all its logins. The account
   * keeps its data, but can no longer be opened with the address.
   */
  async releaseEmail(id: string, email: string) {
    await User.updateOne(
      { _id: id, email },
      {
        $unset: { email: 1, passwordHash: 1 },
        $set: { emailVerified: false },
        $inc: { loginVersion: 1 },
      },
    );
  }

  async update(id: string, update: UpdateQuery<UserDocument>) {
    return User.findByIdAndUpdate(id, update, { new: true, runValidators: true }).lean();
  }
}
