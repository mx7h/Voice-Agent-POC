# Agent Tools

## 1. Overview

The restaurant voice agent uses structured tools to read authoritative menu data, validate modifiers, manage the Redis cart, and place MongoDB orders.

The LLM does not calculate prices or directly access MongoDB or Redis.

```mermaid
flowchart LR
    U[Customer Speech] --> STT[Deepgram STT]
    STT --> LLM[Groq LLM]
    LLM --> TW[LiveKit Tool Wrapper]
    TW --> AF[AgentFunctions]
    AF --> S[Service Layer]
    S --> R[(Redis)]
    S --> M[(MongoDB)]
    AF --> TW
    TW --> LLM
    LLM --> TTS[Deepgram TTS]
    TTS --> U
```

The current ordering tools are:

| Tool             | Purpose                                      |
| ---------------- | -------------------------------------------- |
| `listMenu`       | Return available menu names, IDs, and prices |
| `searchMenu`     | Search menu items using customer wording     |
| `getMenuItem`    | Return one item's modifier tree              |
| `getCart`        | Return current cart items and totals         |
| `addToCart`      | Validate and add an item                     |
| `removeFromCart` | Remove one item line from the cart           |
| `placeOrder`     | Place the order after explicit confirmation  |

`getRestaurant` is used internally during startup. Clearing the whole cart is available in `CartService` and the REST API, but it is not a voice tool.

---

## 2. Tool Results

`AgentFunctions` returns the final LLM-facing payload directly, so the LiveKit tool wrapper in `tools.ts` only forwards the call:

```ts
type AgentToolResult = {
  success: boolean;
  message?: string;
  [key: string]: unknown;
};
```

Successful results are compact (see each tool below). Failures always carry a `message` and may carry extra data such as `missingModifierGroups`.

Expected business errors (`ApiError`: empty cart, closed restaurant, invalid option, ...) become `success: false` with their customer-safe message. Unexpected errors are logged and recorded with the call, and the model only sees "Something went wrong. Please try again."

---

## 3. Compact Tool Shorthand

Successful tool outputs use compact keys:

| Key     | Meaning                             |
| ------- | ----------------------------------- |
| `id`    | Cart line id (for `removeFromCart`) |
| `n`     | Name                                |
| `g`     | Modifier group name                 |
| `opts`  | Available options                   |
| `req`   | Required                            |
| `min`   | Minimum selections                  |
| `max`   | Maximum selections                  |
| `multi` | Multiple selections allowed         |
| `p`     | Additional price                    |
| `mods`  | Nested modifier groups              |
| `qty`   | Quantity                            |
| `cat`   | Category when included              |

Nested `mods` belong only to the exact parent option containing them.

---

## 4. `listMenu`

### Purpose

Return all available menu items in a minimal form.

### Input

```json
{}
```

### LLM-facing success output

```json
{
  "success": true,
  "items": [
    {
      "id": "menu-object-id",
      "n": "Margherita Pizza",
      "price": 299
    },
    {
      "id": "menu-object-id",
      "n": "Chicken Combo",
      "price": 399
    }
  ]
}
```

### Behavior

- Reads only available items
- Does not return full modifier trees
- Gives the model enough data to speak the menu and select an item ID
- Prices are rupees: `299` means `₹299`

---

## 5. `searchMenu`

### Purpose

Search available menu items using the customer's wording.

### Input

```json
{
  "query": "chicken combo"
}
```

### LLM-facing success output

```json
{
  "success": true,
  "items": [
    {
      "id": "menu-object-id",
      "n": "Chicken Combo",
      "price": 399
    }
  ]
}
```

### Behavior

- Uses the menu search service
- Returns lightweight matches
- Does not add anything to the cart
- The returned ID can be passed to `getMenuItem`

---

## 6. `getMenuItem`

### Purpose

Return authoritative details and the complete recursive modifier structure for one item.

### Input

```json
{
  "menuId": "menu-object-id"
}
```

`getMenuItem` accepts either an item **name** or a MongoDB ID, so a customer who names an item needs no `searchMenu` call first.

- An exact name (case-insensitive) wins.
- A partial name must match exactly one available item. When several match, the tool returns `success: false` with their names and the model asks the customer which one they want.
- Unavailable items are reported as unavailable.

### LLM-facing success output

```json
{
  "success": true,
  "id": "menu-object-id",
  "n": "Chicken Combo",
  "price": 399,
  "mods": [
    {
      "g": "Entree",
      "req": true,
      "multi": false,
      "min": 1,
      "max": 1,
      "opts": [
        {
          "n": "Burger",
          "p": 0,
          "mods": [
            {
              "g": "Patty",
              "req": true,
              "multi": false,
              "min": 1,
              "max": 1,
              "opts": [
                {
                  "n": "Grilled Chicken",
                  "p": 0,
                  "mods": []
                },
                {
                  "n": "Crispy Chicken",
                  "p": 30,
                  "mods": []
                }
              ]
            }
          ]
        },
        {
          "n": "Wrap",
          "p": 0,
          "mods": []
        }
      ]
    },
    {
      "g": "Side",
      "req": true,
      "multi": false,
      "min": 1,
      "max": 1,
      "opts": [
        {
          "n": "Fries",
          "p": 0,
          "mods": []
        },
        {
          "n": "Salad",
          "p": 20,
          "mods": []
        }
      ]
    }
  ]
}
```

