import { Schema, model } from "mongoose";

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "completed",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

const selectedModifierSchema = new Schema(
  {
    groupName: {
      type: String,
      required: true,
      trim: true,
    },

    optionName: {
      type: String,
      required: true,
      trim: true,
    },

    price: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false },
);

const orderItemSchema = new Schema(
  {
    menuId: {
      type: Schema.Types.ObjectId,
      ref: "Menu",
      required: true,
    },

    itemName: {
      type: String,
      required: true,
      trim: true,
    },

    quantity: {
      type: Number,
      required: true,
      min: 1,
    },

    basePrice: {
      type: Number,
      required: true,
      min: 0,
    },

    selectedModifiers: [selectedModifierSchema],

    totalPrice: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    sessionId: {
      type: String,
      required: true,
      index: true,
    },

    // Missing for guest orders.
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },

    // Not required: orders placed before restaurants were selectable have neither field.
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: "Restaurant",
    },

    restaurantName: {
      type: String,
      trim: true,
    },

    orderNumber: {
      type: String,
      required: true,
      unique: true,
    },

    customerName: {
      type: String,
      required: true,
      trim: true,
    },

    customerPhone: {
      type: String,
      required: true,
      trim: true,
    },

    customerEmail: {
      type: String,
      lowercase: true,
      trim: true,
    },

    items: {
      type: [orderItemSchema],
      required: true,
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },

    tax: {
      type: Number,
      default: 0,
      min: 0,
    },

    total: {
      type: Number,
      required: true,
      min: 0,
    },

    // Missing for orders placed before calls were recorded.
    source: {
      type: String,
      enum: ["voice", "tap"],
    },

    // The call a voice order was placed in.
    callId: {
      type: Schema.Types.ObjectId,
      ref: "Call",
    },

    orderStatus: {
      type: String,
      enum: ORDER_STATUSES,
      default: "pending",
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

orderSchema.index({ createdAt: -1 });
orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ restaurantId: 1, createdAt: -1 });

export const Order = model("Order", orderSchema);
