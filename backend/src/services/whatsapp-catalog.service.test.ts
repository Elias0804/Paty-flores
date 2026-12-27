import assert from "node:assert/strict";
import test from "node:test";
import { parseCatalogProducts } from "./whatsapp-catalog.service.js";

test("parses valid catalog products and skips malformed entries", () => {
  const result = parseCatalogProducts([
    {
      id: "meta-1",
      retailer_id: "bouquet-1",
      name: "Buquê de rosas",
      description: "Rosas frescas",
      price: "R$ 89,90",
      currency: "BRL",
      product_type: "Buquês",
      image_url: "https://example.com/rosas.jpg",
    },
    {
      id: "meta-2",
      name: "Produto sem preço",
      currency: "BRL",
    },
  ]);

  assert.equal(result.parsed.length, 1);
  const parsedProduct = result.parsed[0];
  assert.ok(parsedProduct);
  assert.equal(parsedProduct.price, 89.9);
  assert.equal(parsedProduct.category, "Buquês");
  assert.equal(result.skipped.length, 1);
  const skippedProduct = result.skipped[0];
  assert.ok(skippedProduct);
  assert.match(skippedProduct.reason, /sem preço válido/i);
});

test("does not import duplicate catalog IDs twice", () => {
  const product = {
    id: "meta-1",
    name: "Buquê de rosas",
    price: 89.9,
    currency: "BRL",
  };
  const result = parseCatalogProducts([product, product]);

  assert.equal(result.parsed.length, 1);
  assert.equal(result.skipped.length, 1);
  const skippedProduct = result.skipped[0];
  assert.ok(skippedProduct);
  assert.match(skippedProduct.reason, /duplicado/i);
});
