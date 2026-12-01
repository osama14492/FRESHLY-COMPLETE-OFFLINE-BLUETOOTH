# Security Specification & Invariants

## 1. Data Invariants
1. **Menu Integrity**: Only verified admins (`okamel441@gmail.com` or users listed in `/admins/{uid}`) may create, update, or delete `/cafe_settings`, `/menu_categories`, `/menu_items`, `/deals`, `/inventory`, and `/backups`.
2. **No-Login QR Customer Ordering**: Unauthenticated table customers may read public menu items, categories, storefront settings, active deals, and reviews, and may `create` an order in `/orders/{orderId}` ONLY with `status == 'pending'`, server timestamps (`createdAt == request.time && updatedAt == request.time`), bounded `items` array (`1..30`), valid currency (`EGP | EUR | USD`), and zero extra ghost fields.
3. **Order List Privacy**: Unauthenticated customers may `get` a specific order by its exact `orderId` to track preparation status, but `list` on `/orders` is strictly restricted to `isAdmin()` so customer order history cannot be scraped.
4. **Immutable Order Creation Timestamp & Status Control**: Only `isAdmin()` can update an order, and `createdAt` must remain immutable (`incoming().createdAt == existing().createdAt`).
5. **Bounded Reviews**: Customers may post reviews to `/reviews/{reviewId}` with rating strictly between 1 and 5, bounded authorName (1..60) and comment (1..500), and `createdAt == request.time`. Only admins can delete or moderate reviews.
6. **Admin Privilege Isolation**: Users cannot self-assign admin privileges in `/admins/{uid}` (`create`, `update`, `delete` require `isAdmin()`). Staff roles (`owner`, `manager`, `cashier`, `barista`) enforce tiered access on orders, shifts, inventory, and settings.
7. **Terminal Shift Z-Report Locking**: Cashier shifts (`/shifts/{shiftId}`) can be opened (`status == 'open'`) and closed (`status == 'closed'`) by verified cashiers/managers/owners (`isCashierOrAbove()`), and once `status == 'closed'` they cannot be modified further.
8. **Immutable Audit Trail**: Staff action logs (`/audit_logs/{logId}`) are append-only (`create` by `isStaff()` with server timestamp; `update` and `delete` permanently denied).

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `update` on `/cafe_settings/storefront` trying to change currency rates.
2. Unauthenticated `create` on `/orders/order-1` with `status: 'served'` (state shortcutting).
3. Unauthenticated `create` on `/orders/order-2` with extra ghost field `isFreeOverride: true` (shadow field).
4. Unauthenticated `create` on `/orders/order-3` with spoofed `createdAt` timestamp in the past.
5. Unauthenticated `list` query on `/orders` attempting to scrape all table orders.
6. Unauthenticated `create` on `/orders/order-4` with invalid currency `'BTC'`.
7. Unauthenticated `create` on `/orders/order-5` with 2KB oversized `order-id...` path variable.
8. Unauthenticated `create` on `/reviews/rev-1` with `rating: 99` out of bounds.
9. Unauthenticated `create` on `/reviews/rev-2` with 2000-char comment overflow.
10. Signed-in non-admin user trying to write `/admins/{theirUid}` to escalate privileges.
11. Unauthenticated user reading `/inventory/inv-1` or `/backups/bak-1`.
12. Spoofed admin token where `email == 'okamel441@gmail.com'` but `email_verified == false`.
