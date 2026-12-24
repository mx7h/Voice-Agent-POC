# Database Schema

This document describes the Mongoose models in `backend/src/models`.

## Scope

The source defines five MongoDB models:

- `Restaurant`
- `Menu`
- `Order`
- `Analytics`
- `User`

The session, the cart and logins live in Redis; see the notes at the end.

---

## Schema Diagram

```mermaid
classDiagram
    class Restaurant {
        +ObjectId _id
        +String name
        +String slug
        +String description
        +String[] cuisines
        +String image
        +String address
        +String phone
        +String email
        +String openingHours
        +String timezone
        +Boolean isOpen
        +Date createdAt
        +Date updatedAt
    }

    class Menu {
        +ObjectId _id
        +ObjectId restaurantId
        +String name
        +String description
        +String category
        +Number basePrice
        +String image
        +Boolean available
        +Number preparationTime
        +String[] keywords
        +ModifierGroup[] modifierGroups
        +Date createdAt
        +Date updatedAt
    }

    class ModifierGroup {
        +String name
        +Boolean required
        +Boolean multiple
        +Number minSelection
        +Number maxSelection
        +ModifierOption[] options
    }

    class ModifierOption {
        +String name
        +Number price
        +Boolean available
        +ModifierGroup[] modifierGroups
    }

    class User {
        +ObjectId _id
        +String email
        +Boolean emailVerified
        +String googleSub
        +String passwordHash
        +String name
        +String picture
        +String phone
        +Number loginVersion
        +Date lastLoginAt
        +Date createdAt
        +Date updatedAt
    }

    class Order {
        +ObjectId _id
        +String sessionId
        +ObjectId userId
        +ObjectId restaurantId
        +String restaurantName
        +String orderNumber
        +String customerName
        +String customerPhone
        +String customerEmail
        +OrderItem[] items
        +Number subtotal
        +Number tax
        +Number total
        +String orderStatus
        +Date createdAt
        +Date updatedAt
    }

    class OrderItem {
        +ObjectId menuId
        +String itemName
        +Number quantity
        +Number basePrice
        +SelectedModifier[] selectedModifiers
        +Number totalPrice
    }

    class SelectedModifier {
        +String groupName
        +String optionName
        +Number price
    }

    class Analytics {
        +ObjectId _id
        +String sessionId
        +ObjectId restaurantId
        +ObjectId orderId
        +String status
        +Date callStartedAt
        +Date callEndedAt
        +Number durationSeconds
        +Number totalTurns
        +Number userTurns
        +Number assistantTurns
        +Number totalTokens
        +Number promptTokens
        +Number completionTokens
        +Number toolCalls
        +Number cartUpdates
        +Number totalLatency
        +Number latencySamples
        +Boolean orderPlaced
        +TimelineEvent[] timelineEvents
        +ErrorEvent[] errors
        +Date lastEventAt
        +Date createdAt
        +Date updatedAt
    }

    class TimelineEvent {
        +String type
        +String role
        +String text
        +String toolName
        +Mixed toolInput
        +Mixed toolOutput
        +Number latencyMs
        +Boolean success
        +Date createdAt
    }

    class ErrorEvent {
        +String message
        +Date createdAt
    }

    Restaurant "1" --> "*" Menu : restaurantId
    Restaurant "1" --> "*" Order : restaurantId
    User "0..1" --> "*" Order : userId
    Restaurant "1" --> "*" Analytics : restaurantId
    Menu "1" *-- "*" ModifierGroup : embeds
    ModifierGroup "1" *-- "*" ModifierOption : embeds
    ModifierOption "1" *-- "*" ModifierGroup : recursively embeds

    Order "1" *-- "*" OrderItem : embeds
    OrderItem "*" --> "1" Menu : menuId
    OrderItem "1" *-- "*" SelectedModifier : embeds


    Analytics "0..*" --> "0..1" Order : orderId
    Analytics "1" *-- "*" TimelineEvent : embeds
    Analytics "1" *-- "*" ErrorEvent : embeds
```

---

# 1. Restaurant

MongoDB model name:

```text
Restaurant
```

## Fields

