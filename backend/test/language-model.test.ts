import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";

import { initializeLogger, llm } from "@livekit/agents";

import { createLanguageModel } from "../src/agent/language-model.js";

initializeLogger({ pretty: false, level: "silent" });

const QWEN = "qwen/qwen3.8-27b";
const LARGE = "openai/gpt-oss-120b";
const SMALL = "openai/gpt-oss-20b";

/** Answers as Groq does: a busy model is over its limit, any other says its own name. */
const groq = (...busy: string[]) => {
  const requests: { model: string; reasoning_effort?: string }[] = [];

  mock.method(globalThis, "fetch", async (_url: unknown, init: { body: string }) => {
    const request = JSON.parse(init.body);
    requests.push(request);

    if (busy.includes(request.model)) {
      return Response.json({ error: { message: "Rate limit reached" } }, { status: 429 });
    }

    const chunk = {
      id: "reply",
      object: "chat.completion.chunk",
      created: 0,
      model: request.model,
      choices: [{ index: 0, delta: { role: "assistant", content: request.model } }],
    };

    return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
      headers: { "content-type": "text/event-stream" },
    });
  });

  return requests;
};

const reply = async (model: string) => {
  const chatCtx = new llm.ChatContext();
  chatCtx.addMessage({ role: "user", content: "Hi" });

  let text = "";
  for await (const chunk of createLanguageModel("test-key", model).chat({ chatCtx })) {
    text += chunk.delta?.content ?? "";
  }

  return text;
};

afterEach(() => mock.restoreAll());

describe("the language model of a call", () => {
  it("is the configured one while that one answers", async () => {
    const requests = groq();

    assert.equal(await reply(QWEN), QWEN);
    assert.equal(requests.length, 1);
  });

  it("moves on to a gpt-oss model when the configured one is over its limit", async () => {
    groq(QWEN);

    assert.equal(await reply(QWEN), LARGE);
  });

  it("moves on to the smaller gpt-oss model when the larger one refuses too", async () => {
    groq(QWEN, LARGE);

    assert.equal(await reply(QWEN), SMALL);
  });

  it("asks the gpt-oss models, and only them, to think briefly", async () => {
    const requests = groq(QWEN, LARGE);

    await reply(QWEN);

    for (const request of requests) {
      assert.equal(request.reasoning_effort, request.model === QWEN ? undefined : "low");
    }
    assert.equal(new Set(requests.map(({ model }) => model)).size, 3);
  });

  it("lists a model once, also when the configured one is a gpt-oss model", () => {
    const models = createLanguageModel("test-key", LARGE).llms.map(({ model }) => model);

    assert.deepEqual(models, [LARGE, SMALL]);
  });
});
