import assert from "node:assert/strict"
import test from "node:test"
import { isHomeSlug } from "./homeSlug"

test("home slug is index or the empty string", () => {
  assert.equal(isHomeSlug("index"), true)
  assert.equal(isHomeSlug(""), true)
})

test("missing slug (undefined or null) is not home", () => {
  assert.equal(isHomeSlug(undefined), false)
  assert.equal(isHomeSlug(null), false)
})

test("index inside a folder and ordinary chapter slugs are not home", () => {
  assert.equal(isHomeSlug("index/"), false)
  assert.equal(isHomeSlug("教學/index"), false)
  assert.equal(isHomeSlug("01-創世記/第1章"), false)
})
