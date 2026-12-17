# CST Sports – Initial QA & Security Bug Audit Report

- **Audit Date**: 2026-12-17
- **Scope**:
  - Next.js Web Portal (`src/app/next_panel/`, `src/app/components/`, `src/proxy.js`)
  - Next.js API Routes (`src/app/api/` — 180 route files) & Shared Libraries (`src/app/components/lib/` — 35 modules)
  - Flutter Android Application (`FlutterApp/lib/`)
- **Phase**: Phase 3 — Initial Verified Audit Baseline (prior to remediation fixes)

---

## Executive Summary

| Severity | Count |
|---|---:|
| Critical | 12 |
| High | 18 |
| Medium | 14 |
| Low | 5 |
| **Total Bugs Identified** | **49** |

> Note: `BUG-013` (Flutter Fee Collection Invoices & Receipts String-decimal cast crash shown in user screenshots) was diagnosed & patched immediately prior to the full-project audit (`v1.0.28+29`) and is included in this tracking ledger for full end-to-end release verification in the final APK.

---

## Bug Tracking Table

| Bug ID | Application | Module | Bug Description | Severity | Root Cause | Status |
|---|---|---|---|---|---|---|
| BUG-001 | Web / Shared Lib | RBAC (`rbac-rules.js`) | Unrecognized role without `academy_id` escalates to `SUPER_ADMIN` | Critical | `getUserRole()` falls back to `ROLES.SUPER_ADMIN` at line 59 | Open |
| BUG-002 | Web API | Tenant Isolation (36 routes) | `verifyRecordAccess()` called without `await` & wrong 2-arg signature | Critical | Returns truthy `Promise`; `!Promise` always `false`, bypassing tenant check | Open |
| BUG-003 | Web API | Auth Guard (22+ route files) | `getAuthenticatedUser()` not destructured, bypassing 401/role checks | Critical | Returns `{ user, errorResponse }` (truthy), so `if (!authUser)` never triggers | Open |
| BUG-004 | Web API | Authentication (`/api/auth/login`) | Password backdoor (`123456` / phone / `appointment_no`) for Player & Umpire + DB overwrite | Critical | Fallback accepts default credentials regardless of existing password & hashes over DB row | Open |
| BUG-005 | Web API | Match Management (`/api/matches`) | `POST /api/matches` & `sync-tournament-squad` lack 401/role/tenant enforcement | Critical | Missing `getAuthenticatedUser()` errorResponse & role/academy guard | Open |
| BUG-006 | Web API | Tournament Scorecard (`/api/tournament-matches/[id]/scorecard`) | Unauthenticated scorecard initialization & squad import | Critical | `POST` skips 401 when `authUser` is null & lacks role/branch guard | Open |
| BUG-007 | Web API | Umpire Payments (`/api/umpire-payments`) | Zero role or tenant isolation on GET `[id]`, POST, DELETE | Critical | Handlers authenticate user but never check role or `academy_id` | Open |
| BUG-008 | Web API | E-Commerce Orders (`/api/orders`) | Unauthenticated order dump, tampered totals/payment status POST, weak `[id]` check | Critical | Wildcard `order_no` lookup, client-trusted payment status, non-matching `[id]` PII check | Open |
| BUG-009 | Web API | Order Items (`/api/order-items`) | `ReferenceError` 500 crash + GST double-counting | Critical | Uses undeclared `authUser`; `POST` adds GST twice while `PUT` treats GST as exclusive | Open |
| BUG-010 | Web API | Player Dashboard (`/api/player-dashboard`) | Cross-academy player PII IDOR + un-scoped `UPDATE` inside `GET` | Critical | Staff fallback queries global `cst_users` (`LIMIT 500`) without academy filter | Open |
| BUG-011 | Web API | Gallery Videos Upload (`/api/gallery-videos`) | Unauthenticated video upload writes arbitrary client extensions (`.html`/`.js`) | Critical | Missing 401 check + OR MIME/ext validator + trusts raw filename extension | Open |
| BUG-012 | Web API | Public & External Player Uploads | Unauthenticated IDOR / CRUD & MIME-only upload without magic bytes | Critical | `external-team-players` unauthenticated; `public-auth/register` `PUT` IDOR; missing magic-byte check | Open |
| BUG-013 | Flutter | Fee Collection (`fees_screen.dart`) | Invoices & Receipts tabs crash with grey `ErrorWidget` in release APK | High | `(inv['due_amount'] as num?)` & `p['paid_amount'] as num?` crash on MySQL String decimals | Fixed (Verify APK) |
| BUG-014 | Flutter | Users / RBAC (`users_rbac_screen.dart`) | Empty `first_name` crashes User list tile | High | `'${u['first_name'] ?? 'U'}'[0]` throws `RangeError` when `first_name` is `""` | Open |
| BUG-015 | Flutter | Matches & Tournaments (`match_tournament_screen.dart`) | Unsafe `int.parse` on nullable `server_id` | High | `int.parse('${t['server_id']}')` throws `FormatException` if `server_id` is null | Open |
| BUG-016 | Web UI / API | Gallery Videos (`GalleryVideoForm.jsx`) | `javascript:` XSS URL bypass in `video_url` | High | Checks hostname via `new URL()` but never enforces `http:`/`https:` protocol; `PUT` skips validation | Open |
| BUG-017 | Web UI | Products (`products/page.jsx`) | Status toggle silently wipes Category, SKU, Sale Price, GST, Description | High | Sends only 4 fields to full-overwrite `PUT /api/products/[id]` | Open |
| BUG-018 | Web Proxy | Route Guard (`src/proxy.js`) | Accountant blocked from permitted `umpire-payments`, `financial-summary` & subpaths | High | `allowedForAccountant` omits routes exposed in `Sidebar.jsx` & `rbac-rules.js` | Open |
| BUG-019 | Web / API | Management Role RBAC | `MANAGEMENT` permitted in `rbac-rules.js` for Staff Salary but blocked everywhere else | High | `proxy.js`, pages & `/api/staff-salary` deny `MANAGEMENT` | Open |
| BUG-020 | Web UI | Mobile Navigation (`MobileBottomNav.jsx`) | `STAFF` bottom nav links to forbidden `/player-program-fees` & `/orders` | High | Shares Accountant bar instead of Staff-authorized links | Open |
| BUG-021 | Web UI | Staff Salary (`staff-salary/page.jsx`) | Subtracts phantom ₹2,000 `advance_deduction` on create/select | High | `Number(formData.advance_deduction) || 2000` & hardcoded `adv = 2000` | Open |
| BUG-022 | Web API | JWT Session (`auth-session.js`, `rbac.js`) | Hardcoded JWT secret fallback + secret mismatch in `public-auth/register` | High | Falls back to literal secret string when `JWT_SECRET` env var absent | Open |
| BUG-023 | Web API | Financial Summary (`/api/financial-summary`) | Players/Coaches/Ground Staff can read academy payroll & phone PII | High | Missing role allowlist on `GET /api/financial-summary` | Open |
| BUG-024 | Web API | Player Dashboard (`/api/player-dashboard`) | TDZ `ReferenceError` crash when staff has 0 players | High | Uses `selectedYear` at line 273 before `const selectedYear` at line 439 | Open |
| BUG-025 | Web API | Fee Status (`/api/fee-status`) | `validateBranchBelongsToAcademy` called without `connection` arg | High | Catches TypeError and returns `false`, blocking valid requests with 400 | Open |
| BUG-026 | Web API | Staff Salary Payroll (`/api/staff-salary-payments`) | Academy Admin can run `generate_bulk` / `POST` on another academy's `branch_id` | High | Missing branch-to-academy ownership verification | Open |
| BUG-027 | Web API | Umpires (`/api/umpires`) | `?scope=public`/`?status=1` leaks umpire PII + `appointment_no`; Coach/Staff can reset password | High | Over-broad public filter & missing admin role check on `PUT` password field | Open |
| BUG-028 | Web API | Match & Tournament Mutations | Missing cross-tenant entity ownership checks & header-only auth in `team-players` | High | Allows cross-academy `academy_id`/`branch_id` reassignment or missing cookie session auth | Open |
| BUG-029 | Web API | Admission & Outside Players | Runtime `ReferenceError` (`date_of_joining`, `assigned_branch_ids`) & unauth `PUT`/`DELETE` | High | Missing auth in collection handler & undeclared variables | Open |
| BUG-030 | Web API | Auth OTP & Enquiries | OTP brute-force + plaintext OTP exposure + unauthenticated enquiry privilege fields | High | Missing attempt counter in `verify-code`, leaks `otp_code`, trusts `academy_id`/`enquiry_status` | Open |
| BUG-031 | Web API | Tenant Isolation (`tenant-isolation.js`) | Multi-branch `IN (?)` array parameter syntax flaw | Medium | Line 239 passes JS array into single `?` instead of expanded placeholders | Open |
| BUG-032 | Web API | Ground Bookings (`/api/ground-bookings`) | Concurrent double-booking race condition on slot check | Medium | Duplicate booking `SELECT` lacks `FOR UPDATE` row lock | Open |
| BUG-033 | Web API | Staff Salary Validation | Negative `pf_deduction`/`deductions` allowed on create/update | Medium | Missing `>= 0` validation lets negative deductions inflate `net_salary` | Open |
| BUG-034 | Web API | Payment & Subscription APIs | Negative/overpayment in `player-payments/[id]`, unscoped matrix & missing role checks | Medium | Missing numeric bounds, branch scoping & falsy `academy_id` guard | Open |
| BUG-035 | Web UI | Grounds (`GroundForm.jsx`) | Super Admin check always evaluates `false` | Medium | Compares `user?.role === "super_admin"` instead of `SUPER_ADMIN` | Open |
| BUG-036 | Web UI | Matches (`MatchForm.jsx`) | Edit mode clears non-booked `match_time` and overwrites custom team fees | Medium | Conditional hydration sets `""` for `match_time` and omits `team_a_fee`/`team_b_fee` | Open |
| BUG-037 | Web UI | Match/Tournament Players | Edit mode overwrites `payment_mode`/`transaction_no` & invalid `min=""` attr | Medium | Hydration omits payment fields while `handleSubmit` sends defaults | Open |
| BUG-038 | Web UI | Admission Players (`AdmissionPlayerForm.jsx`) | URL trailing space, Gender casing mismatch, null `user` deref, edit block leak | Medium | `'/api/admission-players/${id} '`, lowercase gender `<select>`, unguarded `user.academy_id` | Open |
| BUG-039 | Web UI | Roles & Outside Players | `RoleForm` sends `academy_id: 0` for Global; `OutsidePlayerForm` missing error slot/attr | Medium | Global option uses `value="0"`; `academy_id` select lacks `name`/`id` and `<FormError>` | Open |
| BUG-040 | Web UI | Ground Slots & Images | Inactive grounds block editing child slots/images | Medium | Forms fetch `/api/ground?status=1` then reject valid ground IDs not in active list | Open |
| BUG-041 | Web UI | FormData Clear & Umpire Password | Optional fields cannot be cleared in `FormData` PUT; uncontrolled `password` in `UmpireForm` | Medium | Skips `formData.append` on empty string; `password` omitted in edit state | Open |
| BUG-042 | Web UI | Store Orders & My Orders | Broken `<Pagination>` props, wrong transaction ref key, ignored `?search=`, unchecked `res.ok` | Medium | `my-orders` passes wrong prop names & reads `transaction_reference` instead of `transaction_no` | Open |
| BUG-043 | Web UI | Salary, Subscriptions & Filters | Stale `selectedBranch`, hidden modal alerts, stale-closure `setTimeout` reload | Medium | `selectedBranch` not reset on academy change; modal error renders behind backdrop | Open |
| BUG-044 | Flutter | Fees, Scorecard Hub, Attendance | Online empty Paid invoices keeps stale cache; ScorecardHub stale dropdown ID; unsafe `as int` | Medium | Checks `ppfRaw.isNotEmpty`; doesn't clear invalid `_selectedTournamentId` | Open |
| BUG-045 | Web Proxy | Middleware (`src/proxy.js`) | Unreachable Player `/dashboard` redirect inside excluded branch | Low | Line 305 excludes `/dashboard` before lines 456–463 check it | Open |
| BUG-046 | Web UI | Sidebar (`Sidebar.jsx`) | Umpire `Ground Availability` link filtered out | Low | Missing `menu_url` property causes `hasVisibleMenu` to return `false` | Open |
| BUG-047 | Web UI | Order Payments (`order-payments/page.jsx`) | Invalid Bootstrap grid class `col-md-1.5` breaks desktop filter row | Low | Non-existent grid class wraps Start/End Date inputs | Open |
| BUG-048 | Web UI | Legacy Stub Routes | Stub pages (`Players/Players`, `Settings/Menu`, etc.) reachable via RBAC | Low | Empty placeholder components exposed in `rbac-rules.js` | Open |
| BUG-049 | Web API | Misc Validation & Perf | Duplicate contact check in `umpires/[id]`, missing plan `>0` check on `PUT`, DB write in `GET` standings, unauth `next-code` | Low | Minor API hygiene issues across 4 endpoints | Open |

