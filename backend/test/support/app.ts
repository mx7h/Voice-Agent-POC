// Importing this file starts the app on databases of its own. It must be the first import of a test,
// so that the test environment is in place before anything else loads.
import "./environment.js";
import "./redis.js";
import "./google.js";

import type { AddressInfo } from "node:net";
import { after } from "node:test";

import { MongoMemoryServer } from "mongodb-memory-server-core";
import mongoose from "mongoose";

import app from "../../src/app.js";
import { connectDB } from "../../src/config/mongodb.js";
import { Call } from "../../src/models/call.model.js";
import { User } from "../../src/models/user.model.js";

const database = await MongoMemoryServer.create();

process.env.MONGO_URI = database.getUri("test");

await connectDB();
await Promise.all([User.init(), Call.init()]);

const server = app.listen(0, "127.0.0.1");

await new Promise((resolve) => server.once("listening", resolve));

export const apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;

after(async () => {
  server.close();
  server.closeAllConnections();

  await mongoose.disconnect();
  await database.stop();
});
