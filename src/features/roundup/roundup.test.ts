import assert from "node:assert/strict";
import { ingestSpend, parseSpendNotification, roundUpSpare } from "./roundup.ts";

assert.equal(roundUpSpare(14.4), 0.6);
assert.equal(roundUpSpare(15), 0);
assert.equal(roundUpSpare(0.01), 0.99);

const p = parseSpendNotification("You spent €14.40 at Rewe");
assert.ok(p);
assert.equal(p!.currency, "EUR");
assert.equal(p!.amount, 14.4);

const e = ingestSpend("You spent €14.40 at Rewe", true);
assert.ok(e);
assert.equal(e!.spare, 0.6);
assert.equal(e!.simulated, true);

console.log("roundup tests ok");
