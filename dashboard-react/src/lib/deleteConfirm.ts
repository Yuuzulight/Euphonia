// Two-step delete: idle -> confirming(id) -> deleting(id) -> idle.
export type ConfirmState =
  | { phase: "idle" }
  | { phase: "confirming"; id: string }
  | { phase: "deleting"; id: string };

export type ConfirmAction =
  | { type: "ask"; id: string }
  | { type: "confirm" }
  | { type: "cancel" }
  | { type: "busy"; id: string } // a take for this target started
  | { type: "done" };

export function confirmReducer(state: ConfirmState, action: ConfirmAction): ConfirmState {
  if (state.phase === "deleting") return action.type === "done" ? { phase: "idle" } : state; // not re-entrant
  switch (action.type) {
    case "ask":
      return { phase: "confirming", id: action.id };
    case "confirm":
      return state.phase === "confirming" ? { phase: "deleting", id: state.id } : state;
    case "busy":
      return state.phase === "confirming" && state.id === action.id ? { phase: "idle" } : state;
    case "cancel":
      return { phase: "idle" };
    default:
      return state;
  }
}
