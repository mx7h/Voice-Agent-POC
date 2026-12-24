import { callService, cartService, menuService, orderService } from "../services/index.js";
import { CartItemNotFoundError } from "../services/cart.service.js";
import { MissingModifiersError } from "../services/menu.service.js";
import { CustomerDetailsRequiredError } from "../services/order.service.js";

import type { Cart, MenuItemLike, ModifierGroup, RequestedModifier } from "../types/domain.js";
import { ApiError } from "../utils/api-error.js";
import { isObjectIdString } from "../utils/object-id.js";

/**
 * Small messages the agent pushes to the customer's browser over the LiveKit
 * data channel (topic `app`) so the UI can refresh immediately.
 */
export type AgentClientMessage =
  { type: "cart_updated" } | { type: "order_placed"; orderId: string } | { type: "details_needed" };

export interface AgentFunctionContext {
  sessionId: string;
  /** The only restaurant whose menu this call can see. */
  restaurantId: string;
  /** The record of this call. */
  callId: string;
  notifyClient?: (message: AgentClientMessage) => void;
}

/**
 * What the LLM receives from a tool. Kept compact on purpose: every token is
 * re-sent on each following LLM turn.
 */
export type AgentToolResult = {
  success: boolean;
  message?: string;
  [key: string]: unknown;
};

export interface AddToCartInput {
  menuId: string;
  quantity: unknown;
  selectedModifiers: RequestedModifier[];
}

export interface RemoveFromCartInput {
  cartItemId: string;
}

export interface PlaceOrderInput {
  confirmed: boolean;
}

interface CompactOption {
  n: string;
  p: number;
  mods: CompactGroup[];
}

interface CompactGroup {
  g: string;
  req: boolean;
  multi: boolean;
  min: number;
  max: number;
  opts: CompactOption[];
}

const toNumber = (value: unknown) => Number(value ?? 0);

/**
 * Modifier groups as the LLM sees them. min / max are the limits the server
 * actually enforces.
 */
function formatModifierGroups(groups: ModifierGroup[] = []): CompactGroup[] {
  return groups.map((group) => {
    const { min, max } = menuService.selectionLimits(group);

    return {
      g: String(group.name),
      req: group.required === true,
      multi: group.multiple === true,
      min,
      max,
      opts: (group.options ?? [])
        .filter((option) => option.available !== false)
        .map((option) => ({
          n: String(option.name),
          p: toNumber(option.price),
          mods: formatModifierGroups(option.modifierGroups),
        })),
    };
  });
}

function formatCart(cart: Cart) {
  return {
    items: (cart.items ?? []).map((item) => ({
      id: item.cartItemId,
      n: item.itemName,
      qty: item.quantity,
      mods: item.selectedModifiers.map((modifier) => ({
        g: modifier.groupName,
        n: modifier.optionName,
        p: modifier.price,
      })),
      total: item.totalPrice,
    })),
    subtotal: toNumber(cart.subtotal),
    tax: toNumber(cart.tax),
    total: toNumber(cart.total),
  };
}

function formatMenuSummaries(items: unknown[]) {
  return (items as MenuItemLike[]).map((item) => ({
    id: String(item._id),
    n: String(item.name),
    price: toNumber(item.basePrice),
  }));
}

export class AgentFunctions {
  constructor(private readonly context: AgentFunctionContext) {}

  private get sessionId() {
    return this.context.sessionId;
  }

  private get restaurantId() {
    return this.context.restaurantId;
  }

  private get callId() {
    return this.context.callId;
  }

  async listMenu(): Promise<AgentToolResult> {
    return this.run("listMenu", async () => {
      const items = await menuService.getAvailableItems(this.restaurantId);

      return { success: true, items: formatMenuSummaries(items) };
    });
  }

  async getMenuItem(menuId: string): Promise<AgentToolResult> {
    return this.run("getMenuItem", async () => {
      const value = String(menuId ?? "").trim();

      if (!value) {
        return {
          success: false,
          message: "Menu item id or name is required.",
        };
      }

      const item = (
        isObjectIdString(value)
          ? await menuService.getMenuItem(this.restaurantId, value)
          : await menuService.findMenuByName(this.restaurantId, value)
      ) as MenuItemLike;

      if (item.available !== true) {
        return {
          success: false,
          message: `${item.name} is currently unavailable.`,
        };
      }

      return {
        success: true,
        id: String(item._id),
        n: String(item.name),
        price: toNumber(item.basePrice),
        mods: formatModifierGroups(item.modifierGroups),
      };
    });
  }

  async searchMenu(query: string): Promise<AgentToolResult> {
    return this.run("searchMenu", async () => {
      const items = await menuService.searchMenu(this.restaurantId, query);

      return { success: true, items: formatMenuSummaries(items) };
    });
  }