| Field          | Type     |  Required | Default / Rules                             |
| -------------- | -------- | --------: | ------------------------------------------- |
| `name`         | String   |       Yes | Trimmed                                     |
| `slug`         | String   |        No | Unique when set; used in links (`/r/:slug`) |
| `description`  | String   |        No | Trimmed                                     |
| `cuisines`     | String[] |        No | Trimmed                                     |
| `image`        | String   |        No | —                                           |
| `address`      | String   |       Yes | Trimmed                                     |
| `phone`        | String   |       Yes | Trimmed                                     |
| `email`        | String   |       Yes | Lowercased and trimmed                      |
| `openingHours` | String   |       Yes | —                                           |
| `timezone`     | String   |        No | `"Asia/Kolkata"`                            |
| `isOpen`       | Boolean  |        No | `true`                                      |
| `createdAt`    | Date     | Automatic | Added by timestamps                         |
| `updatedAt`    | Date     | Automatic | Added by timestamps                         |

## Declared indexes

```js
{
  slug: 1;
} // unique, sparse
{
  name: 1;
}
```

---

# 2. Menu

MongoDB model name:

```text
Menu
```

## Fields

| Field             | Type            |  Required | Default / Rules                   |
| ----------------- | --------------- | --------: | --------------------------------- |
| `restaurantId`    | ObjectId        |       Yes | References `Restaurant`; indexed  |
| `name`            | String          |       Yes | Trimmed                           |
| `description`     | String          |        No | Trimmed                           |
| `category`        | String          |       Yes | Trimmed; indexed                  |
| `basePrice`       | Number          |       Yes | Minimum `0`                       |
| `image`           | String          |        No | —                                 |
| `available`       | Boolean         |        No | `true`; indexed                   |
| `preparationTime` | Number          |        No | `15`                              |
| `keywords`        | String[]        |        No | Each value lowercased and trimmed |
| `modifierGroups`  | ModifierGroup[] |        No | Embedded recursive modifier tree  |
| `createdAt`       | Date            | Automatic | Added by timestamps               |
| `updatedAt`       | Date            | Automatic | Added by timestamps               |

## ModifierGroup

Modifier groups are embedded subdocuments with `_id: false`.

| Field          | Type             | Required | Default / Rules  |
| -------------- | ---------------- | -------: | ---------------- |
| `name`         | String           |      Yes | Trimmed          |
| `required`     | Boolean          |       No | `false`          |
| `multiple`     | Boolean          |       No | `false`          |
| `minSelection` | Number           |       No | `0`              |
| `maxSelection` | Number           |       No | `1`              |
| `options`      | ModifierOption[] |       No | Embedded options |

## ModifierOption

Modifier options are embedded subdocuments with `_id: false`.

| Field            | Type            | Required | Default / Rules         |
| ---------------- | --------------- | -------: | ----------------------- |
| `name`           | String          |      Yes | Trimmed                 |
| `price`          | Number          |       No | `0`; minimum `0`        |
| `available`      | Boolean         |       No | `true`                  |
| `modifierGroups` | ModifierGroup[] |       No | Recursive nested groups |

## Recursive modifier example

```text
Chicken Combo
└── Entree
    ├── Burger
    │   └── Patty
    │       ├── Grilled Chicken
    │       └── Crispy Chicken
    └── Wrap
```

The recursion is implemented by adding `modifierGroups` to `modifierOptionSchema` after both embedded schemas are created.

## Declared indexes

```js
{ restaurantId: 1 }
{ category: 1 }
{ available: 1 }
{
  name: "text",
  description: "text",
  keywords: "text"
}
```

---

# 3. Order

MongoDB model name:

```text
Order
```

## Fields

| Field            | Type        |  Required | Default / Rules                             |
| ---------------- | ----------- | --------: | ------------------------------------------- |
| `sessionId`      | String      |       Yes | Indexed                                     |
| `userId`         | ObjectId    |        No | References `User`; missing for guest orders |
| `restaurantId`   | ObjectId    |        No | References `Restaurant`                     |
| `restaurantName` | String      |        No | Name at order time                          |
| `orderNumber`    | String      |       Yes | Unique                                      |
| `customerName`   | String      |       Yes | Trimmed                                     |
| `customerPhone`  | String      |       Yes | Trimmed                                     |
| `customerEmail`  | String      |        No | Lowercased and trimmed                      |
| `items`          | OrderItem[] |       Yes | Embedded order items                        |
| `subtotal`       | Number      |       Yes | Minimum `0`                                 |
| `tax`            | Number      |        No | `0`; minimum `0`                            |
| `total`          | Number      |       Yes | Minimum `0`                                 |
| `orderStatus`    | String      |        No | `"pending"`; indexed                        |
| `createdAt`      | Date        | Automatic | Added by timestamps                         |
| `updatedAt`      | Date        | Automatic | Added by timestamps                         |

