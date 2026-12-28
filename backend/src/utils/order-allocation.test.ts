import assert from "node:assert/strict";
import test from "node:test";
import { getOrderAllocationError } from "./order-allocation.js";

test("accepts a complete split of cart quantities between saved addresses", () => {
  assert.equal(getOrderAllocationError(
    [{ productId: "roses", quantity: 3 }, { productId: "vase", quantity: 1 }],
    [
      { addressId: "home", items: [{ productId: "roses", quantity: 2 }] },
      { addressId: "friend", items: [{ productId: "roses", quantity: 1 }, { productId: "vase", quantity: 1 }] },
    ],
  ), null);
});

test("rejects missing, extra, or unlisted product quantities", () => {
  const cart = [{ productId: "roses", quantity: 2 }];
  assert.match(getOrderAllocationError(cart, [{ addressId: "home", items: [{ productId: "roses", quantity: 1 }] }]) ?? "", /Distribua/);
  assert.match(getOrderAllocationError(cart, [{ addressId: "home", items: [{ productId: "roses", quantity: 3 }] }]) ?? "", /Distribua/);
  assert.match(getOrderAllocationError(cart, [{ addressId: "home", items: [{ productId: "vase", quantity: 2 }] }]) ?? "", /Distribua/);
});

test("rejects repeated address and product allocations", () => {
  const cart = [{ productId: "roses", quantity: 2 }];
  assert.match(getOrderAllocationError(cart, [
    { addressId: "home", items: [{ productId: "roses", quantity: 1 }] },
    { addressId: "home", items: [{ productId: "roses", quantity: 1 }] },
  ]) ?? "", /endereço diferente/);
  assert.match(getOrderAllocationError(cart, [
    { addressId: "home", items: [{ productId: "roses", quantity: 1 }, { productId: "roses", quantity: 1 }] },
  ]) ?? "", /uma única vez por destinatário/);
});