  async getCart(): Promise<AgentToolResult> {
    return this.run("getCart", async () => {
      const cart = await cartService.getCart(this.sessionId);

      return { success: true, ...formatCart(cart) };
    });
  }

  async addToCart(input: AddToCartInput): Promise<AgentToolResult> {
    return this.run("addToCart", async () => {
      try {
        const { cart, item } = await cartService.addToCart(
          this.sessionId,
          input.menuId,
          input.quantity,
          input.selectedModifiers,
        );

        this.cartChanged();

        return {
          success: true,
          message: `${Number(input.quantity ?? 1)} ${item.itemName} added to cart.`,
          total: toNumber(cart.total),
        };
      } catch (error) {
        // Not a failure: the model has to ask the customer for the rest.
        if (error instanceof MissingModifiersError) {
          return {
            success: false,
            message: "Ask the customer to select the required options before adding this item.",
            requiresCustomerInput: true,
            missingModifierGroups: formatModifierGroups(error.missingGroups),
          };
        }

        throw error;
      }
    });
  }

  async removeFromCart(input: RemoveFromCartInput): Promise<AgentToolResult> {
    return this.run("removeFromCart", async () => {
      const cartItemId = String(input.cartItemId ?? "").trim();

      if (!cartItemId) {
        return {
          success: false,
          message: "A cart item id is required. Call getCart to find it.",
        };
      }

      try {
        const { cart, item } = await cartService.removeFromCart(this.sessionId, cartItemId);

        this.cartChanged();

        return {
          success: true,
          message: `Removed ${item.quantity} ${item.itemName} from the cart.`,
          itemsLeft: cart.items.length,
          total: toNumber(cart.total),
        };
      } catch (error) {
        // The model guessed or remembered a stale id: send it back to the source of truth.
        if (error instanceof CartItemNotFoundError) {
          return {
            success: false,
            message: "That item is not in the cart. Call getCart to see the current items.",
          };
        }

        throw error;
      }
    });
  }

  async placeOrder(input: PlaceOrderInput): Promise<AgentToolResult> {
    return this.run("placeOrder", async () => {
      if (input.confirmed !== true) {
        return {
          success: false,
          message: "The customer must confirm the final order before it can be placed.",
        };
      }

      try {
        const order = await orderService.placeOrder(this.sessionId, { callId: this.callId });

        void callService.recordOrder(this.callId, String(order._id));

        this.notifyClient({
          type: "order_placed",
          orderId: String(order._id),
        });

        return {
          success: true,
          message: "The order was placed successfully.",
          orderNumber: order.orderNumber,
          total: toNumber(order.total),
        };
      } catch (error) {
        // Not a failure: the guest types their details on screen, speech is unreliable for them.
        if (error instanceof CustomerDetailsRequiredError) {
          this.notifyClient({ type: "details_needed" });

          return {
            success: false,
            requiresCustomerDetails: true,
            message:
              "A form is now open on the customer's screen. Ask them to enter their name and phone number there, then wait.",
          };
        }

        throw error;
      }
    });
  }

  private cartChanged() {
    void callService.recordCartUpdate(this.callId);
    this.notifyClient({ type: "cart_updated" });
  }

  private notifyClient(message: AgentClientMessage) {
    try {
      this.context.notifyClient?.(message);
    } catch (error) {
      console.warn("[AGENT NOTIFY ERROR]", { message, error });
    }
  }

  /**
   * Runs a tool and always returns a result the LLM can act on.
   *
   * Expected business errors (ApiError) become a `success: false` reply with
   * their customer-safe message; anything unexpected is logged and recorded.
   * The call record is written in the background so it never delays the reply.
   */
  private async run(
    toolName: string,
    action: () => Promise<AgentToolResult>,
  ): Promise<AgentToolResult> {
    const startedAt = Date.now();

    console.log("[TOOL]", toolName);

    let result: AgentToolResult;

    try {
      result = await action();
    } catch (error) {
      if (error instanceof ApiError) {
        result = { success: false, message: error.message };
      } else {
        console.error("[AGENT TOOL ERROR]", { toolName, error });

        void callService.recordError(
          this.callId,
          `${toolName}: ${error instanceof Error ? error.message : "Unknown tool error"}`,
        );

        result = {
          success: false,
          message: "Something went wrong. Please try again.",
        };
      }
    }

    // Asking the customer for something that is still missing is not a failed tool.
    const isQuestion = result.requiresCustomerInput || result.requiresCustomerDetails;

    void callService.recordToolCall(this.callId, {
      toolName,
      latencyMs: Date.now() - startedAt,
      success: result.success || Boolean(isQuestion),
    });

    return result;
  }
}
