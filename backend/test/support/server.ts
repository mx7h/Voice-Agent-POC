/**
 * The backend for the browser tests of the website (`npm run test:server`): the real app with the
 * sample restaurants, on databases in memory. Nothing is limited, because all tests come from one
 * address, and `/test/google-token` stands in for signing in at Google.
 */
import "./environment.js";

import express from "express";
import { MongoMemoryServer } from "mongodb-memory-server-core";

import app from "../../src/app.js";
import { connectDB } from "../../src/config/mongodb.js";
import { Call } from "../../src/models/call.model.js";
import { Restaurant } from "../../src/models/restaurant.model.js";
import { User } from "../../src/models/user.model.js";

import { googleToken } from "./google.js";
import { turnLimitsOff } from "./redis.js";
import { seed } from "./seed.js";

const { PORT = "5055", WEBSITE_URL = "http://localhost:8091" } = process.env;

// Tests run at the same time, so each one that needs an admin has its own on each screen size.
const ADMIN_EMAILS = ["boss", "squatted"].flatMap((name) => [
  `${name}-desktop@gmail.com`,
  `${name}-phone@gmail.com`,
]);

Object.assign(process.env, {
  CLIENT_URL: WEBSITE_URL,
  MONGO_URI: (await MongoMemoryServer.create()).getUri("test"),
  ADMIN_EMAILS: ADMIN_EMAILS.join(),
  // Nobody answers here: calls get their token, and then fail.
  LIVEKIT_URL: "ws://127.0.0.1:5056",
});

turnLimitsOff();
await seed();
await connectDB();
await Promise.all([User.init(), Call.init()]);
await Restaurant.updateOne({ slug: "wok-and-bowl" }, { isOpen: false });

express()
  .post("/test/google-token", express.json(), (req, res) => {
    res.json({ credential: googleToken(req.body) });
  })
  .use(app)
  .listen(Number(PORT), "127.0.0.1", () => console.info(`Test backend on port ${PORT}`));
