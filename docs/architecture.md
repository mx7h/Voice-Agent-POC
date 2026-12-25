# Architecture

## 1. System Overview

The Voice Ordering Agent POC is a distributed full-stack application that allows a restaurant customer to interact with an AI ordering assistant through a browser-based voice call.

The system combines:

- A React frontend for voice interaction, live transcript, cart, orders, and analytics
- A Node.js/Express backend for REST APIs and LiveKit token generation
- A LiveKit Cloud agent for real-time voice orchestration
- Deepgram for speech-to-text and text-to-speech
- Groq for LLM reasoning and tool selection
- Redis for active sessions and carts
- MongoDB for persistent restaurant, menu, order, and analytics data

## 2. High-Level Architecture

```mermaid
flowchart LR
    C[Customer Browser]

    subgraph Frontend
        UI[React UI]
        LKClient[LiveKit Client]
        Redux[Redux Store]
        Poller[Cart Polling Hook]
    end

    subgraph Backend
        API[Express REST API]
        Token[LiveKit Token Service]
        Services[Business Services]
        Repos[Repositories]
    end

    subgraph LiveKitCloud[LiveKit Cloud]
        Room[LiveKit Room]
        Agent[LiveKit Voice Agent]
    end

    subgraph Providers
        STT[Deepgram STT]
        LLM[Groq LLM]
        TTS[Deepgram TTS]
    end

    subgraph Data
        Redis[(Redis)]
        Mongo[(MongoDB)]
    end

    C --> UI
    UI --> Redux
    UI --> LKClient
    UI --> API
    Poller --> API

    API --> Token
    API --> Services
    Services --> Repos
    Services --> Redis
    Repos --> Mongo

    LKClient <--> Room
    Agent <--> Room

    Agent --> STT
    Agent --> LLM
    Agent --> TTS

    Agent --> Services
    Services --> Redis
    Services --> Mongo
```

## 3. Core Components

### 3.1 Frontend

The frontend is built with React, TypeScript, Vite, Redux Toolkit, Tailwind CSS, shadcn/ui, Axios, React Router, and the LiveKit client SDK.

Main responsibilities:

- List the restaurants, and open one at `/r/:slug`
- Create one ordering session per restaurant, and keep its cart for the next visit
- Sign visitors in with Google or a password, and ask guests to sign in before a call
- Collect the guest's name and phone before an order
- Request a LiveKit token from the backend
- Connect the customer to the LiveKit room
- Publish microphone audio
- Play the agent's audio response
- Display caller and agent transcripts
- Refresh the cart when the agent signals a change over the LiveKit data channel (with a slow polling fallback)
- Display menu, orders, analytics, and status information
- Keep the active session ID consistent across UI, cart refresh, analytics, and LiveKit

Main frontend modules:

```text
src/
├── api/                  # one axios module per backend resource (*.api.ts)
├── components/
│   ├── analytics/        # AnalyticsPanel, AdminKeyForm
│   ├── auth/             # SignInDialog, UserMenu, ChangePasswordForm, ...
│   ├── cart/             # CartPanel, CartItemRow, PlaceOrderButton
│   ├── common/           # BrandMark, EmptyState, ErrorState, FoodIcon, Loading, ...
│   ├── layout/           # AppShell, Header, StatusBar
│   ├── menu/             # MenuList, MenuItemCard, MenuCategories, MenuSearch
│   ├── order/            # OrderDetails, OrderStatusBadge, GuestDetailsDialog
│   ├── restaurant/       # RestaurantCard, RestaurantInfo, RestaurantStatusBadge
│   ├── transcript/       # TranscriptPanel, VoiceCallButton (LiveKit call)
│   └── ui/               # shadcn/ui primitives (generated)
├── hooks/                # useCartPolling, useOnline, useOrderPlaced, useSignIn
├── lib/                  # errors, food-icons, format, google, storage, utils (shadcn cn helper)
├── pages/                # one folder per route, each with index.tsx
├── redux/
│   ├── slices/           # auth, cart, menu, order, restaurant, session, transcript
│   ├── hooks.ts
│   └── store.ts
└── types/
```

### 3.2 Backend API

The backend is built with Node.js, Express, TypeScript, Mongoose, Redis, and the LiveKit Server SDK.

Main responsibilities:

- Create accounts, check sign-ins and keep logins
- Create and retrieve ordering sessions
- Generate LiveKit access tokens
- Serve restaurant and menu data
- Handle cart CRUD
- Place and retrieve orders
- Make the record of every voice call, and report the figures to admins
- Expose REST endpoints to the frontend
- Share Redis and MongoDB data with the LiveKit agent

