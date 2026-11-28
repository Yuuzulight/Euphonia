import { expect, test } from "vitest";
import { confirmReducer, type ConfirmState } from "./deleteConfirm";

const idle: ConfirmState = { phase: "idle" };

test("idle -> confirming -> deleting -> idle", () => {
  const c = confirmReducer(idle, { type: "ask", id: "a" });
  expect(c).toEqual({ phase: "confirming", id: "a" });
  const d = confirmReducer(c, { type: "confirm" });
  expect(d).toEqual({ phase: "deleting", id: "a" });
  expect(confirmReducer(d, { type: "done" })).toEqual(idle);
});

test("cancel (Keep / Escape) returns to idle", () => {
  expect(confirmReducer({ phase: "confirming", id: "a" }, { type: "cancel" })).toEqual(idle);
});

test("asking about another id switches the confirmation", () => {
  expect(confirmReducer({ phase: "confirming", id: "a" }, { type: "ask", id: "b" })).toEqual({ phase: "confirming", id: "b" });
});

test("deleting is not re-entrant and ignores ask/cancel/confirm", () => {
  const d: ConfirmState = { phase: "deleting", id: "a" };
  expect(confirmReducer(d, { type: "ask", id: "b" })).toBe(d);
  expect(confirmReducer(d, { type: "cancel" })).toBe(d);
  expect(confirmReducer(d, { type: "confirm" })).toBe(d);
});

test("confirm without a confirmation does nothing", () => {
  expect(confirmReducer(idle, { type: "confirm" })).toBe(idle);
});

test("a take turning busy closes that target's confirmation only", () => {
  expect(confirmReducer({ phase: "confirming", id: "a" }, { type: "busy", id: "a" })).toEqual(idle);
  const other: ConfirmState = { phase: "confirming", id: "a" };
  expect(confirmReducer(other, { type: "busy", id: "b" })).toBe(other);
  const d: ConfirmState = { phase: "deleting", id: "a" };
  expect(confirmReducer(d, { type: "busy", id: "a" })).toBe(d);
});
