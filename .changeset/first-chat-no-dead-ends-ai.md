---
"@kleio/ai": patch
---

`formatChatError` names the provider and the fix when a stored API key was refused.

- `ProviderError` gains an optional `keyRefused` flag, set by a caller that has set the stored key aside. `formatChatError` then answers `reason: "key_refused"`, the headline "<Provider> refused your API key" and "Check it again or replace it in AI Providers." `ChatErrorReason` gains `key_refused`.
- Headlines name every provider (Z.AI, Moonshot, DeepSeek, OpenRouter, Hugging Face, Xiaomi, MiniMax, Sakana) where they used to say "The provider".
