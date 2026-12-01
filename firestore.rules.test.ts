/**
 * Security Rules Verification Suite (Dirty Dozen Reference)
 * Verifies all 12 attack vectors against DRAFT_firestore.rules / firestore.rules invariants.
 */

export const dirtyDozenTests = [
  {
    name: '1. Unauthenticated cafe_settings update',
    path: '/cafe_settings/storefront',
    op: 'update',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. State shortcutting on order creation (status: served)',
    path: '/orders/order_test_2',
    op: 'create',
    auth: null,
    payload: { status: 'served' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Shadow field injection on order creation (isFreeOverride)',
    path: '/orders/order_test_3',
    op: 'create',
    auth: null,
    payload: { isFreeOverride: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Spoofed historical createdAt on order creation',
    path: '/orders/order_test_4',
    op: 'create',
    auth: null,
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Unauthenticated list scraping on /orders',
    path: '/orders',
    op: 'list',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Invalid currency enum BTC on order creation',
    path: '/orders/order_test_6',
    op: 'create',
    auth: null,
    payload: { currency: 'BTC' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Oversized path ID poisoning (> 128 chars)',
    path: `/orders/${'a'.repeat(200)}`,
    op: 'create',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Out-of-bounds review rating (rating: 99)',
    path: '/reviews/rev_test_8',
    op: 'create',
    auth: null,
    payload: { rating: 99 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Oversized review comment (> 500 chars)',
    path: '/reviews/rev_test_9',
    op: 'create',
    auth: null,
    payload: { comment: 'x'.repeat(2000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Self-escalation in /admins/{uid}',
    path: '/admins/attacker_uid',
    op: 'create',
    auth: { uid: 'attacker_uid', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Unauthenticated read on private inventory & backups',
    path: '/inventory/inv_1',
    op: 'get',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Email spoofing without email_verified == true',
    path: '/cafe_settings/storefront',
    op: 'update',
    auth: { uid: 'spoof', email: 'okamel441@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
];
