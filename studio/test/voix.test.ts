import { describe, expect, it } from "vitest";
import { syllables } from "../src/render/claude";
// the same lines, timed by atelier/parle.py: his mouth, the words of his bubble and his voice's sounds stay together
const PY: Record<string, [number, number, string][]> = {"« En forme ». Il soufflait comme une cafetière.": [[0.1, 0, "e"], [0.226, 1, "e"], [0.352, 2, "o"], [0.46, 2, "e"], [0.586, 3, "e"], [0.934, 4, "i"], [1.06, 5, "o"], [1.168, 5, "a"], [1.294, 6, "o"], [1.402, 6, "e"], [1.528, 7, "u"], [1.636, 7, "e"], [1.762, 8, "a"], [1.87, 8, "e"], [1.978, 8, "i"], [2.086, 8, "e"]], "21,9 km. 590 m de montée. À pied. Volontairement.": [[0.1, 0, "o"], [0.208, 0, "a"], [0.334, 1, "e"], [0.682, 2, "o"], [0.79, 2, "a"], [0.916, 3, "e"], [1.042, 4, "e"], [1.168, 5, "o"], [1.276, 5, "e"], [1.624, 6, "a"], [1.75, 7, "i"], [2.098, 8, "o"], [2.206, 8, "o"], [2.314, 8, "a"], [2.422, 8, "e"], [2.53, 8, "e"]], "À demain. Et lave-toi, merde.": [[0.1, 0, "a"], [0.226, 1, "e"], [0.334, 1, "a"], [0.682, 2, "e"], [0.808, 3, "a"], [0.916, 3, "e"], [1.024, 3, "o"], [1.262, 4, "e"], [1.37, 4, "e"]], "T'as vu l'œil qu'il a ? Ça m'étonne pas…": [[0.1, 0, "a"], [0.226, 1, "u"], [0.352, 2, "i"], [0.478, 3, "u"], [0.586, 3, "i"], [0.712, 4, "a"], [0.838, 5, "e"], [1.186, 6, "a"], [1.312, 7, "e"], [1.42, 7, "o"], [1.528, 7, "e"], [1.654, 8, "a"]]};
describe("Claude's voice", () => {
  it("says the same syllables at the same time in the app and in the packs", () => {
    for (const [text, want] of Object.entries(PY)) {
      const got = syllables(text);
      expect(got.map((s) => [s.w, s.v]), text).toEqual(want.map((s) => [s[1], s[2]]));
      got.forEach((s, i) => expect(s.t).toBeCloseTo(want[i][0], 3));
    }
  });
});
