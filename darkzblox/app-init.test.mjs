import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("./app.js", import.meta.url), "utf8");

test("auth gender handlers use a collection query and do not abort app initialization", () => {
  assert.equal((app.match(/\$\$\("\[data-auth-gender\]"\)\.forEach/g) || []).length, 2);
  assert.doesNotMatch(app, /(^|\n)\s*\$\("\[data-auth-gender\]"\)\.forEach/m);
  assert.match(app, /\$\$\("\[data-view-target\]"\)\.forEach/);
});
