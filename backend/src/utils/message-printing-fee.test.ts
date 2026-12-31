import assert from "node:assert/strict";
import test from "node:test";
import { getMessagePrintingFee } from "./message-printing-fee.js";

test("charges the fixed printing fee only when a message will be printed", () => {
  assert.equal(getMessagePrintingFee(null), 0);
  assert.equal(getMessagePrintingFee("   "), 0);
  assert.equal(getMessagePrintingFee("Feliz aniversário!"), 5);
});
