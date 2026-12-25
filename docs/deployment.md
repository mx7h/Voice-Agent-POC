# Deployment Guide

## 1. Deployment Overview

The Voice Ordering Agent POC is deployed across multiple cloud services:

```mermaid
flowchart LR
    U[Customer Browser] --> F[Render Static Site]
    F --> B[Render Backend API]
    F <--> L[LiveKit Cloud Room]

    L <--> A[LiveKit Cloud Agent]
    A --> STT[Deepgram STT]
    A --> LLM[Groq LLM]
    A --> TTS[Deepgram TTS]

    B --> M[(MongoDB Atlas)]
    B --> R[(Upstash Redis)]

    A --> M
    A --> R
```

| Component              | Platform           |
| ---------------------- | ------------------ |
| Frontend               | Render Static Site |
| Backend                | Render Web Service |
| Voice agent            | LiveKit Cloud      |
| Database               | MongoDB Atlas      |
| Session and cart store | Upstash Redis      |
| Speech-to-text         | Deepgram           |
| Language model         | Groq               |
| Text-to-speech         | Deepgram           |

---

## 2. Prerequisites

Before deployment, create accounts and projects for:

- Render
- LiveKit Cloud
- MongoDB Atlas
- Upstash Redis
- Groq
- Deepgram

Install the required local tools:

```bash
node --version
npm --version
git --version
lk --version
```

Recommended:

```text
Node.js 20 or later
LiveKit CLI
Git
```

---

## 3. Repository Structure

The deployment assumes this structure:

```text
Voice-Agent-POC/
├── backend/
│   ├── src/
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   ├── package.json
│   └── vite.config.ts
├── docs/
├── README.md
└── .gitignore
```

Commit the latest working version before deploying:

```bash
git add .
git commit -m "Prepare production deployment"
git push origin main
```

---

## 4. MongoDB Atlas Setup

### 4.1 Create the database

1. Create a MongoDB Atlas cluster.
2. Create a database user.
3. Add a network-access rule.
4. Copy the connection string.

Example:

```env
MONGO_URI=mongodb+srv://USERNAME:PASSWORD@CLUSTER.mongodb.net/voice-ordering-agent
```

Replace:

```text
USERNAME
PASSWORD
CLUSTER
```

Do not commit the real URI.

### 4.2 Seed the database

From the backend directory:

```bash
cd backend
npm install
npm run seed
```

Confirm that the following collections contain data:

```text
restaurants
menus
```

The seed adds four sample restaurants with their menus. Running it again resets those samples to their original details and never deletes anything.

Orders and analytics are created during application use.

---

## 5. Upstash Redis Setup

1. Create an Upstash Redis database.
2. Copy the Redis connection URL.
3. Use the TLS-enabled URL when provided.

Example:

```env
REDIS_URL=rediss://default:PASSWORD@HOST.upstash.io:6379
```

Redis stores:

- Active sessions
- Current session state
- Temporary carts
- Customer details during a call

Do not expose the Redis URL to the frontend.

---

## 6. LiveKit Cloud Setup

### 6.1 Create a LiveKit project

Create a LiveKit Cloud project and copy:

```env
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your_api_key
LIVEKIT_API_SECRET=your_api_secret
```

The backend uses these values to generate participant tokens.

The deployed agent receives its LiveKit connection credentials through LiveKit Cloud.

### 6.2 Install and authenticate the LiveKit CLI

Install the CLI using the official method for your operating system.

Verify:

```bash
lk --version
```

Authenticate:

```bash
lk cloud auth
```

Select the correct LiveKit Cloud project when prompted.

---

## 7. Deepgram Setup

Create a valid Deepgram API key with access to:

- Speech-to-text
- Text-to-speech

Agent secret:

```env
DEEPGRAM_API_KEY=your_deepgram_api_key
```

Enter the key without quotes or surrounding spaces.

A Deepgram `401` error normally means:

- The key is invalid
- The key has expired
- The key was copied incorrectly
- The environment variable name is wrong
- The agent was not restarted after the secret changed

---

## 8. Groq Setup

