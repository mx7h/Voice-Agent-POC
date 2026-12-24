# API Routes

## 1. Base URL

### Local development

```text
http://localhost:5000/api/v1
```

### Deployed backend

```text
https://voice-agent-poc-f2tv.onrender.com/api/v1
```

All routes below are relative to `/api/v1`.

The website calls the API through its own address (`/api/v1`), and passes the requests on to the backend. Only then do browsers keep the login cookie: `onrender.com` addresses count as unrelated websites. See [Deployment](deployment.md#103-rewrite-rules).

---

## 2. Response Format

Successful HTTP responses use a `success` flag and a `data` payload:

```json
{
  "success": true,
  "data": {}
}
```

Failed HTTP responses use a `success` flag and a message:

```json
{
  "success": false,
  "message": "Error message"
}
```

An error that the website reacts to also has a `code`, and sometimes `details`.

The exact fields inside `data` depend on the route.

---

## 3. Route Summary

| Area        | Method   | Route                                   | Access    |
| ----------- | -------- | --------------------------------------- | --------- |
| Health      | `GET`    | `/health`                               |           |
| Sessions    | `POST`   | `/sessions`                             |           |
| Sessions    | `GET`    | `/sessions/:sessionId`                  |           |
| Sessions    | `PUT`    | `/sessions/:sessionId/customer`         |           |
| Sessions    | `DELETE` | `/sessions/:sessionId`                  |           |
| LiveKit     | `POST`   | `/livekit/token/:sessionId`             | signed in |
| Accounts    | `GET`    | `/auth/me`                              |           |
| Accounts    | `POST`   | `/auth/register`                        |           |
| Accounts    | `POST`   | `/auth/login`                           |           |
| Accounts    | `POST`   | `/auth/google`                          |           |
| Accounts    | `POST`   | `/auth/logout`                          |           |
| Accounts    | `POST`   | `/auth/password`                        | signed in |
| Accounts    | `GET`    | `/me/orders`                            | signed in |
| Accounts    | `GET`    | `/me/orders/:orderId`                   | signed in |
| Accounts    | `POST`   | `/me/orders/claim`                      | signed in |
| Restaurants | `GET`    | `/restaurants`                          |           |
| Restaurants | `GET`    | `/restaurants/:slugOrId`                |           |
| Restaurants | `GET`    | `/restaurants/:slugOrId/menu`           |           |
| Restaurants | `PATCH`  | `/restaurants/:id`                      | admin     |
| Restaurants | `PATCH`  | `/restaurants/:id/status`               | admin     |
| Cart        | `GET`    | `/cart/:sessionId`                      |           |
| Cart        | `POST`   | `/cart/:sessionId/items`                |           |
| Cart        | `DELETE` | `/cart/:sessionId/items/:cartItemId`    |           |
| Cart        | `DELETE` | `/cart/:sessionId`                      |           |
| Orders      | `POST`   | `/orders/:sessionId`                    |           |
| Orders      | `GET`    | `/orders?sessionId=:sessionId`          |           |
| Orders      | `GET`    | `/orders`                               | admin     |
| Orders      | `GET`    | `/orders/:orderId?sessionId=:sessionId` |           |
| Orders      | `GET`    | `/orders/:orderId`                      | admin     |
| Orders      | `PATCH`  | `/orders/:orderId/status`               | admin     |
| Analytics   | `POST`   | `/analytics/:sessionId/start`           |           |
| Analytics   | `POST`   | `/analytics/:sessionId/turn`            |           |
| Analytics   | `POST`   | `/analytics/:sessionId/end`             |           |
| Analytics   | `GET`    | `/analytics/summary`                    | admin     |
| Analytics   | `GET`    | `/analytics/sessions`                   | admin     |
| Analytics   | `GET`    | `/analytics/:sessionId`                 | admin     |

Routes marked **signed in** need the login cookie and answer `401` without it. Routes marked **admin** need an admin (see [Security Notes](#14-security-notes)).

---

## 4. Health

### Check backend status

```http
GET /health
```

Example response:

```json
{
  "success": true,
  "message": "Server is healthy"
}
```

---

## 5. Sessions

A session represents one restaurant-ordering conversation. It belongs to one restaurant for its whole life, so the cart, the voice agent and the order all use that restaurant's menu. The same `sessionId` is used by the frontend, Redis cart, and voice agent.

### Create a session

```http
POST /sessions
```

```json
{
  "restaurantId": "restaurant-object-id"
}
```

An unknown restaurant answers `404`. An address may create 30 sessions in 10 minutes; after that the route answers `429`.

Example response:

```json
{
  "success": true,
  "data": {
    "sessionId": "cbcdec12-ec54-4fa0-8725-1d52c86d285a",
    "restaurantId": "restaurant-object-id",
    "currentState": "active"
  }
}
```

Creating a session initializes:

- A unique session ID
- Session state
- An empty Redis cart
- `customer: null`, until the guest gives their details

### Save the guest's details

```http
PUT /sessions/:sessionId/customer
```

```json
{
  "name": "Asha",
  "phone": "+91 98765 43210"
}
```

Both are required before an order can be placed. A missing name or an invalid phone number answers `400`.

### Get a session

```http
GET /sessions/:sessionId
```

Example response:

```json
{
  "success": true,
  "data": {
    "sessionId": "cbcdec12-ec54-4fa0-8725-1d52c86d285a",
    "restaurantId": "restaurant-object-id",
    "currentState": "active",
    "customer": {
      "name": "Asha",
      "phone": "+919876543210"
    },
    "cart": {
      "items": [],
      "subtotal": 0,
      "tax": 0,
      "total": 0
    }
  }
}
```

A session changed while signed in (cart, details, order or call) belongs to that account from then on. For everybody else it answers `404 Session not found`, on every route that takes a `sessionId`. Sessions of guests have no owner and work for whoever knows the id.

Current session states are:

```text
active
order_placed
```

---

## 6. LiveKit

### Generate a participant token

```http
POST /livekit/token/:sessionId
```

The route creates a short-lived (15 minute) token for the LiveKit room associated with the session.

- The visitor must be signed in, otherwise the route returns `401 Sign in to order by voice`.
- The session must exist and must not belong to another account, otherwise the route returns `404 Session not found`.
- The restaurant must be open.
- Every call gets its own room, named `<sessionId>_<8 characters>`. The agent answers only the first call in a room, so a token cannot be used again after hanging up.
- An account may start 10 calls in 10 minutes, an address 20 in an hour, and all visitors together `MAX_CALLS_PER_HOUR` (default 100) in an hour; after that the route answers `429`. Requests that fail the checks above do not count towards the total.
- Every token gets its own participant identity, so a second client can never replace the first one in a call.

Example response:

```json
{
  "success": true,
  "data": {
    "token": "livekit-participant-token",
    "url": "wss://voice-agent-poc-vx5xjz20.livekit.cloud",
    "room": "cbcdec12-ec54-4fa0-8725-1d52c86d285a_1f3a9c2e"
  }
}
```

The frontend connects with the returned URL and token:

```ts
await room.connect(url, token);
```

---

## 7. Restaurants

### List restaurants

```http
GET /restaurants
```

Example response:

```json
{
  "success": true,
  "data": [
    {
      "_id": "restaurant-object-id",
      "slug": "food-paradise",
      "name": "Food Paradise",
      "description": "Pizzas, burgers and filling combos.",
      "cuisines": ["Pizza", "Burgers"],
      "address": "Banjara Hills, Hyderabad",
      "openingHours": "10:00 AM - 11:00 PM",
      "isOpen": true
    }
  ]
}
```

### Get one restaurant

```http
GET /restaurants/:slugOrId
```

Takes the slug or the id. An unknown restaurant answers `404`.

Restaurant-open validation is also performed internally before order placement.

---

## 8. Menu

Menu documents are stored in MongoDB. Only available menu items are offered by the voice agent.

### Get the menu of a restaurant

```http
GET /restaurants/:slugOrId/menu
```

Example response:

```json
{
  "success": true,
  "data": [
    {
      "_id": "menu-object-id",
      "restaurantId": "restaurant-object-id",
      "name": "Margherita Pizza",
      "description": "Classic cheese pizza",
      "basePrice": 299,
      "category": "Pizza",
      "available": true,
      "modifierGroups": []
    },
    {
      "_id": "menu-object-id",
      "restaurantId": "restaurant-object-id",
      "name": "Chicken Combo",
      "description": "Chicken entree with a side",
      "basePrice": 399,
      "category": "Combo",
      "available": true,
      "modifierGroups": []
    }
  ]
}
```

### Nested modifiers

Example response showing nested modifiers:

```json
{
  "success": true,
  "data": {
    "_id": "menu-object-id",
    "name": "Chicken Combo",
    "basePrice": 399,
    "category": "Combo",
    "available": true,
    "modifierGroups": [
      {
        "name": "Entree",
        "required": true,
        "multiple": false,
        "minSelection": 1,
        "maxSelection": 1,
        "options": [
          {
            "_id": "modifier-object-id",
            "name": "Burger",
            "price": 0,
            "available": true,
            "modifierGroups": [
              {
                "name": "Patty",
                "required": true,
                "multiple": false,
                "minSelection": 1,
                "maxSelection": 1,
                "options": [
                  {
                    "_id": "modifier-object-id",
                    "name": "Grilled Chicken",
                    "price": 0,
                    "available": true,
                    "modifierGroups": []
                  },
                  {
                    "_id": "modifier-object-id",
                    "name": "Crispy Chicken",
                    "price": 30,
                    "available": true,
                    "modifierGroups": []
                  }
                ]
              }
            ]
          },
          {
            "_id": "modifier-object-id",
            "name": "Wrap",
            "price": 0,
            "available": true,
            "modifierGroups": []
          }
        ]
      },
      {
        "name": "Side",
        "required": true,
        "multiple": false,
        "minSelection": 1,
        "maxSelection": 1,
        "options": [
          {
            "_id": "modifier-object-id",
            "name": "Fries",
            "price": 0,
            "available": true,
            "modifierGroups": []
          },
          {
            "_id": "modifier-object-id",
            "name": "Salad",
            "price": 20,
            "available": true,
            "modifierGroups": []
          }
        ]
      }
    ]
  }
}
```

A nested modifier group applies only when its parent option is selected. For example, the `Patty` group applies to `Burger`, not to `Wrap`.

---

## 9. Cart

The cart is stored in Redis and scoped by `sessionId`.

### Get the cart

```http
GET /cart/:sessionId
```

Example response:

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "cartItemId": "cart-item-uuid",
        "menuId": "menu-object-id",
        "itemName": "Chicken Combo",
        "quantity": 1,
        "basePrice": 399,
        "selectedModifiers": [
          {
            "groupName": "Entree",
            "optionName": "Burger",
            "price": 0
          },
          {
            "groupName": "Patty",
            "optionName": "Grilled Chicken",
            "price": 0
          },
          {
            "groupName": "Side",
            "optionName": "Salad",
            "price": 20
          }
        ],
        "totalPrice": 419
      }
    ],
    "subtotal": 419,
    "tax": 20.95,
    "total": 439.95
  }
}
```

### Add an item

```http
POST /cart/:sessionId/items
```

Example request:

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

The service validates:

- The menu item exists
- The menu item is available
- Quantity is a positive integer
- Required top-level modifiers are selected
- Required nested modifiers are selected only for selected parent options
- Group and option names are valid (case-insensitive) and the option is available
- Minimum and maximum selection rules are respected
- Prices are loaded from the menu document. Any `price` sent by the client is ignored

Send names only. `name` is accepted as an alias of `optionName`. Cart and order lines store each modifier as
`{ groupName, optionName, price }`. Missing required groups return `400` with a message such as
`Please select: Size`. The voice agent applies exactly the same rules.

### Remove an item

```http
DELETE /cart/:sessionId/items/:cartItemId
```

### Clear the cart

```http
DELETE /cart/:sessionId
```

Example response:

```json
{
  "success": true,
  "data": {
    "items": [],
    "subtotal": 0,
    "tax": 0,
    "total": 0
  }
}
```

---

## 10. Orders

Orders are persisted in MongoDB.

### Place an order

```http
POST /orders/:sessionId
```

Example request:

```json
{
  "confirmed": true
}
```

Example response:

```json
{
  "success": true,
  "data": {
    "_id": "order-object-id",
    "sessionId": "cbcdec12-ec54-4fa0-8725-1d52c86d285a",
    "orderNumber": "ORD-1784804519497-3FE8F8",
    "orderStatus": "confirmed",
    "subtotal": 419,
    "tax": 20.95,
    "total": 439.95
  }
}
```

After successful placement:

- The order is saved in MongoDB
- The analytics record is linked to the order
- The Redis cart is cleared
- The session state becomes `order_placed`

### Get the orders of a session

```http
GET /orders?sessionId=:sessionId
```

Returns the latest 50 orders placed from that session, newest first.

### Get all orders (admin)

```http
GET /orders
```

Returns the latest 200 orders.

### Get one order

```http
GET /orders/:orderId?sessionId=:sessionId
```

Only the session that placed the order can read it, and an order of an account only while signed in to that account. Without `sessionId` the route is for admins.

### Update order status (admin)

```http
PATCH /orders/:orderId/status
```

Example request:

```json
{
  "orderStatus": "preparing"
}
```

Supported states: `pending`, `confirmed`, `preparing`, `completed`, `cancelled`. The confirmed ordering flow creates an order with a confirmed status.

Placing an order is atomic per session: the cart is checked, saved as an order and cleared under a session lock, so a double click can only create one order.

---

## 11. Analytics

Analytics are stored per voice session.

Tracked values include:

- Call duration
- User and assistant turns
- Prompt, completion, and total tokens
- Cart updates
- Tool calls and tool latency (the average ignores calls that measured 0 ms)
- Latest cumulative LLM token usage
- Errors
- Order placement

### Start analytics

```http
POST /analytics/:sessionId/start
```

### Record a turn

```http
POST /analytics/:sessionId/turn
```

Example request:

```json
{
  "role": "user"
}
```

Valid roles:

```text
user
assistant
```

### End analytics

```http
POST /analytics/:sessionId/end
```

Example request:

```json
{
  "status": "completed"
}
```

### Get summary

```http
GET /analytics/summary
```

Example response:

```json
{
  "success": true,
  "data": {
    "totalCalls": 18,
    "completedCalls": 18,
    "failedCalls": 0,
    "ordersPlaced": 8,
    "totalTurns": 157,
    "totalToolCalls": 70,
    "totalCartUpdates": 19,
    "totalPromptTokens": 222209,
    "totalCompletionTokens": 8059,
    "totalTokens": 230268,
    "averageDurationSeconds": 97,
    "averageLatency": 432
  }
}
```

### Get all analytics sessions (admin)

```http
GET /analytics/sessions
```

Returns the latest 100 calls as summaries **without** their timelines. `orderId` is populated with
`total`, `orderStatus` and `orderNumber` only.

### Get analytics by session (admin)

```http
GET /analytics/:sessionId
```

Returns one call including its full `timelineEvents`.

---

## 12. Session and Order Flow

```mermaid
flowchart LR
    R[GET /restaurants] --> A[POST /sessions]
    A --> B[POST /livekit/token/:sessionId]
    B --> C[Join LiveKit room]
    C --> D[Agent uses menu and cart tools]
    D --> E[Agent pushes cart_updated, frontend refetches GET /cart/:sessionId]
    E --> F[Customer explicitly confirms]
    F --> P[PUT /sessions/:sessionId/customer]
    P --> G[POST /orders/:sessionId]
    G --> H[Order saved]
    H --> I[Cart cleared]
    H --> J[Analytics linked]
