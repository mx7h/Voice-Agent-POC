import type { Customer } from "../types/domain.js";

/**
 * Customer details attached to every new session.
 *
 * The voice flow does not collect contact details yet, so a configured default
 * is used. It is written to `session.customer` when the session is created and
 * read from there when the order is placed (single source of truth).
 */
export const getDefaultCustomer = (): Customer => ({
  name: process.env.DEFAULT_CUSTOMER_NAME ?? "Mohit",
  phone: process.env.DEFAULT_CUSTOMER_PHONE ?? "1234567890",
  email: process.env.DEFAULT_CUSTOMER_EMAIL ?? "mohit@example.com",
});
