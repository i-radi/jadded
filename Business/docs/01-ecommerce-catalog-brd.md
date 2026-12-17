# BRD-001: Authentication & Product Catalog Boilerplate

- **Document ID:** `BRD-001`
- **Status:** Approved
- **Owner:** RadiBoilerplate Core Team
- **Platforms:** `.NET 10 API` (`API/`), `Next.js 16 Web` (`Web/`), `Expo Mobile` (`Mobile/`)

## 1. Executive Summary
Provide a production-ready reference module covering JWT authentication (register, login, refresh rotation, logout, current user) and a full Product Catalog with server-side DataTable filtering, sorting, pagination, and CRUD operations.

## 2. Functional Requirements
| ID | Requirement | Priority | Platforms |
| --- | --- | --- | --- |
| FR-01 | User registration with unique email and PBKDF2 password hashing | Must | API, Web, Mobile |
| FR-02 | User login returning HS256 access token + rotating refresh token | Must | API, Web, Mobile |
| FR-03 | Web BFF stores tokens in HttpOnly cookies with silent refresh | Must | Web |
| FR-04 | Product catalog supports keyset pagination and offset DataTable queries | Must | API, Web, Mobile |
| FR-05 | Product CRUD (Create with Idempotency-Key, Update, Soft Delete) | Must | API, Web, Mobile |

## 3. Acceptance Criteria
- **AC-01:** Registering with an existing email returns HTTP 409 `EMAIL_ALREADY_EXISTS`.
- **AC-02:** Creating a product with a duplicate SKU returns HTTP 409 `PRODUCT_DUPLICATE_SKU`.
- **AC-03:** Web DataTable supports per-column filters (`contains`, `eq`, `in`, `between`), sorting, and pagination.
- **AC-04:** Mobile app supports EN (LTR) and AR (RTL) with key parity enforced by Jest.