## Order status enum

```text
pending
confirmed
preparing
completed
cancelled
```

## OrderItem

Order items are embedded subdocuments with `_id: false`.

| Field               | Type               | Required | Default / Rules    |
| ------------------- | ------------------ | -------: | ------------------ |
| `menuId`            | ObjectId           |      Yes | References `Menu`  |
| `itemName`          | String             |      Yes | Trimmed            |
| `quantity`          | Number             |      Yes | Minimum `1`        |
| `basePrice`         | Number             |      Yes | Minimum `0`        |
| `selectedModifiers` | SelectedModifier[] |       No | Embedded modifiers |
| `totalPrice`        | Number             |      Yes | Minimum `0`        |

## SelectedModifier

Selected modifiers are embedded subdocuments with `_id: false`.

| Field        | Type   | Required | Default / Rules |
| ------------ | ------ | -------: | --------------- |
| `groupName`  | String |      Yes | Trimmed         |
| `optionName` | String |      Yes | Trimmed         |
| `price`      | Number |      Yes | Minimum `0`     |

## Declared indexes

```js
{
  sessionId: 1;
}
{
  restaurantId: 1;
}
{
  orderNumber: 1;
} // unique
{
  orderStatus: 1;
}
{
  createdAt: -1;
}
{
  userId: 1;
  createdAt: -1;
}
```

---

# 4. Analytics

MongoDB model name:

```text
Analytics
```

One analytics document is stored per session because `sessionId` is unique.

## Core fields

| Field             | Type     |  Required | Default / Rules                             |
| ----------------- | -------- | --------: | ------------------------------------------- |
| `sessionId`       | String   |       Yes | Unique and indexed                          |
| `orderId`         | ObjectId |        No | References `Order`; default `null`; indexed |
| `status`          | String   |        No | `"active"`                                  |
| `callStartedAt`   | Date     |        No | Current time                                |
| `callEndedAt`     | Date     |        No | `null`                                      |
| `durationSeconds` | Number   |        No | `0`; minimum `0`                            |
| `lastEventAt`     | Date     |        No | Current time                                |
| `createdAt`       | Date     | Automatic | Added by timestamps                         |
| `updatedAt`       | Date     | Automatic | Added by timestamps                         |

## Analytics status enum

```text
active
completed
failed
```

## Turn and token metrics

| Field              | Type   | Default |
| ------------------ | ------ | ------: |
| `totalTurns`       | Number |     `0` |
| `userTurns`        | Number |     `0` |
| `assistantTurns`   | Number |     `0` |
| `totalTokens`      | Number |     `0` |
| `promptTokens`     | Number |     `0` |
| `completionTokens` | Number |     `0` |

All numeric fields above have a minimum value of `0`.

## Latency metrics

| Field            | Meaning                                 | Default |
| ---------------- | --------------------------------------- | ------: |
| `totalLatency`   | Total backend tool latency (ms)         |     `0` |
| `latencySamples` | Tool calls that measured more than 0 ms |     `0` |

The average backend tool latency is **derived when reading**: `totalLatency / latencySamples`. It is not stored, and the API still returns it as `averageLatency`. Token fields hold the latest cumulative LiveKit usage.

## Activity counters

| Field         | Type    | Default |
| ------------- | ------- | ------: |
| `toolCalls`   | Number  |     `0` |
| `cartUpdates` | Number  |     `0` |
| `orderPlaced` | Boolean | `false` |

## TimelineEvent

| Field        | Type           | Default / Rules                                     |
| ------------ | -------------- | --------------------------------------------------- |
| `type`       | String         | Required: `transcript`, `tool`, `order`, or `error` |
| `role`       | String or null | `user`, `assistant`, or `null`                      |
| `text`       | String         | `""`                                                |
| `toolName`   | String         | `""`                                                |
| `toolInput`  | Mixed          | `null`                                              |
| `toolOutput` | Mixed          | `null`                                              |
| `latencyMs`  | Number         | `0`                                                 |
| `success`    | Boolean        | `true`                                              |
| `createdAt`  | Date           | Current time                                        |

