---
"@kleio/coder": patch
---

First chat without dead ends, in the app sidecar and the session.

- **A key refused with a 401 is no longer deleted.** The session sets it aside in `auth.json` under `refused:<provider>` (see `@kleio/core`). The CLI still treats that provider as signed out and still says to log in again; logging in replaces the key. xAI's 400 "Incorrect API key" is treated the same way. `doctor` lists a set-aside key as refused instead of as a working credential.
- `/auth/apikey` asks the provider before saving: a refused key is not saved (422, `reason: "key_refused"`), an accepted one is, and one that could not be asked about is saved marked `unchecked` until its first reply. `GG_APP_KEY_CHECK=off` skips the call. The CLI's `login` still saves a key without checking it.
- `/auth/status` gains `signIn`, `keyState` (`unchecked` or `refused`), `keyRefusedAt` and each provider's `apiKeyUrl`. New `POST /auth/key/recheck` and `POST /auth/key/remove` act on a set-aside key.
- A sign-in can be stopped: new `POST /auth/oauth/cancel`, a 10-minute limit (`GG_APP_SIGN_IN_LIMIT_MS` overrides it), and a session's sign-in stops when the session is disposed. The newest sign-in wins: starting one stops an older one for the same provider or window instead of answering 409. `auth_error` gains `reason` (`cancelled`, `timeout`, `replaced`, `failed`), and `auth_url`, `auth_status` and `auth_need_code` name their provider.
- A chat error for a refused key carries `reason: "key_refused"` and the provider, and every window is told the provider is no longer connected.
- The local-models reply gains `ollama: { installed }`.
- A Hugging Face download is refused before it starts, in plain words, when Ollama's server is not answering, and `ollama pull`'s "server not responding" and "connection refused" are reported as "Ollama isn't running on this host."