---

## Detailed Verification Notes (Representative Samples)

### BUG-001 — Privilege Escalation in `getUserRole()`
- **Application / Module**: Next.js Shared Lib / RBAC
- **Location**: `src/app/components/lib/rbac-rules.js:23-60`
- **Steps to Reproduce**: Pass a user session object with an unrecognized `role_name`/`user_type` and `academy_id: null` to `getUserRole(user)`.
- **Expected Result**: Least-privilege fallback (`null` or `ROLES.PUBLIC_USER`).
- **Actual Result**: Line 59 executes `return ROLES.SUPER_ADMIN;`.
- **Suggested Solution**: Return `ROLES.PUBLIC_USER` or `null` when no role matches.

### BUG-002 & BUG-003 — Systemic Broken Auth/Tenant Guards Across API Routes
- **Application / Module**: Next.js API Routes
- **Locations**: 36 routes with `!verifyRecordAccess(authUser, ...)` and 22+ route files with `const authUser = await getAuthenticatedUser(request)`.
- **Expected Result**: Both unauthenticated callers (401) and cross-tenant callers (403) must be rejected.
- **Actual Result**: Because `getAuthenticatedUser()` returns `{ user, errorResponse }` (an object, always truthy) and `verifyRecordAccess()` is `async` taking `(connection, config)` (returning a `Promise`, always truthy), `if (!authUser)` and `if (!verifyRecordAccess(...))` never trigger.
- **Suggested Solution**: Update every affected route to destructure `{ user: authUser, errorResponse } = await getAuthenticatedUser(request)`, return `errorResponse` when present, and enforce academy/branch ownership (`verifyRecordAccess` or inline tenant checks) using the user object cleanly.

