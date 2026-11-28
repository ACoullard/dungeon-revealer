import { describe, expect, it } from "vitest";
import type { PubSub } from "@graphql-yoga/subscription";
import { ChatPubSubConfig, createChat } from "./chat";

const createTestChat = () =>
  createChat({
    pubSub: {
      publish: () => undefined,
      subscribe: () => {
        throw new Error("Not used in tests.");
      },
    } as unknown as PubSub<ChatPubSubConfig>,
  });

const send = (rawContent: string, variables: Record<string, string> = {}) => {
  const chat = createTestChat();
  const error = chat.addUserMessage({
    authorName: "Tester",
    rawContent,
    variables,
  });
  const [message] = chat.getMessages();
  return { error, message };
};

describe("chat user messages", () => {
  it("stores plain text", () => {
    const { error, message } = send("Hello party");
    expect(error).toBe(null);
    expect(message).toMatchObject({
      type: "USER_MESSAGE",
      authorName: "Tester",
      content: "Hello party",
    });
  });

  it("rolls inline dice notation", () => {
    const { error, message } = send("Attack [1d20]");
    expect(error).toBe(null);
    if (message.type !== "USER_MESSAGE") throw new Error("Unexpected type.");
    expect(message.diceRolls).toHaveLength(1);
    expect(message.diceRolls[0].result).toBeGreaterThanOrEqual(1);
    expect(message.diceRolls[0].result).toBeLessThanOrEqual(20);
    expect(message.content).toBe("Attack {0}");
  });

  it("renders liquid templates with the message context", () => {
    const { error, message } = send("{{ context.authorName }} waves");
    expect(error).toBe(null);
    expect(message).toMatchObject({ content: "Tester waves" });
  });

  it("supports the diceRoll filter and renderDiceRoll tag", () => {
    const { error, message } = send(
      '{% assign attackRoll = "2d6" | diceRoll %}Hit for {% renderDiceRoll attackRoll %}',
    );
    expect(error).toBe(null);
    if (message.type !== "USER_MESSAGE") throw new Error("Unexpected type.");
    expect(message.content).toBe("Hit for {r0}");
    expect(message.referencedDiceRolls).toHaveLength(1);
    expect(message.referencedDiceRolls[0].result).toBeGreaterThanOrEqual(2);
    expect(message.referencedDiceRolls[0].result).toBeLessThanOrEqual(12);
  });

  it("reports template errors instead of storing the message", () => {
    const chat = createTestChat();
    const error = chat.addUserMessage({
      authorName: "Tester",
      rawContent: "{% if %}",
      variables: {},
    });
    expect(typeof error).toBe("string");
    expect(chat.getMessages()).toHaveLength(0);
  });

  it("does not allow templates to read files", () => {
    const chat = createTestChat();
    const error = chat.addUserMessage({
      authorName: "Tester",
      rawContent: '{% include "secret.txt" %}',
      variables: {},
    });
    expect(typeof error).toBe("string");
    expect(chat.getMessages()).toHaveLength(0);
  });
});