### Nested-modifier behavior

For the Chicken Combo:

```text
Entree
├── Burger
│   └── Patty
│       ├── Grilled Chicken
│       └── Crispy Chicken
└── Wrap

Side
├── Fries
└── Salad
```

Rules:

- Ask `Patty` only when `Burger` is selected
- Do not ask for `Patty` when `Wrap` is selected
- Collect every required top-level group
- Collect every required nested group belonging to a selected parent option
- Use exact group and option names

---

## 7. `addToCart`

### Purpose

Validate the item, resolve official modifier data, calculate authoritative prices, and add the item to the active Redis cart.

### Input

```json
{
  "menuId": "menu-object-id",
  "quantity": 1,
  "selectedModifiers": [
    {
      "groupName": "Entree",
      "name": "Burger"
    },
    {
      "groupName": "Patty",
      "name": "Grilled Chicken"
    },
    {
      "groupName": "Side",
      "name": "Salad"
    }
  ]
}
```

### Input rules

- `quantity` should be a positive JSON number
- `selectedModifiers` should be an array
- Group and option names should match `getMenuItem` (matching is case-insensitive)
- The wrapper accepts numeric strings and stringified modifier arrays as a resilience fallback. A modifier string that cannot be parsed into an array of `{ groupName, name }` is **rejected with an error message** so the model resends it; it is never silently treated as "no modifiers"

### Validation

The function recursively validates:

- Menu item existence
- Item availability
- Positive whole-number quantity
- Required top-level modifiers
- Required nested modifiers for selected parent options
- Valid group names
- Valid option names
- Option availability
- Maximum selection limits

The model cannot supply trusted prices or modifier IDs. The rules above live in `MenuService.resolveSelection` and are shared with the REST cart API; prices come from the menu document. The `min` / `max` values shown to the model are the limits that are enforced (a required group is always at least 1).

### LLM-facing success output

```json
{
  "success": true,
  "message": "1 Chicken Combo added to cart.",
  "total": 439.95
}
```

### Missing-modifier failure

Failure payloads keep the validation data so the model can ask the exact missing question:

```json
{
  "success": false,
  "message": "Ask the customer to select the required options before adding this item.",
  "requiresCustomerInput": true,
  "missingModifierGroups": [
    {
      "g": "Patty",
      "req": true,
      "multi": false,
      "min": 1,
      "max": 1,
      "opts": [
        {
          "n": "Grilled Chicken",
          "p": 0,
          "mods": []
        },
        {
          "n": "Crispy Chicken",
          "p": 30,
          "mods": []
        }
      ]
    }
  ]
}
```

---

## 8. `getCart`

### Purpose

Return the latest Redis cart without allowing the LLM to calculate totals.

### Input

```json
{}
```

### Empty-cart output

```json
{
  "success": true,
  "items": [],
  "subtotal": 0,
  "tax": 0,
  "total": 0
}
```

### Cart output

```json
{
  "success": true,
  "items": [
    {
      "id": "cart-item-uuid",
      "n": "Chicken Combo",
      "qty": 1,
      "mods": [
        {
          "g": "Entree",
          "n": "Burger",
          "p": 0
        },
        {
          "g": "Patty",
          "n": "Grilled Chicken",
          "p": 0
        },
        {
          "g": "Side",
          "n": "Salad",
          "p": 20
        }
      ],
      "total": 419
    }
  ],
  "subtotal": 419,
  "tax": 20.95,
  "total": 439.95
}
```

### Behavior

- Reads current cart state from Redis
- Returns backend-calculated subtotal, tax, and total
- Uses compact cart item and modifier keys
- Should be used before a final cart summary
- Is not needed merely to repeat the total already returned by a successful `addToCart`

---

## 9. `removeFromCart`

### Purpose

Remove one whole line from the cart when the customer changes their mind ("take the pizza off").

### Input

```json
{
  "cartItemId": "cart-item-uuid"
}
```

`cartItemId` is the `id` of a line returned by `getCart`. The agent must call `getCart` first and never guess an id.

### Success output

```json
{
  "success": true,
  "message": "Removed 1 Chicken Combo from the cart.",
  "itemsLeft": 0,
  "total": 0
}
```

### Failure outputs

| Situation                        | `message`                                                              |
| -------------------------------- | ---------------------------------------------------------------------- |
| Id is not in the cart (or stale) | `That item is not in the cart. Call getCart to see the current items.` |
| Blank id                         | `A cart item id is required. Call getCart to find it.`                 |
| Unknown or expired session       | `Session not found`                                                    |

### Behavior

- Removes the whole line, every unit of it. To change a quantity or options, the agent removes the line and adds the item again
- Runs under the session lock, so when the same line is removed twice at once only one call succeeds
- Totals are recalculated by the backend; the reply carries the new total and how many lines are left
- Publishes `cart_updated` on the LiveKit data channel so the cart UI refreshes immediately
- Uses the same `CartService.removeFromCart` as `DELETE /api/v1/cart/:sessionId/items/:cartItemId`

