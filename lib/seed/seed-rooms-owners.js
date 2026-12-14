/*
 * Hotel rooms and owner logins for demo businesses created by this run.
 * Used by lib/seed/seed.js.
 */
import { v4 as uuid } from "uuid";
import { hashPassword } from "../auth/auth.js";
import { jsonValue } from "./seed-shared.js";

export async function insertDemoRooms(db, { hotelId, newTenantIds }) {
  /*
   * Bookable rooms for the hotel demo. `stockQty` is how many rooms of
   * this type exist and `price` is the nightly rate; the booking flow
   * blocks one unit per night across the stay, so five Deluxe Rooms can
   * host five concurrent bookings.
   */
  if (newTenantIds.has(hotelId)) {
    const resourcesHotel = [
      {
        id: uuid(),
        name: "Deluxe Room",
        type: "room",
        zone: "City view",
        capacity: 2,
        stockQty: 5,
        price: 3500,
        images: [
          "https://images.unsplash.com/photo-1611892440504-42a792e24d32?w=800",
        ],
      },
      {
        id: uuid(),
        name: "Executive Suite",
        type: "room",
        zone: "Top floor",
        capacity: 3,
        stockQty: 2,
        price: 7500,
        images: [
          "https://images.unsplash.com/photo-1590490360182-c33d57733427?w=800",
        ],
      },
    ];

    let hotelResourceOrder = 1;

    for (const resource of resourcesHotel) {
      await db.query(
        `INSERT INTO resources (id, "tenantId", name, type, zone, capacity, "stockQty", price, images, "orderIndex", "isActive", "createdAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true, $11)`,
        [
          resource.id,
          hotelId,
          resource.name,
          resource.type,
          resource.zone,
          resource.capacity,
          resource.stockQty,
          resource.price,
          jsonValue(resource.images),
          hotelResourceOrder++,
          new Date().toISOString(),
        ],
      );
    }
  }
}

export async function insertDemoOwners(db, { bakeryId, cafeId, retailId, hotelId, newTenantIds }) {
  const users = [
    {
      id: uuid(),
      tenantId: bakeryId,
      email: "owner@royalbakery.com",
      phone: "8888888881",
      passwordHash: hashPassword("password123"),
      name: "Royal Owner",
      role: "owner",
    },
    {
      id: uuid(),
      tenantId: cafeId,
      email: "owner@sunrisecafe.com",
      phone: "8888888882",
      passwordHash: hashPassword("password123"),
      name: "Cafe Owner",
      role: "owner",
    },
    {
      id: uuid(),
      tenantId: retailId,
      email: "owner@modernmart.com",
      phone: "8888888889",
      passwordHash: hashPassword("password123"),
      name: "ModernMart Owner",
      role: "owner",
    },
    {
      id: uuid(),
      tenantId: hotelId,
      email: "owner@grandstay.com",
      phone: "8888888885",
      passwordHash: hashPassword("password123"),
      name: "GrandStay Owner",
      role: "owner",
    },
  ];

  for (const user of users) {
    if (!newTenantIds.has(user.tenantId)) continue;

    await db.query(
      `INSERT INTO users (id, "tenantId", email, phone, "passwordHash", name, role)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT DO NOTHING`,
      [
        user.id,
        user.tenantId,
        user.email,
        user.phone,
        user.passwordHash,
        user.name,
        user.role,
      ],
    );
  }
}