### BUG-013 — Flutter Fee Collection Invoices & Receipts Not Displaying
- **Application / Screen**: Flutter / `FeesScreen` (`lib/screens/fees_screen.dart:1590, 1837`)
- **Steps to Reproduce**: Open **Fee Collection** on an academy with program fee invoices and payment receipts synced from Next.js (`DECIMAL` columns serialized as JSON strings `"1500.00"`).
- **Expected Result**: Render invoice cards (`Collect`) and receipt cards (`Mode • Date • Receipt No`).
- **Actual Result**: Dart `TypeError` in `build()` (`type 'String' is not a subtype of type 'num?'`) displays a solid grey `ErrorWidget` box across both tabs.
- **Solution**: Parse numeric fields via `double.tryParse('${... ?? 0}') ?? 0.0` (verified in unit test).

### BUG-017 — Product Status Toggle Wipes Metadata
- **Application / Screen**: Web Portal / Products (`src/app/next_panel/products/page.jsx:203-225` + `src/app/api/products/[id]/route.js:219`)
- **Steps to Reproduce**: Create a product with Category, SKU, Sale Price, 18% GST, Description -> click its status badge in `/next_panel/products`.
- **Expected Result**: Only `status` toggles cleanly while preserving all other fields.
- **Actual Result**: `handleToggleStatus` sends only 4 fields (`product_name`, `slug`, `price`, `status`); `PUT` overwrites omitted columns with `NULL` / `0`.
- **Suggested Solution**: Either send full fields in `handleToggleStatus` AND/OR support partial updates cleanly in `PUT /api/products/[id]` by preserving `existing.*` values when fields are `undefined`.