Create a Groq API key.

Agent secrets:

```env
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=llama-3.1-8b-instant
```

The selected model should support the tool-calling behavior required by the agent.

Groq limits each model separately. When `GROQ_MODEL` refuses a request, for example with a `429` because it is over its limit, `openai/gpt-oss-120b` takes over for the rest of the call, and then `openai/gpt-oss-20b`. The list is in `backend/src/agent/language-model.ts`. The customer only gets no answer when all of them refuse.

Current limits: <https://console.groq.com/settings/limits>

---

## 9. Backend Deployment on Render

### 9.1 Create the service

Create a new Render **Web Service** connected to the GitHub repository.

Use:

```text
Runtime: Node
Root Directory: backend
Build Command: npm install && npm run build
Start Command: npm run server:start
```

### 9.2 Backend environment variables

Add these variables in Render:

```env
NODE_ENV=production
PORT=5000

CLIENT_URL=https://YOUR-FRONTEND.onrender.com

MONGO_URI=mongodb+srv://...
REDIS_URL=rediss://...

LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your_livekit_api_key
LIVEKIT_API_SECRET=your_livekit_api_secret

# "Continue with Google", see 9.5. Without it visitors can only use a password.
GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com

# Google accounts with admin rights, separated by commas: analytics reads, the all-orders list,
# order status updates and restaurant updates
ADMIN_EMAILS=you@gmail.com

# Older way into the admin routes. Remove it once signing in with Google works.
ADMIN_API_KEY=a_long_random_string

# Optional: voice calls that may start per hour, all visitors together (default 100)
# MAX_CALLS_PER_HOUR=100
# Only if the agent has another longest call than 10 minutes: the same number here
# MAX_CALL_MINUTES=10
```

Render normally provides its own runtime port. The backend should read:

```ts
process.env.PORT;
```

### 9.3 Deploy the backend

Trigger a manual deployment or push to the configured branch.

Production backend:

```text
https://voice-agent-poc-f2tv.onrender.com
```

API base URL:

```text
https://voice-agent-poc-f2tv.onrender.com/api/v1
```

### 9.4 Verify the backend

Test a health route if configured:

```bash
curl https://voice-agent-poc-f2tv.onrender.com/api/v1/health
```

Test the restaurant list (copy an `_id` for the next step):

```bash
curl https://voice-agent-poc-f2tv.onrender.com/api/v1/restaurants
```

Test menu retrieval:

```bash
curl https://voice-agent-poc-f2tv.onrender.com/api/v1/restaurants/food-paradise/menu
```

Test session creation:

```bash
curl -X POST \
  -H "Content-Type: application/json" \
  -d '{"restaurantId":"RESTAURANT_ID"}' \
  https://voice-agent-poc-f2tv.onrender.com/api/v1/sessions
```

If the health route is mounted outside `/api/v1`, use the path defined in the final backend router.

### 9.5 Create the Google client

