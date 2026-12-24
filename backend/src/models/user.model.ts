import { Schema, model, type InferSchemaType, type Types } from "mongoose";

const userSchema = new Schema(
  {
    /**
     * Unique among accounts that have one. An account loses its address when
     * Google proves that it belongs to somebody else.
     */
    email: {
      type: String,
      lowercase: true,
      trim: true,
      unique: true,
      sparse: true,
    },

    /** True only when Google vouches for the address. Password sign-up does not check it. */
    emailVerified: {
      type: Boolean,
      default: false,
    },

    googleSub: {
      type: String,
      unique: true,
      sparse: true,
    },

    /**
     * Accounts connected to Google have none. Never part of a query result
     * unless asked for by name.
     */
    passwordHash: {
      type: String,
      select: false,
    },

    name: {
      type: String,
      trim: true,
    },

    picture: String,

    /** Last number used for an order, to prefill the next one. */
    phone: String,

    /**
     * Logins remember the number they started with and end when it goes up.
     * Compared with a moment in time, a login running at that very moment
     * cannot slip through.
     */
    loginVersion: {
      type: Number,
      default: 0,
    },

    lastLoginAt: Date,
  },
  {
    timestamps: true,
  },
);

export type UserDocument = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId };

export const User = model("User", userSchema);
