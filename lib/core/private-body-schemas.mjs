/*
 * Type and size limits for the bodies of the signed-in routes, on the same terms
 * as public-body-schemas.mjs: shapes only, every field may be left out or null,
 * and unknown fields are let through. A field a route already checks and names
 * in its own error message is left out, so that message stays.
 */
import { z } from "zod";

import {
  anyObject,
  code,
  flag,
  id,
  line,
  long,
  object,
  phone,
  short,
  token,
} from "./public-body-schemas.mjs";

/*
 * A number, or short text. Unlike the public rules, what the text says is left to
 * the route, which names the problem ("Price must be zero or more.").
 */
const number = z.union([z.number().finite(), z.string().max(32)]).nullish();

/** One slice (about 2000 lines) of a fingerprint device's attendance export. */
const punchFile = z.string().max(300000).nullish();

/** Text a store writes at length, such as a product description. */
const content = z.string().max(20000).nullish();

/*
 * Lists a store builds up (its products, customers, price combinations) are far
 * longer than one order, so only order lines keep the 200 limit.
 */
const MAX_ENTRIES = 5000;
const list = (item) => z.array(item).max(MAX_ENTRIES).nullish();
const anyList = list(z.unknown());
const ids = list(id);
const links = list(long);

/** Saved JSON that a screen sends back as it got it. */
const stored = z
  .union([z.string().max(20000), z.array(z.unknown()).max(MAX_ENTRIES), object({}), z.number(), z.boolean()])
  .nullish();

/** A list, or the same thing typed as one string. */
const listOrText = z.union([content.unwrap().unwrap(), z.array(z.unknown()).max(MAX_ENTRIES)]).nullish();