In the [Google Cloud console](https://console.cloud.google.com/auth/clients):

1. Set up the consent screen: app name, support email, audience **External**. Only the basic profile and email address are used, so Google does not have to review the app.
2. Create a client of type **Web application**.
3. Under **Authorized JavaScript origins**, add the website address, `http://localhost` and `http://localhost:8080`. No redirect address is needed.
4. Under **Audience**, publish the app. With only the basic profile and email address, everybody can sign in before that too.
5. Copy the client ID into `GOOGLE_CLIENT_ID`. The client secret is not used.

Admins should turn on two-step verification for their Google account.

---

## 10. Frontend Deployment on Render

### 10.1 Create the static site

Create a new Render **Static Site** connected to the same repository.

Use:

```text
Root Directory: frontend
Build Command: npm install && npm run build
Publish Directory: dist
```

### 10.2 Frontend environment variable

Add:

```env
VITE_API_URL=/api/v1
```

The website must call the API through its own address. With the address of the backend here, browsers refuse the login cookie and nobody can sign in.

Vite only exposes variables prefixed with `VITE_`.

Do not add these secrets to the frontend:

```text
LIVEKIT_API_SECRET
GROQ_API_KEY
DEEPGRAM_API_KEY
MONGO_URI
REDIS_URL
```

### 10.3 Rewrite rules

Add two rewrite rules in Render, in this order. The first passes API requests on to the backend:

```text
Source: /api/*
Destination: https://voice-agent-poc-f2tv.onrender.com/api/*
Action: Rewrite
```

The second serves the website for every other address:

```text
Source: /*
Destination: /index.html
Action: Rewrite
```

It prevents `404` errors when refreshing routes such as:

```text
/r/food-paradise
/orders
/analytics
```

### 10.4 Update backend CORS

After the frontend URL is generated, update the backend environment variable:

```env
CLIENT_URL=https://YOUR-FRONTEND.onrender.com
```

Redeploy the backend after changing it.

---

## 11. LiveKit Agent Deployment

### 11.1 Prepare agent secrets

Create a local secret file that is excluded from Git:

```text
backend/secrets.env
```

Example:

```env
MONGO_URI=mongodb+srv://...
REDIS_URL=rediss://...

GROQ_API_KEY=your_groq_api_key
DEEPGRAM_API_KEY=your_deepgram_api_key

GROQ_MODEL=llama-3.1-8b-instant
```

Never commit this file.

Add it to `.gitignore`:

```gitignore
.env
.env.*
secrets.env
```

### 11.2 Create the agent deployment

From the backend directory:

```bash
cd backend
lk agent create --secrets-file ./secrets.env .
```

If the agent already exists, deploy the latest code:

```bash
lk agent deploy .
```

### 11.3 View agent status

```bash
lk agent status
```

### 11.4 View logs

```bash
lk agent logs
```

On Windows, when `lk` is not available in `PATH`, invoke the installed executable directly:

```powershell
& "C:\Users\marya\AppData\Local\Microsoft\WinGet\Packages\LiveKit.LiveKitCLI_Microsoft.Winget.Source_8wekyb3d8bbwe\lk.exe" agent deploy .
```

---

## 12. Production Environment Summary

### Backend

```env
NODE_ENV=production
CLIENT_URL=https://YOUR-FRONTEND.onrender.com
MONGO_URI=...
REDIS_URL=...
LIVEKIT_URL=wss://voice-agent-poc-vx5xjz20.livekit.cloud
LIVEKIT_API_KEY=...
LIVEKIT_API_SECRET=...
GOOGLE_CLIENT_ID=...
ADMIN_EMAILS=...
ADMIN_API_KEY=...
```

### Frontend

```env
VITE_API_URL=/api/v1
```

### LiveKit agent

```env
MONGO_URI=...
REDIS_URL=...
GROQ_API_KEY=...
DEEPGRAM_API_KEY=...
GROQ_MODEL=llama-3.1-8b-instant
```

---

## 13. Deployment Order

The backend, the website and the agent share the call records, so release them together, the backend and website first. A new agent refuses every call of a server from before call records. An agent from before call records still answers, but records nothing, so the one-call rule does not hold until it is replaced.

The backend, the frontend and the voice agent share the session format, the room names and the API paths. When one of those changes, release all three together; a mix of old and new versions cannot take orders.

Use this order to reduce configuration problems:

```text
1. MongoDB Atlas
2. Upstash Redis
3. LiveKit Cloud project
4. Deepgram and Groq keys
5. Backend deployment
6. Frontend deployment
7. Update backend CLIENT_URL
8. LiveKit agent deployment
9. Seed production database if required
10. Run the end-to-end test
```

---

## 14. End-to-End Verification

After every deployment, complete this test.

### Step 1: Load the frontend

Confirm that:

- The page loads
- Menu data appears
- No CORS error appears
- Direct route refresh works

### Step 2: Start a voice session

Confirm that:

- A guest who taps the microphone is asked to sign in, and the cart is still there afterwards
- Signing in works with Google and with a password, and survives a refresh
- A new session ID is created
- The LiveKit connection succeeds
- Microphone permission is requested
- The agent joins the room
- The greeting is played

### Step 3: Test speech-to-text

Say:

```text
What is available on the menu?
```

Confirm that:

- Customer speech appears in the transcript
- Deepgram does not return `401`
- The agent understands the request

### Step 4: Test text-to-speech

Confirm that:

- The agent response is audible
- The agent transcript appears
- The response is not duplicated

### Step 5: Test tools

Ask for a menu item with modifiers.

Confirm:

- `searchMenu` runs
- `getMenuItem` runs
- Valid modifier choices are suggested
- `addToCart` runs
- The cart panel updates

### Step 6: Test order placement

Confirm:

- The agent calls `getCart`
- The cart total is spoken in rupees
- The agent requests final confirmation
- `placeOrder` succeeds
- The cart clears
- The new order appears on the Orders page

### Step 7: Test analytics

Confirm:

- The call count increases
- Turns, tool calls and token usage of the call are recorded
- Order count increases for an order placed by voice
- After hanging up, the call shows its duration and `completed`
- A second call from another tab, while one is running, is refused

---

## 15. Troubleshooting

### Frontend cannot reach backend

Check:

```env
VITE_API_URL
CLIENT_URL
```

Confirm that the `/api/*` rewrite rule exists and stands above the `/*` rule.

### Signing in does not work

- "This website may not use the API": `CLIENT_URL` on the backend is not exactly the address of the website.
- Signed out again after every refresh: `VITE_API_URL` is not `/api/v1`, so the browser refuses the cookie.
- No Google button: `GOOGLE_CLIENT_ID` is missing on the backend.
- Google shows an error: the website address is missing from the authorized JavaScript origins.

### LiveKit connection fails

Check:

```env
LIVEKIT_URL
LIVEKIT_API_KEY
LIVEKIT_API_SECRET
```

Confirm that the backend token response contains:

```json
{
  "token": "...",
  "url": "wss://...",
  "room": "session-id"
}
```

### Agent does not join

Run:

```bash
lk agent status
lk agent logs
```

Confirm the agent deployment is active and connected to the correct LiveKit project.

### Deepgram returns `401`

Update:

```env
DEEPGRAM_API_KEY=valid_key
```

Then redeploy:

```bash
lk agent deploy .
```

### Groq returns `429`

The agent has already tried its fallback models by then (see section 8). Possible fixes:

- Reduce conversation history
- Shorten instructions
- Shorten tool descriptions
- Use a smaller model
- Wait for the rate-limit window to reset
- Increase provider limits

### Cart does not update

Verify that these identifiers are identical:

```text
Frontend active session ID
Redux session ID
LiveKit room name
Agent session ID
Cart refresh session ID
Redis session ID
```

### Frontend route returns `404`

Add the Render rewrite:

```text
/* → /index.html
```

with action:

```text
Rewrite
```

### Backend sleeps or responds slowly

Render free services may cold-start after inactivity. Open the backend or retry after the initial request completes.

---

## 16. Security Checklist

Before deployment:

- Do not commit `.env`
- Do not commit `secrets.env`
- Do not expose provider keys in the frontend
- Keep the LiveKit API secret on the backend
- Rotate any exposed key
- Restrict MongoDB users appropriately
- Use TLS Redis URLs
- Configure CORS for the deployed frontend
- Avoid logging full secrets or access tokens
- Store production secrets in platform environment settings

---

## 17. Final Deployment Checklist

```text
[ ] Latest code pushed to GitHub
[ ] MongoDB connection works
[ ] Production menu data exists
[ ] Redis connection works
[ ] Backend Render deployment succeeds
[ ] Frontend Render build succeeds
[ ] Both rewrite rules are configured, `/api/*` first
[ ] Signing in works and survives a refresh
[ ] Backend CLIENT_URL matches frontend URL
[ ] LiveKit token route works
[ ] Agent deployment is active
[ ] Deepgram STT works
[ ] Groq tool calling works
[ ] Deepgram TTS works
[ ] Cart updates live
[ ] Order placement works
[ ] Orders page shows the order
[ ] Analytics page updates
[ ] No secrets are committed
```
