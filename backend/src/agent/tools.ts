import { llm } from "@livekit/agents";
import { z } from "zod";

import type { RequestedModifier } from "../types/domain.js";

import type { AgentFunctions, AgentToolResult } from "./functions.js";

const selectedModifierSchema = z.object({
  groupName: z.string().min(1).describe("Modifier group."),
  name: z.string().min(1).describe("Selected option."),
});

const selectedModifiersSchema = z.array(selectedModifierSchema);

/**
 * LLMs sometimes send the modifier list as a JSON string instead of an array.
 * Accept both, but never guess: input that cannot be parsed is reported back
 * so the model resends it, instead of silently dropping the customer's choices.
 */
function parseSelectedModifiers(
  value: unknown,
): { ok: true; value: RequestedModifier[] } | { ok: false; message: string } {
  const invalid = {
    ok: false as const,
    message:
      'selectedModifiers must be an array like [{"groupName":"Size","name":"Large"}]. Send [] when there are none.',
  };

  let candidate = value;

  if (typeof candidate === "string") {
    if (!candidate.trim()) {
      return { ok: true, value: [] };
    }

    try {
      candidate = JSON.parse(candidate);
    } catch {
      return invalid;
    }
  }

  const parsed = selectedModifiersSchema.safeParse(candidate);

  if (!parsed.success) {
    return invalid;
  }

  return {
    ok: true,
    value: parsed.data.map(({ groupName, name }) => ({
      groupName,
      optionName: name,
    })),
  };
}

export function createAgentTools(functions: AgentFunctions) {
  return [
    llm.tool({
      name: "listMenu",

      description: "List available menu items.",

      parameters: z.object({}),

      execute: async (): Promise<AgentToolResult> => functions.listMenu(),
    }),

    llm.tool({
      name: "getMenuItem",

      description: "Get item price and modifiers before addToCart.",

      parameters: z.object({
        menuId: z.string().min(1).describe("Menu item name, or its id from searchMenu."),
      }),

      execute: async ({ menuId }): Promise<AgentToolResult> => functions.getMenuItem(menuId),
    }),

    llm.tool({
      name: "searchMenu",

      description: "Find menu items by name or keyword.",

      parameters: z.object({
        query: z.string().min(1).describe("Menu search text."),
      }),

      execute: async ({ query }): Promise<AgentToolResult> => functions.searchMenu(query),
    }),

    llm.tool({
      name: "getCart",

      description: "Get cart items and totals.",

      parameters: z.object({}),

      execute: async (): Promise<AgentToolResult> => functions.getCart(),
    }),

    llm.tool({
      name: "addToCart",

      description: "Add an item with all required modifiers.",

      parameters: z.object({
        menuId: z.string().min(1).describe("Menu item id."),

        quantity: z.union([z.number(), z.string()]).describe("Positive whole number."),

        selectedModifiers: z
          .union([selectedModifiersSchema, z.string()])
          .describe('Array of {"groupName","name"}.'),
      }),

      execute: async ({ menuId, quantity, selectedModifiers }): Promise<AgentToolResult> => {
        const modifiers = parseSelectedModifiers(selectedModifiers);

        if (!modifiers.ok) {
          return { success: false, message: modifiers.message };
        }

        return functions.addToCart({
          menuId,
          quantity,
          selectedModifiers: modifiers.value,
        });
      },
    }),

    llm.tool({
      name: "removeFromCart",

      description: "Remove one whole item line from the cart. Call getCart first to get its id.",

      parameters: z.object({
        cartItemId: z.string().min(1).describe("Cart line id: the id field from getCart."),
      }),

      execute: async ({ cartItemId }): Promise<AgentToolResult> =>
        functions.removeFromCart({ cartItemId }),
    }),

    llm.tool({
      name: "placeOrder",

      description: "Place the confirmed order.",

      parameters: z.object({
        confirmed: z.boolean().describe("True after final customer confirmation."),
      }),

      execute: async ({ confirmed }): Promise<AgentToolResult> =>
        functions.placeOrder({ confirmed }),
    }),
  ];
}

export type AgentTools = ReturnType<typeof createAgentTools>;