---

## 10. `placeOrder`

### Purpose

Create a persistent MongoDB order after explicit confirmation.

### Input

```json
{
  "confirmed": true
}
```

### Validation

The function checks:

- `confirmed` is exactly `true`
- The cart is not empty
- The restaurant is open
- The guest's name and phone are present in `session.customer`. If not, no order is placed: the agent publishes `{"type":"details_needed"}`, the browser opens the details form, and after saving it publishes `{"type":"details_saved"}`, upon which the agent continues with the order. The agent never asks for a phone number by voice
- Order creation succeeds

The empty-cart check, the order creation and the cart clearing happen under one session lock, so a repeated or concurrent `placeOrder` can create only one order.

### LLM-facing success output

```json
{
  "success": true,
  "message": "The order was placed successfully.",
  "orderNumber": "ORD-1784804519497-3FE8F8",
  "total": 439.95
}
```

### Failure example

```json
{
  "success": false,
  "message": "Cart is empty"
}
```

### Side effects

After success:

- Order is stored in MongoDB
- The order is linked to the call, with `source: "voice"`
- Redis cart is cleared
- Session state becomes `order_placed`
- The browser is told over the LiveKit data channel (`{"type":"order_placed","orderId":"..."}`, topic `app`) so it can open the order page

The agent may say the order is confirmed only after `placeOrder` returns `success: true`.

---

## 11. Internal `AgentFunctions`

The class contains exactly the seven tools above (`listMenu`, `getMenuItem`, `searchMenu`, `getCart`, `addToCart`, `removeFromCart`, `placeOrder`). Clearing the whole cart exists in `CartService` and the REST API but is not exposed as a voice tool.

After a successful `addToCart` or `removeFromCart` the agent publishes `{"type":"cart_updated"}` on the room's data channel (topic `app`); after `placeOrder` it publishes `order_placed`. The frontend refetches the cart on `cart_updated` and keeps a slow polling fallback.

---

## 12. Tool Safety and Analytics

Every tool runs through `AgentFunctions.run`.

It:

1. Starts a latency timer
2. Executes the service action
3. Converts thrown errors into `success: false` (see section 2)
4. Records the tool name, latency and success status with the call **in the background** (never awaited, so it cannot delay the reply). A question back to the customer counts as success
5. Records unexpected failures with the call
6. Prevents a tool error from crashing the agent worker

A tool event of a call includes:

```text
callId
toolName
latencyMs
success
createdAt
```

---

## 13. Recommended Ordering Flow

### Full menu request

```mermaid
flowchart LR
    U[Customer asks for menu] --> LM[listMenu]
    LM --> R[Speak item names and prices]
```

### Named item request

```mermaid
flowchart LR
    U[Customer names an item] --> GI[getMenuItem with the name]
    GI --> Q[Collect required modifiers]
    Q --> AC[addToCart]
```

### Nested Chicken Combo

```mermaid
flowchart TD
    A[getMenuItem Chicken Combo] --> B{Entree}
    B -->|Burger| C{Patty}
    C --> D[Grilled Chicken]
    C --> E[Crispy Chicken]
    B -->|Wrap| F[No Patty question]
    D --> G{Side}
    E --> G
    F --> G
    G --> H[Fries]
    G --> I[Salad]
    H --> J[addToCart]
    I --> J
```

### Removing an item

```mermaid
flowchart LR
    U[Customer asks to remove an item] --> GC[getCart]
    GC --> M{One matching line?}
    M -->|Yes| RC[removeFromCart with the line id]
    M -->|Several| Q[Ask which one]
    Q --> RC
    RC --> S[Say what was removed]
```

### Final confirmation

```mermaid
flowchart LR
    A[Customer says no more items] --> B[getCart]
    B --> C[Summarize cart and ask to place]
    C --> D{Explicit confirmation?}
    D -->|Yes| E[placeOrder]
    D -->|No| F[Continue conversation]
```

`No` to “Would you like anything else?” means no more items. It is not final order confirmation.

---

## 14. Design Decisions

### Compact results

`AgentFunctions` builds one compact payload per tool, containing only what the next LLM decision needs. This reduces repeated prompt tokens.

### Full failure details

Validation failures remain detailed so the model can ask the exact missing question.

### Recursive modifier validation

Nested required groups are evaluated only under selected parent options.

### Deterministic totals

All prices, tax, and totals come from services, not LLM reasoning.

### Redis session isolation

Every call uses its own session ID and cart, preventing callers from sharing state.

---

## 15. Current Limitations

- Conversation history still contributes most of the prompt-token growth
- LLM provider TPM limits can interrupt long or tool-heavy sessions
- STT endpointing can mishear short modifier answers
- Quantities and options cannot be edited in place by voice: the agent removes the line and adds the item again
- Clearing the whole cart is not a voice tool (the cart UI can do it)
- Payments, delivery addresses, SMS, and email confirmation are outside the completed POC flow
