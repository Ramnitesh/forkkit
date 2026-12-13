/*
 * Type and size limits for the bodies of the routes a stranger can reach.
 *
 * Only shapes are checked here. Which fields are required, and what is said when
 * one is missing, stays in each route. So every field may be left out or null,
 * and unknown fields are let through.
 */
import { z } from "zod";

export const text = (max) => z.string().max(max).nullish();
/** Names, store slugs, emails and other one-line values. */
export const short = text(200);
/** Notes, addresses, messages, links, and names the store itself can make long. */
export const long = text(2000);
export const phone = text(32);
export const code = text(64);
export const token = text(4096);
export const flag = z.boolean().nullish();

/** A number, or one written as text ("2"), or an empty string. */
export const number = z
  .union([
    z.number().finite(),
    z
      .string()
      .max(32)
      .refine((value) => Number.isFinite(Number(value))),
  ])
  .nullish();

export const id = z.union([z.string().max(200), z.number().finite()]).nullish();

const MAX_LINES = 200;
export const object = (shape) => z.object(shape).passthrough();
export const anyObject = object({}).nullish();
export const list = (item) => z.array(item).max(MAX_LINES).nullish();

/** `[id, ...]`, `[{ id, quantity }, ...]` or `{ id: quantity }`. */
const quantities = z
  .union([
    z.array(z.union([id, object({ id, resourceId: id, quantity: number, qty: number })])).max(MAX_LINES),
    z.record(z.string().max(200), number),
  ])
  .nullish();

const addons = list(z.union([long, object({ name: long, price: number }).nullish()]));

export const location = object({
  lat: number,
  lng: number,
  latitude: number,
  longitude: number,
  address: long,
}).nullish();

const customer = object({
  name: short,
  phone,
  email: short,
  address: long,
  tableNumber: short,
  googleMapsUrl: long,
  guests: number,
}).nullish();

export const line = object({
  productId: id,
  id,
  catalogId: id,
  name: long,
  /* checkout refuses a bad quantity itself, and names the problem */
  qty: z.union([z.number().finite(), z.string().max(32)]).nullish(),
  unitPrice: number,
  variantKey: long,
  variantLabel: long,
  variantOptionIds: anyObject,
  addonIds: list(id),
  addons,
  cakeMessage: long,
  diet: short,
  serviceType: short,
}).nullish();

const service = object({
  id,
  name: long,
  title: long,
  price: number,
  unitPrice: number,
  duration: z.union([z.number().finite(), z.string().max(200)]).nullish(),
  durationMinutes: z.union([z.number().finite(), z.string().max(200)]).nullish(),
  variantKey: long,
  variantLabel: long,
  variantOptionIds: anyObject,
  addonIds: list(id),
  addons,
}).nullish();

const stay = object({
  checkIn: short,
  checkOut: short,
  nights: number,
  guests: number,
  rooms: number,
  resourceIds: list(id),
  resourceQuantities: quantities,
  resourceNames: list(long),
  checkInTime: short,
  checkOutTime: short,
}).nullish();

const login = object({ phone, accessToken: token, pin: code, setupPin: flag });

export const publicBodies = {
  checkout: object({
    tenantSlug: short,
    customer,
    mode: short,
    scheduledAt: short,
    occasion: long,
    cakeMessage: long,
    notes: long,
    staffId: id,
    outletId: id,
    items: list(line),
    applyMembership: flag,
    couponBonusOptOut: flag,
    walletApplied: number,
    pointsRedeemed: number,
    paymentMethod: short,
    deliveryLocation: location,
    deliveryPincode: z.union([z.string().max(32), z.number().finite()]).nullish(),
  }),
  booking: object({
    tenantSlug: short,
    customer,
    bookingType: short,
    scheduledAt: short,
    checkOut: short,
    notes: long,
    occasion: long,
    service,
    resourceId: id,
    resourceIds: list(id),
    resourceQuantities: quantities,
    stay,
    rooms: number,
    guests: number,
    staffId: id,
    applyMembership: flag,
    couponBonusOptOut: flag,
    walletApplied: number,
  }),
  phoneSignup: object({
    accessToken: token,
    pinSetupToken: token,
    template: short,
    industry: short,
    setup: anyObject,
    businessName: short,
    slug: short,
    tagline: long,
    ownerName: short,
    whatsappNumber: phone,
    phone,
    address: long,
    location,
    ref: short,
    visitorId: short,
    attribution: anyObject,
  }),
  businessLogin: login,
  partnerLogin: login,
  partnerRegister: object({
    name: short,
    phone,
    email: short,
    accessToken: token,
    payoutMethod: short,
    payoutDetails: z.union([z.string().max(2000), object({})]).nullish(),
  }),
  loginOtpRequest: object({ phone, requireUserExists: flag, forPartner: flag, allowExistingUser: flag }),
  loginOtpVerify: object({ phone, code }),
  customerOtpRequest: object({ phone, tenantSlug: short }),
  customerOtpVerify: object({ phone, code, tenantSlug: short, couponCode: code }),
  couponCheck: object({ tenantSlug: short, code }),
  membership: object({
    action: short,
    membershipId: id,
    planId: id,
    amount: number,
    idempotencyKey: short,
  }),
  orderPayment: object({ action: short, orderId: id, returnUrl: long }),
};
