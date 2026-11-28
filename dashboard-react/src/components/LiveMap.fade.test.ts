import { expect, test } from "vitest";
import { fade } from "./LiveMap";

test("fade keeps the colour and zeroes alpha for hex and rgb forms", () => {
  expect(fade("#aabbcc")).toBe("#aabbcc00");
  expect(fade("#abc")).toBe("#aabbcc00");
  expect(fade("rgb(10, 20, 30)")).toBe("rgba(10, 20, 30, 0)");
  expect(fade("rgba(10,20,30,0.5)")).toBe("rgba(10, 20, 30, 0)");
  expect(fade("rebeccapurple")).toBe("transparent");
});
