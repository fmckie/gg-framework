---
"@kleio/core": patch
---

First chat without dead ends: sign-ins that can be stopped, API keys that are checked before they are saved, and a refused key that is kept instead of deleted.

- **A key the provider refuses is set aside, not deleted.** `AuthStorage.clearRejectedApiKey` is replaced by `setAsideRejectedApiKey`, which moves the entry in `auth.json` to `refused:<provider>` with the time and status. Nothing resolves that name, so the provider still reads as signed out and the key is never sent again by itself; logging in again replaces it. New `refusedKey`, `recheckRefusedKey` (only an accepted key goes back into use) and `removeRefusedKey`. `setCredentials` and `clearCredentials` remove a set-aside key under the same name, and `listProviders` leaves set-aside keys out. A 401 does not prove a key is dead (a regional key sent to the wrong cluster, a provider fault, a paused account), and most providers show a key only once.
- New `checkApiKey(provider, key, variant)`: asks the provider, with a free account or model-list call on its own host, whether it knows a key. It answers `accepted`, `refused` or `unknown`. Only a 401 or the provider's own bad-key reply (xAI's 400, MiniMax's codes) is `refused`; a 403, a 429, a 5xx, a timeout or no answer is `unknown`, so a check can never keep a good key out. Sakana has no check.
- `OAuthCredentials` gains optional `unchecked` (a key saved without a check, cleared by `AuthStorage.confirmKeyWorks` after its first reply), `refusedAt` and `refusedStatus`.
- `OAuthLoginCallbacks` gains an optional `signal`. The Anthropic, OpenAI, xAI, Kimi and Gemini sign-ins stop at once when it aborts, with `LoginCancelledError`; OpenAI and Gemini free their callback port. A caller that passes no signal behaves as before.
- Every API-key provider in `AUTH_PROVIDERS` has an `apiKeyUrl`: the https page on the provider's own site where a key is made (per kind of key for Xiaomi).
- New `ollamaInstalled()`: whether Ollama's command is on PATH or its app is where the installer puts it.
