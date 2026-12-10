# Adding your calendar "with the university login": options

## How the feed works today
Students open the **Publish timetable app** (timetables.manchester.ac.uk, linked
from My Manchester), sign in with the university login, and press **Subscribe**.
That produces a personal URL with a secret token in it. Anyone with the URL can
read the timetable, and no login is needed after that. It's a "capability URL":
the token *is* the permission.
(Source: UoM Estates, "Personalised Student and Staff Timetables".)

## Option A: real university single sign-on (SSO), where the app itself logs you in
What it would take:
- Registering the app with the university's Microsoft Entra ID (or Shibboleth /
  UK Access Federation). That's done by university IT, not by a student. Many
  universities block users from consenting to unapproved third-party apps.
- Even after signing in, **there is no API that hands the app your timetable feed**.
  An Entra login token proves who you are, but the Publish app doesn't accept it
  from outside apps. A subscribed calendar in Outlook also isn't reliably readable
  through Microsoft Graph.
Verdict: not feasible for a student project without the university's cooperation.
It's still worth knowing about, because this is how "Sign in with Microsoft" works
in real products: OAuth 2.0 / OpenID Connect.

## Option B: the app logs in to the Publish site *as you* (scraping)
The app would take your university username and password (plus MFA), drive the
login page and grab the feed.
Verdict: **no.** It handles your password, breaks with MFA and page changes, and
goes against university IT policy. This is the classic anti-pattern that OAuth
was invented to replace.

## Option C (recommended): sign in on the university's own page, then hand the app the link
1. The app shows a "Connect my timetable" screen with a button that opens
   timetables.manchester.ac.uk.
2. You sign in there with the university login, on the university's page, so the
   app never sees your password. Then you tap Subscribe and copy the link.
3. You paste the link into the app once.
This is how most third-party timetable apps work, because it's the only flow the
university supports.

The design question is **where the pasted link lives**, and it changes the secret rule in CLAUDE.md:

| Where it's stored | Pros | Cons |
|---|---|---|
| **C1: Only on your phone** (IndexedDB). Sent to our proxy in a POST body each refresh; the proxy uses it once and never stores or logs it. | No server database. Each person's link stays on their own device. Multi-user for free. | The link sits in browser storage, so anything that can run script on the page could read it (XSS). We must keep the "never innerHTML" discipline. |
| **C2: On the server**, encrypted per user, behind an app login. | Phone holds no secret. | Needs accounts, a database, key management, and a privacy notice if anyone else uses it. Much more work. |
| **C0: Keep `.env` only** (single user, today's setup) | Simplest and most secure. | Only works for you, on a machine you control. |

Recommendation: **C1** when we do the PWA stage. Keep `.env` working as the
developer path, and add a "Connect my timetable" screen. CLAUDE.md's rule would
become: "the feed URL is never committed, logged or put in a query string; in the
browser it lives only in IndexedDB and is sent to the proxy in a POST body".

---

## If Ben registers the app: how a secure university sign-in would work

Assuming the "UoM login API" is the university's Microsoft Entra ID tenant, which
speaks OpenID Connect (OIDC). Shibboleth (SAML) works the same in spirit.

### The flow: Authorization Code + PKCE, run by our server ("backend for frontend")
1. You tap **Sign in with university**. Our server creates a random `state`, a
   `nonce` and a PKCE `code_verifier`, keeps them in a short-lived cookie, and
   redirects you to the university login page.
2. You sign in **on the university's page**, with MFA. The app never sees your password.
3. The university redirects back to `/auth/callback?code=…&state=…`.
4. Our server checks that `state` matches, then swaps the `code` (plus the
   `code_verifier` and our client secret) for an **ID token**, server to server.
5. Our server validates the ID token: its signature against the university's
   published keys (JWKS), `iss` = the UoM tenant, `aud` = our client id, `nonce`
   matches, and `exp` hasn't passed. Then it reads your stable user id (`oid`/`sub`).
6. Our server sets its own session cookie: `HttpOnly; Secure; SameSite=Lax`.
   **No tokens are ever stored in the browser.**

### The important limit
Signing in proves **who you are**. It does **not** give us your timetable,
because the Publish app has no API that accepts this login. So on first sign-in you'd still
paste your Subscribe link once. We'd then store it **server-side, encrypted**
(AES-GCM, with the key in the server's environment), tied to your user id. After
that, signing in is all you ever do on any device. (If the "login API" Ben finds
*does* expose the timetable, step 7 becomes "fetch it with the token" instead.
That's the first thing to check.)

### What I'd need from the registration
- **Tenant id** (the UoM directory id) and **client (application) id**
- **Platform: Web** (a confidential client, so the secret stays on our server). Not "SPA".
- **Redirect URIs:** `http://localhost:5173/auth/callback` (dev) and
  `https://<our-host>/auth/callback` (once deployed). The host is still to be chosen.
- **Scopes:** `openid profile email` only, the least privilege. No Graph or mail
  permissions, and no `offline_access` unless we later need refresh tokens.
- **Supported accounts:** this organisation only (single tenant), so only UoM accounts can sign in.
- **A client secret or certificate**, which goes in `.env` on the server, never in git, like the feed URL.

### How we'd prove it's secure and behaves correctly
- **Automated tests on the callback:** rejects a wrong or missing `state`, a wrong
  `nonce`, a wrong `iss`, a wrong `aud`, an expired token and a bad signature (using a
  locally generated test key and a fake identity provider).
- **Authorisation test:** user A can never get user B's feed (`/api/timetable`
  only ever uses the session's own user id).
- **Secret hygiene tests:** feed URLs, codes and tokens never appear in logs or error
  messages, or in the built JS bundle. The redaction is unit-tested, like the feed proxy today.
- **Cookie checks:** the tests assert the `HttpOnly`, `Secure` and `SameSite` flags.
- **Encryption test:** what's in the database is not the URL, and it decrypts only with the key.
- **Manual end-to-end check** with your real account on localhost before any deployment.
- **Use a maintained library** for the OIDC protocol (`openid-client`) rather than
  hand-rolling JWT validation. It's the same reasoning as ical.js: the protocol is
  solved, so we test our own wiring.

### What changes architecturally
We'd need a real deployed server (sessions plus a small database), not just a dev
proxy. The core decoder doesn't change at all, which is the payoff of keeping it
separate.
