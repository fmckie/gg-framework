---
"@kenkaiiii/gg-editor": patch
---

Logging out of everything clears the whole credentials file, including an API key that was set aside as refused. Such a key is not in the list of signed-in providers, so clearing those one by one would have left it on disk.