const FIELDS = {
  /* ids */
  id,
  categoryId: id,
  customerId: id,
  excludeOrderId: id,
  membershipId: id,
  orderId: id,
  outletId: id,
  planId: id,
  groupId: id,
  runId: id,
  renewRunId: id,
  productId: id,
  recipientId: id,
  requestId: id,
  paymentRequestId: id,
  resourceId: id,
  storefrontId: id,
  tenantId: id,
  userId: id,
  assignedStaffId: id,
  featureKeys: ids,
  resourceIds: ids,
  ids,
  customerIds: ids,
  applicableProductIds: listOrText,
  applicableCategoryIds: listOrText,

  /* one-line values */
  cashfreeOrderId: short,
  serialNumber: short,
  punchFile,
  biometricPin: short,
  currentPin: short,
  newPin: short,
  seoTitle: short,
  seoDesc: short,
  googleVerification: long,
  accountType: short,
  action: short,
  barcode: short,
  bookingType: short,
  businessDate: short,
  businessEmail: short,
  checkIn: short,
  checkOut: short,
  couponCode: code,
  code,
  date: short,
  decision: short,
  dayOfWeek: z.union([z.string().max(32), z.number()]).nullish(),
  diet: short,
  email: short,
  endTime: short,
  eventType: short,
  expiryDate: short,
  featureKey: short,
  groupName: short,
  icon: long,
  idempotencyKey: short,
  industry: short,
  manufacturingDate: short,
  mode: short,
  operation: short,
  paymentRef: short,
  paymentSource: short,
  paymentStatus: short,
  paymentType: short,
  method: short,
  payoutMethod: short,
  periodMonth: z.union([z.string().max(32), z.number()]).nullish(),
  primaryColor: short,
  accentColor: short,
  qualifiesOn: short,
  recipientType: short,
  responsibility: long,
  commissionRate: number,
  managerCommissionRate: number,
  role: short,
  scheduledAt: short,
  sender: short,
  sku: short,
  hsnSac: short,
  docTypeOverride: short,
  buyerGstin: short,
  gstin: short,
  legalName: short,
  gstRate: number,
  taxInclusive: flag,
  slug: short,
  startTime: short,
  status: short,
  template: short,
  time: short,
  type: short,
  unit: short,
  upiTransactionId: short,
  variantPricingMode: short,
  walletPot: short,
  zone: short,

  /* secrets */
  accessToken: token,
  tempPassword: token,

  phone,
  whatsappNumber: phone,

  /* longer text and links */
  name: long,
  tagline: long,
  label: long,
  note: long,
  notes: long,
  reason: long,
  adminNote: long,
  resolutionNote: long,
  trackingNote: long,
  groupDescription: content,
  description: content,
  address: long,
  occasion: long,
  folder: long,
  image: long,
  logo: long,
  banner: long,
  endpoint: long,
  pagePath: long,
  paymentScreenshot: long,

  /* numbers */
  amount: number,
  amountPaid: number,
  applicationWindowDays: number,
  attributionWindowDays: number,
  capacity: number,
  deliveryFee: number,
  discountPercent: number,
  discountPrice: number,
  durationDays: number,
  lowStockThreshold: number,
  manualDiscount: number,
  maxUsesPerItem: number,
  maxUsesPerMembership: number,
  minOrder: number,
  minOrderValue: number,
  nights: number,
  orderIndex: number,
  paymentAmount: number,
  duesCollected: number,
  pointsDelta: number,
  pointsRate: number,
  pointValue: number,
  redeemEnabled: flag,
  minOrderToEarn: number,
  minRedeemPoints: number,
  maxRedeemPercent: number,
  prepTimeMins: number,
  price: number,
  redeemerRewardAmount: number,
  sharerRewardAmount: number,
  sortOrder: number,
  stockQty: number,
  taxRate: number,
  walletCredit: number,
  walletDelta: number,
  walletDraw: number,
  walletReturn: number,
  yearlyPrice: number,

  /* yes or no */
  active: flag,
  all: flag,
  allowCakeMessage: flag,
  applyMembership: flag,
  membershipOverdraw: flag,
  available: flag,
  hardReset: flag,
  isActive: flag,
  isComp: flag,
  preview: flag,
  replaceCatalog: flag,
  requirePaid: flag,
  tokenize: flag,

  /* lists and objects */
  addons: anyList,
  order: anyList,
  rows: anyList,
  newPlans: anyList,
  addresses: anyList,
  adjust: object({ type: short, qty: number, note: long }).nullish(),
  amenities: listOrText,
  badges: listOrText,
  benefits: listOrText,
  contributions: anyList,
  customAddons: anyList,
  customVariants: anyList,
  images: z.union([content.unwrap().unwrap(), links.unwrap().unwrap()]).nullish(),
  paidItems: anyList,
  permissions: anyList,
  variantCombinations: anyList,
  variants: anyList,
  items: z.array(line).max(200).nullish(),
  customer: object({ name: long, phone, email: short, address: long, tableNumber: short, googleMapsUrl: long }).nullish(),
  resourceQuantities: stored,
  customFlags: stored,
  detail: stored,
  labelConfig: stored,
  location: stored,
  businessHours: stored,
  socialLinks: stored,
  deliverySettings: stored,
  orderStatusSettings: stored,
  paymentSettings: stored,
  posSettings: stored,
  resourceSettings: stored,
  returnSettings: stored,
  storefrontSettings: stored,
  teamSettings: stored,
  whatsappSettings: stored,
  payoutDetails: stored,
  setup: anyObject,
  settings: stored,
  variables: stored,
  subscription: anyObject,
};

const body = (names) =>
  object(
    Object.fromEntries(
      names.split(/\s+/).map((name) => {
        if (!FIELDS[name]) throw new Error(`No rule for field "${name}"`);
        return [name, FIELDS[name]];
      }),
    ),
  );

const PRODUCT =
  "name description categoryId outletId price discountPrice images badges available diet stockQty barcode sku slug " +
  "variants variantCombinations variantPricingMode addons allowCakeMessage manufacturingDate expiryDate labelConfig " +
  "gstRate hsnSac taxInclusive";