## ErrorEvent

| Field       | Type   | Default      |
| ----------- | ------ | ------------ |
| `message`   | String | —            |
| `createdAt` | Date   | Current time |

## Declared indexes

```js
{
  sessionId: 1;
} // unique
{
  orderId: 1;
}
{
  createdAt: -1;
}
```

---

# 5. User

MongoDB model name:

```text
User
```

## Fields

| Field           | Type    |  Required | Default / Rules                                                                               |
| --------------- | ------- | --------: | --------------------------------------------------------------------------------------------- |
| `email`         | String  |        No | Unique when set, lowercased. Removed when Google proves it belongs to somebody else           |
| `emailVerified` | Boolean |        No | `false`; `true` only when Google runs the mailbox                                             |
| `googleSub`     | String  |        No | Unique when set. Google's permanent id of the account                                         |
| `passwordHash`  | String  |        No | Salted scrypt hash; none once Google is connected. Not part of query results unless asked for |
| `name`          | String  |        No | Trimmed                                                                                       |
| `picture`       | String  |        No | Image address from Google                                                                     |
| `phone`         | String  |        No | Last number used for an order, to prefill the next one                                        |
| `loginVersion`  | Number  |        No | `0`. Goes up to end every login of the account                                                |
| `lastLoginAt`   | Date    |        No |                                                                                               |
| `createdAt`     | Date    | Automatic | Added by timestamps                                                                           |
| `updatedAt`     | Date    | Automatic | Added by timestamps                                                                           |

Admin rights are not stored: they follow from `ADMIN_EMAILS` on every request.

---

# Relationships

## Restaurant to Menu

```text
Restaurant 1 ──── * Menu
```

`Menu.restaurantId` references `Restaurant`.

## Menu recursive modifiers

```text
Menu
└── ModifierGroup[]
    └── ModifierOption[]
        └── ModifierGroup[]
            └── ModifierOption[]
```

This supports any depth of nested modifier groups.

## Order to Menu

```text
Order
└── OrderItem[]
    └── menuId → Menu
```

Order items preserve item names and prices at order time while retaining a reference to the original Menu document.

## Analytics to Order

```text
Analytics.orderId → Order
```

The relationship is optional because analytics starts before an order exists.

---

# Notes

1. No Mongoose `Session` or `Cart` model exists. The session and cart live in Redis as JSON (`session:<id>`, 30 minute idle timeout that every read extends):

   ```ts
   interface Session {
     sessionId: string;
     restaurantId: string; // fixed for the whole session
     userId?: string; // the account it belongs to; missing for guests
     customer: { name: string; phone: string } | null; // null until the guest fills in the form
     cart: { items: CartItem[]; subtotal: number; tax: number; total: number };
     currentState: "active" | "order_placed";
     createdAt: number;
   }
   interface CartItem {
     cartItemId: string;
     menuId: string;
     itemName: string;
     quantity: number;
     basePrice: number;
     totalPrice: number;
     selectedModifiers: {
       groupName: string;
       optionName: string;
       price: number;
     }[];
   }
   ```

   Writers lock `session-lock:<id>` while they change a session.

   Logins are in Redis too: `login:<SHA-256 of the cookie>` holds the user id, how they signed in and when. It ends after 7 days without use.

2. Modifier options are embedded without their own `_id`, so selected modifiers are identified by `groupName` + `optionName` and are priced from the menu document at the time they are added.

3. A modifier group is normalised when saved: a required group has `minSelection >= 1`, a single-select group has `maxSelection = 1`, and `maxSelection` is never below `minSelection`.

4. Order status values are exported as `ORDER_STATUSES` from the Order model.

5. Each index is declared once (field-level `index: true` or `schema.index()`).

6. Documents written by older versions may still contain removed fields (`toolEvents`, `llm*`, `cachedPromptTokens`, `firstResponseLatency`, order `discount` / `*Sent`, `modifierOptionId`). They are ignored, and `toolEvents` is never returned by the API.