Main backend layers:

```text
Route
  ↓
Controller
  ↓
Service
  ↓
Repository
  ↓
MongoDB / Redis
```

### 3.3 LiveKit Voice Agent

The LiveKit agent runs as a cloud worker and receives a job when a customer joins a room.

Main responsibilities:

- Join the LiveKit room
- Claim the call record of the room, once; it names the session and the restaurant. A room without one is closed
- Offer only that restaurant's menu
- End the call politely after `MAX_CALL_MINUTES` (default 10)
- Receive customer audio
- Convert speech to text using Deepgram
- Send conversation context and tool definitions to Groq
- Execute structured tools
- Convert the response to speech using Deepgram
- Publish agent audio and transcription back to the room
- Write turns, tool calls, tokens, errors and how the call ended to the call record
- LiveKit's own recording of audio and transcripts is switched off

The agent does not need a direct inbound HTTP call from the backend. It connects outbound to LiveKit Cloud and receives room jobs automatically.

## 4. Session Architecture

The session ID is the main correlation key across the entire application.

```mermaid
sequenceDiagram
    participant F as Frontend
    participant B as Backend
    participant R as Redis
    participant L as LiveKit
    participant A as Agent

    F->>B: POST /sessions { restaurantId }
    B->>R: Create session and empty cart
    B-->>F: sessionId

    F->>B: POST /calls { sessionId }
    B->>B: Make the call record
    B-->>F: token + LiveKit URL + room=sessionId_random

    F->>L: Connect with token
    L->>A: Dispatch room job

    A->>A: Claim the call record of the room
    A->>R: Read active session/cart
```

The following values must always match (the LiveKit participant identity is **not** one of them: every token gets its own `caller-<uuid>` identity, so a second client can never replace the first):

```text
Frontend Redux session ID
Frontend active session ID
Call record session ID
Agent session ID
Redis session key
Cart refresh session ID
```

## 5. Voice Pipeline

```mermaid
sequenceDiagram
    participant U as Customer
    participant F as Frontend
    participant LK as LiveKit Room
    participant A as Voice Agent
    participant STT as Deepgram STT
    participant LLM as Groq LLM
    participant T as Agent Tools
    participant TTS as Deepgram TTS

    U->>F: Speaks through microphone
    F->>LK: Publishes audio track
    LK->>A: Streams customer audio
    A->>STT: Speech audio
    STT-->>A: Transcript

    A->>LLM: Prompt + history + tools
    LLM-->>A: Tool call or natural response

    alt Tool call required
        A->>T: Execute structured tool
        T-->>A: Tool result
        A->>LLM: Tool result
        LLM-->>A: Final response
    end

    A->>TTS: Response text
    TTS-->>A: Audio
    A->>LK: Publish audio + transcript
    LK-->>F: Agent audio + transcript
    F-->>U: Plays voice response
```

## 6. Agent Tool Architecture

The agent uses tools to prevent hallucinated menu items, prices, modifiers, and order state.

### `listMenu`

Returns available menu summaries:

```text
id
name
category
price
availability
```

### `searchMenu`

Searches the menu using customer language such as:

```text
chicken
burger
combo
pizza
drink
dessert
```

### `getMenuItem`

Returns one item's full details:

```text
id
name
description
category
base price
availability
required modifier groups
optional modifier groups
available choices
```

### `addToCart`

Validates:

- Menu item availability
- Positive integer quantity
- Required modifier groups
- Valid modifier options
- Modifier group limits

Then it updates the Redis cart.

### `getCart`

Returns:

- Items
- Quantity
- Selected modifiers
- Item totals
- Subtotal
- Tax
- Final total

### `placeOrder`

Places the order only after explicit customer confirmation.

It:

- Validates the cart
- Verifies restaurant availability
- Asks the browser for the guest's name and phone when they are missing
- Saves the order to MongoDB
- Updates analytics
- Clears the Redis cart
- Marks the session as order placed

## 7. Cart Architecture

The cart is stored in Redis because it is temporary, frequently updated, and shared between the backend and the agent.

```mermaid
flowchart LR
    A[Agent addToCart Tool] --> CS[Cart Service]
    CS --> R[(Redis Session Cart)]
    A -->|data channel: cart_updated| F[Frontend]
    F --> API[GET /cart/:sessionId]
    API --> CS
    CS --> R
    R --> API
    API --> F
    P[Fallback poller, every 5 s] --> API
```