const RESOURCE = "name description type zone capacity stockQty price images amenities orderIndex outletId isActive";
const OUTLET = "name slug address phone businessHours orderIndex isActive";
const MEMBER = "name phone email role permissions outletId responsibility commissionRate managerCommissionRate tempPassword isActive";
const INVENTORY = "name productId sku unit stockQty lowStockThreshold expiryDate isActive adjust";
const ORDER =
  "items mode status customer customerId assignedStaffId scheduledAt businessDate bookingType checkOut nights " +
  "notes occasion outletId resourceId resourceIds resourceQuantities manualDiscount taxRate applyMembership membershipId " +
  "docTypeOverride buyerGstin " +
  "paymentSource paymentStatus paymentType paymentAmount duesCollected walletDraw walletReturn walletPot membershipOverdraw paidItems " +
  "trackingNote hardReset tokenize preview";

export const privateBodies = {
  /* money */
  businessOrder: body(ORDER),
  orderQuote: body(
    "items mode customerId excludeOrderId outletId resourceId resourceIds resourceQuantities scheduledAt checkOut nights manualDiscount taxRate applyMembership membershipId",
  ),
  customerOutstanding: body("amount method note"),
  walletAdjust: body("customerId walletDelta pointsDelta reason"),
  walletSettings: body("pointsRate pointValue redeemEnabled minOrderToEarn minRedeemPoints maxRedeemPercent"),
  walletTopupReview: body("action adminNote"),
  membershipAdmin: body(
    "action name description price durationDays discountPercent maxUsesPerMembership maxUsesPerItem walletCredit benefits " +
      "applicableProductIds applicableCategoryIds isActive planId membershipId runId groupId groupName groupDescription " +
      "customerId customerIds contributions amount amountPaid paymentType idempotencyKey renewRunId",
  ),
  couponApply: body("customerId code"),
  couponProgram: body("isActive sharerRewardAmount redeemerRewardAmount minOrderValue attributionWindowDays qualifiesOn requirePaid"),
  featurePurchase: body("action featureKey featureKeys couponCode upiTransactionId paymentScreenshot cashfreeOrderId"),
  customerWallet: body("amount note"),
  customerReturn: body("orderId reason note"),
  customerOrderAction: body("action"),
  returnReview: body("status resolutionNote"),
  partnerSettings: body("payoutMethod payoutDetails"),

  /* catalog and stock */
  category: body("name icon orderIndex customVariants customAddons customFlags"),
  categoryOrder: body("order"),
  product: body(PRODUCT),
  productImport: body("rows outletId"),
  resource: body(RESOURCE),
  inventory: body(INVENTORY),
  deleteFiles: body("storefrontId folder image images"),

  /* store and people */
  tenant: body(
    "name tagline slug template industry whatsappNumber phone businessEmail address logo banner socialLinks primaryColor accentColor " +
      "deliveryFee minOrder prepTimeMins businessHours location deliverySettings orderStatusSettings paymentSettings posSettings " +
      "resourceSettings returnSettings storefrontSettings teamSettings whatsappSettings",
  ),
  seoSettings: body("seoTitle seoDesc googleVerification"),
  outlet: body(OUTLET),
  teamMember: body(MEMBER),
  attendance: body("userId date checkIn checkOut status note"),
  ownAttendance: body("action time"),
  biometricDevice: body("name serialNumber outletId isActive"),
  biometricPin: body("userId biometricPin"),
  biometricImport: body("punchFile"),
  shift: body("userId dayOfWeek startTime endTime note"),
  customerRecord: body("name phone email isActive gstin legalName"),
  customerImport: body("rows"),
  membershipImport: body("rows newPlans idempotencyKey"),
  userProfile: body("name phone email"),
  loginPin: body("currentPin newPin accessToken"),
  phoneChange: body("phone code"),
  partnerMember: body("name phone email accountType"),
  customerAddresses: body("addresses"),
  wishlist: body("ids"),

  /* notices and tracking */
  markRead: body("all ids"),
  pushSubscribe: body("subscription"),
  pushRemove: body("endpoint"),
  track: body("eventType pagePath detail"),

  /* platform admin */
  platformAction: body(
    "action tenantId userId planId requestId paymentRequestId paymentRef featureKey label description icon yearlyPrice sortOrder " +
      "status decision reason adminNote note amount name email phone isComp recipientId recipientType " +
      "periodMonth payoutMethod payoutDetails settings sender template variables operation active id currentPin newPin accessToken",
  ),
  storeType: body("template industry setup replaceCatalog"),
};
