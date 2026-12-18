# API security review

This review covers the application routes in `server.js` and their storage operations in `store.js`. It is a source review with automated regression tests. It is not a penetration test or a guarantee of security.

## Route inventory

| Route | Access | Controls |
| --- | --- | --- |
| `GET /healthz` | Public | Returns only a health status |
| Static pages and assets | Public | Fixed file allowlist and browser security headers |
| `POST /api/login` | Public | Allowed origin, JSON size limit, IP and account throttling, bounded asynchronous password verification |
| `GET /api/session` | Signed in | Valid, unexpired session cookie |
| `POST /api/logout` | Signed in | Origin and CSRF checks, server-side session revocation |
| `POST /api/activity` | Signed in | Origin and CSRF checks, rate limit, updates idle timestamp |
| `GET /api/data` | Signed in | Role-based data projection |
| `PUT /api/data` | Signed in | Origin and CSRF checks, role permissions, schema validation, revision check and transaction |
| `GET /api/notifications` | Signed in | Per-user read state, bounded response, throttled scanning |
| `POST /api/notifications/read` | Signed in | Origin and CSRF checks, read state tied to the signed-in user |
| `POST /api/password` | Signed in | Origin and CSRF checks, attempt limit, current password verification, session revocation |
| `GET /api/agreements` | Admin or manager | Role check, optional validated lease ID, bounded list |
| `POST /api/agreements` | Admin or manager | Role, origin and CSRF checks, validated terms, immutable snapshot |
| `GET /api/agreements/:id` | Admin or manager | Role check and validated ID |
| `POST /api/agreements/:id/signed` | Admin or manager | Role, origin and CSRF checks, explicit paper-copy confirmation, signing date validation |
| `GET /api/capabilities` | Signed in | Reports whether production sharing links are enabled |
| `GET/POST /api/agreements/:id/shares` | Admin or manager | Role and CSRF checks on creation, hashed random token, 72-hour expiry |
| `POST /api/agreements/:id/shares/:shareId/revoke` | Admin or manager | Role, origin and CSRF checks, revokes the link |
| `POST /api/shared-agreement/open` | Link holder | Origin, small request limit, IP throttling, token expiry and revocation checks |
| `GET /api/users` | Admin | Server-side role check |
| `POST /api/users` | Admin | Role, origin and CSRF checks, password validation |
| `PATCH /api/users/:id` | Admin | Role, origin and CSRF checks, session revocation |

The app manages one shared property. Managers have access to property records. Accountants can edit payments and expenses. Viewers cannot edit records. Tenant contact and identity fields are omitted from accountant and viewer responses.

## Verification

Run `npm test` from this folder. The tests cover role boundaries, rejected origins and CSRF tokens, login throttling, production cookie flags, session expiry, password revocation, validation and audit redaction.

Background notification polling does not extend the idle timeout. The browser sends a CSRF-protected activity request periodically following user interaction.

## Deployment limits

Use HTTPS through the configured Caddy proxy. Keep the app and database on a private network, protect backups, patch the host and images, and monitor authentication failures at the edge. Rate limits are in process and reset on restart. Add an edge rate limiter for public deployments.

The application lacks MFA and independent penetration testing. Restrict access at the network edge and arrange both before exposing sensitive tenant data. The production entry point requires HTTPS configuration and a persistent database path. The container includes only runtime files.
