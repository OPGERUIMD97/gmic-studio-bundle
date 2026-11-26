# Experiment Lab — Adapter Contract (v1)

## Principle

One **Universal Experiment Engine** + thin **Filter Adapters**.  
Adapters never execute G'MIC. They describe parameters; Studio runs gmic through api.programs with a validated `command` and `args`.

## Adapter fields

| Field | Meaning |
|-------|---------|
| `id` | Stable id (`poincare-disk`) |
| `name` | Display name |
| `command` | Catalogue G'MIC command (`fx_poincare_disk`) |
| `catalogueId` | Optional exact catalogue id |
| `vary[]` | Which params the Lab may explore |
| `fixed` | Values forced on every run |
| `limits` | `maxCombos`, `maxRandom`, preview edge, bit depth |
| `validate(values)` | Return error string or `null` |

## VarySpec

- `key` — catalogue param key (arity order must stay intact in `buildArgs`)
- `enabled` — default on/off in the Lab UI
- `mode` — `grid` \| `random` \| `fixed`
- `min` / `max` / `step` or explicit `values[]`

## Adding a filter

1. Copy `module-api/lab/adapters/poincare-disk.js`
2. Point `command` at the catalogue command
3. List `vary` keys from the catalogue
4. Register in `module-api/lab/registry.js`
5. Do **not** change the engine or rewrite the filter

## Adapters

- **Poincaré Disk** (`fx_poincare_disk`) — wrapper only; existing G'MIC implementation unchanged.
- **Stereographic Projection** (`fx_project_stereographic`) — circular companion (little-planet / inverse).
