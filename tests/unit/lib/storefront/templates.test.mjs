import assert from "node:assert/strict";
import test from "node:test";

import { ALLOWED_TEMPLATES, TEMPLATES, buildStarter, getTemplateForIndustry } from "../../../../lib/storefront/templates.js";
import { INDUSTRIES } from "../../../../lib/business/industries.js";

test("every allowed store type has its own settings, not the bakery fallback", () => {
  for (const key of ALLOWED_TEMPLATES) {
    assert.ok(TEMPLATES[key], `${key} has no settings`);
  }
});

test("every industry signs up with settings that exist", () => {
  for (const { slug } of INDUSTRIES) {
    const template = getTemplateForIndustry(slug);
    if (template) assert.ok(TEMPLATES[template], `${slug} -> ${template}`);
  }
});

test("guest houses and fruit and vegetable stores get their own look", () => {
  assert.equal(buildStarter("guest_house"), TEMPLATES["guest-house"]);
  assert.equal(buildStarter("fresh_market").label, "Fruits & Vegetables");
});

test("cafés and spas are not given the restaurant and salon settings", () => {
  assert.equal(buildStarter("cafe").label, "Café");
  assert.equal(buildStarter("spa").label, "Spa");
});

test("the fruit and vegetable catalogue fits what signup creates", () => {
  /* lib/catalog/catalog.js keeps the first 2 categories and 8 products. */
  const { categories, products } = buildStarter("fresh_market");
  assert.equal(categories.length, 2);
  assert.equal(products.length, 8);
});

test("starter products belong to a category of their store type", () => {
  for (const key of ALLOWED_TEMPLATES) {
    const { categories, products } = buildStarter(key);
    const names = new Set(categories.map((category) => category.name));
    for (const product of products) {
      assert.ok(names.has(product.cat), `${key}: ${product.name} in ${product.cat}`);
      assert.ok(product.price > 0, `${key}: ${product.name} price`);
    }
  }
});
