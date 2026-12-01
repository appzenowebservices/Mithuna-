import { expect, it } from "vitest";

// CI probe: intentionally fails once so the negative path is observable in
// GitHub Actions. Reverted by the next commit on this branch.
it("CI negative probe (expected to fail)", () => {
  expect("green").toBe("red");
});
