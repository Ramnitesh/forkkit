import assert from "node:assert/strict";
import test from "node:test";
import {
  businessSessionToken,
  isSameOrigin,
  readCookie,
  sessionCookieOptions,
  sessionToken,
} from "../../../../lib/auth/session-cookies.mjs";

const request = (headers = {}, method = "POST") =>
  new Request("https://indocia.test/api/x", { method, headers });

const cookie = { cookie: "other=1; s=tok.en.sig" };
const ours = { "sec-fetch-site": "same-origin" };

test("only our own pages count as the same origin", () => {
  assert.equal(isSameOrigin(request(ours)), true);
  /* A store subdomain is the same site, and still refused. */
  assert.equal(isSameOrigin(request({ "sec-fetch-site": "same-site" })), false);
  assert.equal(isSameOrigin(request({ "sec-fetch-site": "cross-site" })), false);
  /* Browsers without Sec-Fetch-Site are judged by Origin. */
  const host = { host: "indocia.test" };
  assert.equal(isSameOrigin(request({ ...host, origin: "https://indocia.test" })), true);
  assert.equal(isSameOrigin(request({ ...host, origin: "https://shop.indocia.test" })), false);
  assert.equal(isSameOrigin(request({ ...host, origin: "null" })), false);
  assert.equal(isSameOrigin(request(host)), false);
});

test("a cookie signs in reads, and writes only from our own pages", () => {
  assert.equal(readCookie(request(cookie), "s"), "tok.en.sig");
  assert.equal(sessionToken(request(cookie, "GET"), "s").token, "tok.en.sig");
  assert.equal(sessionToken(request({ ...cookie, ...ours }), "s").token, "tok.en.sig");
  assert.deepEqual(sessionToken(request(cookie), "s"), { token: null, refused: true });
  assert.deepEqual(sessionToken(request(), "s"), { token: null, refused: false });
});

test("the Authorization header still signs in", () => {
  const found = sessionToken(request({ ...cookie, authorization: "Bearer abc" }), "s");
  assert.deepEqual(found, { token: "abc", refused: false });
});

test("the cookie cannot be read by page scripts", () => {
  const options = sessionCookieOptions(60);
  assert.equal(options.httpOnly, true);
  assert.equal(options.sameSite, "lax");
  assert.equal(options.domain, undefined);
});

test("the dashboard's cookie is used only when the page asks for it", () => {
  const held = { cookie: "indocia-business-session=tok.en.sig" };
  const asks = { ...held, authorization: "Bearer cookie" };

  assert.equal(businessSessionToken(request(held, "GET")).token, null);
  assert.equal(businessSessionToken(request(asks, "GET")).token, "tok.en.sig");
  assert.equal(businessSessionToken(request({ ...asks, ...ours })).token, "tok.en.sig");
  assert.deepEqual(businessSessionToken(request(asks)), { token: null, refused: true });
  /* A token stored before the cookie still signs in. */
  const old = request({ authorization: "Bearer abc" });
  assert.deepEqual(businessSessionToken(old), { token: "abc", refused: false });
});