When the agent changes the cart or places an order it publishes a small JSON message on the LiveKit room data channel (topic `app`): `{"type":"cart_updated"}` `{"type":"order_placed","orderId":"..."}` or `{"type":"details_needed"}`. The frontend refetches the cart, shows a link to the order, or opens the details form. When the guest has saved the form, the browser publishes `{"type":"details_saved"}` and the agent goes on with the order.

A slow REST poll (every 5 seconds, skipped when nothing changed) remains as a fallback.

Why this design:

- Works across the Render backend and the LiveKit Cloud agent, which are separate processes
- No Socket.IO dependency
- Same Redis cart is visible to both agent and frontend
- Every cart or order change runs under a per-session Redis lock, so the agent, the REST API and a double click cannot overwrite each other (reads extend the 30 minute session timeout)

## 8. Menu and Modifier Model

```mermaid
classDiagram
    class Restaurant {
      ObjectId _id
      String name
      String phone
      String address
      Boolean isOpen
    }

    class Menu {
      ObjectId _id
      ObjectId restaurantId
      String name
      String description
      Number basePrice
      String category
      Boolean available
      ModifierGroup[] modifierGroups
    }

    class ModifierGroup {
      String name
      Boolean required
      Boolean multiple
      Number minSelection
      Number maxSelection
      ModifierOption[] options
    }

    class ModifierOption {
      ObjectId _id
      String name
      Number price
      Boolean available
      ModifierGroup[] modifierGroups
    }

    Restaurant "1" --> "*" Menu
    Menu "1" --> "*" ModifierGroup
    ModifierGroup "1" --> "*" ModifierOption
    ModifierOption "0..1" --> "*" ModifierGroup : nested modifiers
```

Nested modifiers are supported by allowing modifier options to contain additional modifier groups.

Example:

```text
Meal
└── Burger
    └── Patty Choice
        ├── Chicken
        └── Veg
```

## 9. Order Architecture

```mermaid
sequenceDiagram
    participant U as Customer
    participant A as Agent
    participant C as Cart Service
    participant R as Redis
    participant O as Order Service
    participant M as MongoDB
    participant AN as Analytics

    U->>A: Confirms final order
    A->>C: getCart
    C->>R: Read cart
    R-->>C: Cart data
    C-->>A: Items and total

    A->>O: placeOrder(sessionId)
    O->>M: Save order
    M-->>O: Created order
    O->>AN: Record order placed
    O->>R: Clear cart
    O-->>A: Order number and status
    A-->>U: Order confirmation
```

Orders are persisted in MongoDB because they must remain available after the call ends.

## 10. Data Storage Strategy

### Redis

Used for short-lived, frequently changing state:

- Active session
- Customer data during the call
- Current cart
- Session status
- Current ordering state
- Logins, under a hash of the cookie

Example session state:

```json
{
  "sessionId": "uuid",
  "restaurantId": "restaurant-object-id",
  "currentState": "active",
  "customer": {
    "name": "Customer",
    "phone": "0000000000"
  },
  "cart": {
    "items": [],
    "subtotal": 0,
    "tax": 0,
    "total": 0
  }
}
```

### MongoDB

Used for persistent data:

- Restaurants
- Menus
- Orders
- Analytics
- Users

## 11. Analytics Architecture

Analytics are collected from the frontend, backend services, and LiveKit agent.

Tracked metrics include:

- Total calls
- Completed calls
- Failed calls
- Orders placed
- Total turns
- User turns
- Agent turns
- Tool calls
- Cart updates
- Prompt tokens
- Completion tokens
- Total tokens
- Tool latency
- Call duration
- First-response latency where available
- LLM timing values where exposed by the provider

```mermaid
flowchart TD
    F[Frontend] -->|turns, start, end| API[Analytics API]
    A[Agent] -->|tokens| AS[Analytics Service]
    T[Tool Execution] -->|tool latency and result| AS
    C[Cart Service] -->|cart updates| AS
    O[Order Service] -->|order placed| AS

    API --> AS
    AS --> M[(MongoDB Analytics)]
    M --> D[Analytics Dashboard]
```

## 12. Frontend State Management

Redux Toolkit stores the main client state.

Main slices:

```text
sessionSlice
restaurantSlice
menuSlice
cartSlice
orderSlice
transcriptSlice
```

The `sessionSlice` stores:

```ts
interface SessionState {
  sessionId: string | null;
  status: "idle" | "creating" | "ready" | "error";
  error: string | null;
}
```

The application uses one source of truth for the active session. The session is created when a voice call starts or when a manual cart action requires one. The browser remembers one session per restaurant, so a guest can switch restaurants without losing a cart.

## 13. Deployment Architecture

```mermaid
flowchart TB
    User[Customer Browser]

    subgraph Render
        FE[Frontend Static Site]
        BE[Backend Web Service]
    end

    subgraph LiveKit
        LC[LiveKit Cloud Room]
        LA[LiveKit Cloud Agent]
    end

    subgraph ExternalServices
        MG[(MongoDB Atlas)]
        UP[(Upstash Redis)]
        DG[Deepgram]
        GQ[Groq]
    end

    User --> FE
    FE --> BE
    FE <--> LC
    LC <--> LA

    BE --> MG
    BE --> UP

    LA --> MG
    LA --> UP
    LA --> DG
    LA --> GQ
```

### Frontend

```text
Platform: Render Static Site
Build: npm install && npm run build
Publish directory: dist
```

### Backend

```text
Platform: Render Web Service
Runtime: Node
Build: npm install && npm run build
Start: npm run server:start
```

### Agent

```text
Platform: LiveKit Cloud
Deployment command: lk agent deploy .
```

### Database

```text
MongoDB Atlas
```

### Session Store

```text
Upstash Redis
```

## 14. Security Boundaries

### Frontend-safe values

- LiveKit participant token
- LiveKit server URL
- Public backend API URL
- Google OAuth client ID

### Backend or agent only

- LiveKit API key
- LiveKit API secret
- Groq API key
- Deepgram API key
- MongoDB URI
- Redis URL

The backend generates short-lived LiveKit participant tokens. Provider secrets are never sent to the frontend.

- The website and the API share one address, so that the login cookie is first-party. The website passes `/api/*` on to the backend
- Only signed-in visitors can start a call
- A session and an order that belong to an account are visible to that account alone
- Admin rights need a Google login with an address in `ADMIN_EMAILS`. Anybody can create a password account with somebody else's address, so a password login gives none
- `ADMIN_API_KEY`: the older way in. Staff type it on the analytics page; it is not in the frontend bundle
- Starting sessions and calls is rate limited per address, and calls also in total, because every call costs speech and LLM credit
- A guest's order can be read only with the session that placed it, or by an admin

## 15. Reliability Considerations

### Session consistency

The session ID must not be created independently in multiple components.

Current approach:

- `withSession` (session slice) is the only place that creates a session, for calls and cart actions alike
- Opening a restaurant restores that restaurant's session; an expired one is replaced
- Cart polling receives the active session ID directly

### Provider failures

Possible provider failures:

- Deepgram `401`: invalid or expired API key
- Groq `429`: rate limit exceeded; the agent switches to its fallback models
- Render cold start: initial API delay
- Redis connectivity issue: cart/session unavailable
- MongoDB connectivity issue: menu/order/analytics unavailable

### Graceful cleanup

On disconnect:

- Microphone track is stopped
- Remote audio elements are removed
- LiveKit room disconnects
- Analytics session is ended
- The session and cart stay, so the guest can go on by hand or call again

## 16. Performance Considerations

Current optimization areas:

- Keep agent prompt concise
- Keep tool descriptions short
- Return menu summaries instead of full menu objects
- Return full modifiers only from `getMenuItem`
- Limit conversation history
- Use a faster Groq model for demo and low latency
- Keep Redis for active cart/session data
- Push cart changes over the LiveKit data channel and poll only as a slow fallback
- Avoid duplicate frontend session creation

## 17. Known Architectural Limitations

- The POC uses browser voice instead of production SIP telephony
- Cart updates rely on the LiveKit data channel with a polling fallback; there is no general server push for other data
- LLM history can increase token usage over long calls
- Third-party rate limits may affect the voice experience
- Payments are not included
- No email is sent: addresses of password accounts are not checked, and a forgotten password cannot be reset
- SMS and email confirmation may be stubbed rather than sent through production providers

## 18. Future Architecture Improvements

- SIP/phone number integration
- Conversation memory trimming and summarization
- Provider fallback for STT, TTS, and LLM
- Background notification queue
- Real SMS and email providers
- Email verification and password reset
- Separate logins for restaurant owners
- Multi-restaurant tenancy
- Distributed tracing and structured observability
- Retry and circuit-breaker patterns
- Automated integration and end-to-end tests
