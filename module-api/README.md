# G'MIC Studio (api)

Same Studio UI as the bridge build (`com.gmic.studio`), but runs `gmic` through **Safelight `api.programs`** (3.2.6+). No HTTP bridge.

## Setup

1. Install / enable this extension alongside the bridge Studio if you want both.
2. Open the **G'MIC Studio** module.
3. Click **Find G'MIC** (or **Choose gmic…**) and allow the program when Safelight asks.
4. Optionally **Update filters**, then **Reload catalogue**.

## Shared storage (with bridge Studio)

These `localStorage` keys are shared — favorites, stack, templates and prefs stay in sync:

- `com.gmic.studio.filterMemory`
- `com.gmic.studio.favorites`
- `com.gmic.studio.filterStack`
- `com.gmic.studio.stackTemplates`
- `com.gmic.studio.prefs` (output format, sizes, keywords, …)
- `com.gmic.studio.catalogueCache.v1` (api catalogue cache only)

No `com.gmic.studio.api.*` preference keys.

## Permissions

```json
"permissions": {
  "programs": true,
  "reason": "Runs the gmic command-line program you choose…"
}
```
