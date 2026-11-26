# G'MIC Studio

Runs `gmic` through **Safelight `api.programs`** (3.2.6+).

## Setup

1. Install this folder as `com.gmic.studio.api` (the folder name must match the id). See the repo README.
2. Open the **G'MIC Studio** module.
3. Click **Find G'MIC** (or **Choose gmic…**) and allow the program when Safelight asks.
4. Optionally **Update filters**, then **Reload catalogue**.

## Stored keys

- `com.gmic.studio.filterMemory`
- `com.gmic.studio.favorites`
- `com.gmic.studio.filterStack`
- `com.gmic.studio.stackTemplates`
- `com.gmic.studio.prefs` (output format, sizes, keywords, …)
- `com.gmic.studio.catalogueCache.v1`

No `com.gmic.studio.api.*` preference keys.

## Permissions

```json
"permissions": {
  "programs": true,
  "reason": "Runs the gmic command-line program you choose…"
}
```