```

---

## 13. Accounts

A visitor signs in with Google, or with an email address and a password. Every sign-in answers with the user and sets the login cookie:

```json
{
  "success": true,
  "data": {
    "id": "user-object-id",
    "name": "Asha",
    "email": "asha@example.com",
    "phone": "",
    "picture": null,
    "method": "password",
    "isAdmin": false
  }
}
```

`method` is how the visitor signed in this time: `google` or `password`.

### Who am I

```http
GET /auth/me
```

Answers `{ "user": null | {...}, "googleClientId": "..." | null }`. Without a client id the website hides the Google button.

### Create an account

```http
POST /auth/register
```

```json
{
  "name": "Asha",
  "email": "asha@example.com",
  "password": "at least 8 characters"
}
```

A password has 8 to 128 characters, and may not be a common one or the email address. An address that has an account answers `409`. The address is not checked, because the project cannot send email yet.

### Sign in with a password

```http
POST /auth/login
```

Takes `email` and `password`. A wrong password and an unknown address give the same `401`.

### Sign in with Google

```http
POST /auth/google
```

Takes `credential`, the ID token from Google's button. The backend checks its signature, issuer, expiry and that it was made for `GOOGLE_CLIENT_ID`.

When the address already has an account with a password, the answer is `409` with `"code": "password_required"`, because nobody ever checked who created that account. The website then sends the same `credential` again with one of:

- `password`: connects Google to that account. The password stops working and every device is signed out, because whoever created the account knows the password.
- `startFresh: true`: creates a new account. The old one loses the address and can no longer be opened. Possible only when `details.canStartFresh` is true: Google runs the mailbox (Gmail or Workspace), so the address surely belongs to this visitor.

### Change the password

```http
POST /auth/password
```

Takes `currentPassword` and `newPassword`, and signs out every other device.

### Orders of the account

`GET /me/orders` returns the latest 50, from every device. `POST /me/orders/claim` takes `{ "sessionIds": [...] }` and adds the guest orders of those sessions to the account; the website does this after signing in.

---

## 14. Security Notes

- Never expose MongoDB, Redis, LiveKit secret, Groq, or Deepgram credentials to the frontend.
- **Admin routes** (marked _admin_ above: analytics reads, listing every order, order status changes and restaurant updates) are open to visitors who signed in **with Google** to an address in `ADMIN_EMAILS`. A password login to the same address gives no admin rights. The list is checked on every request.
  - The older way still works: an `x-admin-key` header equal to the backend's `ADMIN_API_KEY`. With that unset, everybody else gets `503`.
  - After 10 wrong keys in 15 minutes an address gets `429`, even with the right key.
  - The key is not part of the frontend. Staff type it on the analytics page, and it is kept in that browser tab only.
- **Login cookie**: a random value that scripts cannot read (`HttpOnly`, `SameSite=Lax`, and `Secure` with the `__Host-` prefix on https). Redis stores only its hash. It ends after 7 days without use, after 30 days in any case, on signing out, and on other devices when the password changes.
- **Passwords** are stored as salted scrypt hashes. At most 2 are worked on at once and 20 wait; beyond that signing in answers `503`.
- **Other websites**: a changing request whose `Origin` is not `CLIENT_URL` answers `403`.
- **Limits**, answered with `429`. An IPv6 address counts as its whole /64 network:
  - New accounts: 10 per address in an hour
  - Sign-ins and password changes: 30 per address in 15 minutes. Passwords tried for one email address: 10 per visitor in 15 minutes, 100 in total in an hour
  - Orders: 10 per address and 5 per session in an hour
  - Cart changes, and saving customer details: 60 per address in a minute each
  - Call events (`/analytics/:sessionId/*`): 120 per address in a minute, and only for an existing session
- An order can hold at most 20 of one cart line, 50 lines and a total of ₹50,000.
- A session id acts as the guest's secret: it unlocks that session's cart and orders until the session belongs to an account. Ids are random UUIDs, and the routes that list session ids are admin only.
- The frontend may receive a short-lived LiveKit participant token.
- Do not commit `.env` or `secrets.env`.
- Rotate any credential that was committed or shared publicly.
