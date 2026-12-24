import { StatusCodes } from "http-status-codes";

import { menuRepository } from "../repositories/index.js";

import type {
  MenuItemLike,
  ModifierGroup,
  RequestedModifier,
  SelectedModifier,
} from "../types/domain.js";
import { ApiError } from "../utils/api-error.js";
import { roundMoney } from "../utils/cart.js";
import { isObjectIdString } from "../utils/object-id.js";

const MENU_CACHE_TTL_MS = 30_000;

const normalize = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

/**
 * Thrown when required modifier groups have no selection yet. The voice agent
 * turns it into a "ask the customer" reply, REST turns it into a 400.
 */
export class MissingModifiersError extends ApiError {
  constructor(public readonly missingGroups: ModifierGroup[]) {
    super(
      StatusCodes.BAD_REQUEST,
      `Please select: ${missingGroups.map((group) => group.name).join(", ")}`,
    );
  }
}

export class MenuService {
  // Keyed by restaurant: one restaurant's list must never be served for another.
  private readonly availableCache = new Map<string, { items: unknown[]; expiresAt: number }>();

  /**
   * Get one item of a restaurant's menu. An item of another restaurant is
   * reported as not found.
   */
  async getMenuItem(restaurantId: string, id: string) {
    if (!isObjectIdString(id)) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Invalid menu item id");
    }

    const menu = await menuRepository.getMenuItem(restaurantId, id);

    if (!menu) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Menu item not found");
    }

    return menu;
  }

  /**
   * Find an available menu item by (part of) its name.
   *
   * An exact name wins. Otherwise the name must identify exactly one item;
   * several partial matches are reported instead of silently picking one.
   */
  async findMenuByName(restaurantId: string, name: string) {
    const query = String(name ?? "").trim();

    if (!query) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Menu item name is required");
    }

    const matches = await menuRepository.findMenusByName(restaurantId, query);

    const exact = matches.filter((item) => normalize(item.name) === normalize(query));

    if (exact.length === 1) {
      return exact[0];
    }

    if (matches.length === 1) {
      return matches[0];
    }

    if (matches.length === 0) {
      throw new ApiError(StatusCodes.NOT_FOUND, "Menu item not found");
    }

    throw new ApiError(
      StatusCodes.CONFLICT,
      `Several menu items match "${query}": ${matches
        .map((item) => item.name)
        .join(", ")}. Ask the customer which one they want.`,
    );
  }

  /**
   * Search menu
   */
  async searchMenu(restaurantId: string, query: string) {
    const text = String(query ?? "").trim();

    if (!text) {
      throw new ApiError(StatusCodes.BAD_REQUEST, "Search query is required");
    }

    return menuRepository.searchMenu(restaurantId, text);
  }

  /**
   * Get all available items (cached briefly: the list is read on every
   * page load and on every `listMenu` tool call, and rarely changes).
   */
  async getAvailableItems(restaurantId: string) {
    const now = Date.now();
    const cached = this.availableCache.get(restaurantId);

    if (cached && cached.expiresAt > now) {
      return cached.items;
    }

    const items = await menuRepository.getAvailableItems(restaurantId);

    this.availableCache.set(restaurantId, { items, expiresAt: now + MENU_CACHE_TTL_MS });

    return items;
  }

  /**
   * Effective selection limits of a modifier group.
   *
   * - min: at least 1 when the group is required, never below `minSelection`
   * - max: exactly 1 for single-select groups, `maxSelection` otherwise,
   *   never below min
   */
  selectionLimits(group: ModifierGroup) {
    const min = Math.max(group.required ? 1 : 0, Number(group.minSelection ?? 0));

    const declaredMax = group.multiple ? Number(group.maxSelection ?? 1) : 1;

    return { min, max: Math.max(min, declaredMax) };
  }

  /**
   * Resolves the customer's modifier choices against the menu item.
   *
   * This is the single place where modifier rules live (used by the REST API
   * and the voice agent): case-insensitive name matching, nested groups,
   * option availability, min / max limits. Prices always come from the menu
   * document, never from the caller.
   *
   * @throws MissingModifiersError when required groups have no selection
   * @throws ApiError(400) for unknown options or too many selections
   */
  resolveSelection(
    menuItem: MenuItemLike,
    requested: RequestedModifier[] = [],
  ): SelectedModifier[] {
    const seen = new Set<string>();

    const wanted = requested
      .map((modifier) => ({
        modifier,
        groupKey: normalize(modifier.groupName),
        optionKey: normalize(modifier.optionName),
      }))
      .filter(({ groupKey, optionKey }) => {
        const key = `${groupKey}::${optionKey}`;

        if (seen.has(key)) return false;

        seen.add(key);
        return true;
      });

    const used = new Set<(typeof wanted)[number]>();
    const resolved: SelectedModifier[] = [];
    const missingGroups: ModifierGroup[] = [];

    const visit = (groups: ModifierGroup[] = []) => {
      for (const group of groups) {
        const groupKey = normalize(group.name);
        const picks = wanted.filter((entry) => entry.groupKey === groupKey);
        const { min, max } = this.selectionLimits(group);

        if (picks.length < min) {
          missingGroups.push(group);
          continue;
        }

        if (picks.length > max) {
          throw new ApiError(
            StatusCodes.BAD_REQUEST,
            `Too many options selected for ${group.name}. Maximum allowed is ${max}.`,
          );
        }

        for (const pick of picks) {
          const option = (group.options ?? []).find(
            (candidate) =>
              candidate.available !== false && normalize(candidate.name) === pick.optionKey,
          );

          if (!option) {
            throw new ApiError(
              StatusCodes.BAD_REQUEST,
              `"${pick.modifier.optionName}" is not a valid option for ${group.name}.`,
            );
          }

          used.add(pick);

          resolved.push({
            groupName: String(group.name),
            optionName: String(option.name),
            price: Number(option.price ?? 0),
          });

          visit(option.modifierGroups);
        }
      }
    };

    visit(menuItem.modifierGroups);

    if (missingGroups.length > 0) {
      throw new MissingModifiersError(missingGroups);
    }

    for (const entry of wanted) {
      if (!used.has(entry)) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          `Modifier group "${entry.modifier.groupName}" with option "${entry.modifier.optionName}" is not available for ${menuItem.name}.`,
        );
      }
    }

    return resolved;
  }

  /**
   * Price of one unit: base price plus the (menu-sourced) modifier prices.
   */
  calculateItemPrice(basePrice: number, modifiers: SelectedModifier[]) {
    return roundMoney(
      modifiers.reduce((total, modifier) => total + modifier.price, Number(basePrice)),
    );
  }
}
