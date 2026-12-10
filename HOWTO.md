# Handleiding — G'MIC Studio

Tekstuele how-to voor versie **0.6.15**. Id: `com.gmic.studio.api`.  
Safelight **3.2.6+**, programma **`gmic`**. Geen andere extensie verplicht.

---

## Wat doet deze module?

Studio laat je G’MIC-filters kiezen, een voorbeeld zien, en het resultaat als **nieuwe foto** in je catalogus zetten. Het origineel blijft staan. Je kunt één filter gebruiken, of een **stack** (meerdere filters achter elkaar), sjablonen bewaren, en een selectie in batch verwerken.

---

## Installatie (kort)

1. Zet de inhoud van `module-api/` in de Safelight-pluginsmap als map `com.gmic.studio.api`.
2. Herstart Safelight.
3. Installeer `gmic` op die machine (`brew install gmic` op de Mac, of het pakket van [gmic.eu](https://gmic.eu)).
4. Open **G'MIC Studio**, klik **Find G'MIC** (of **Choose gmic…**) en sta het programma één keer toe.

Optioneel: **Image Layers** — alleen nodig voor de knop **To layers**.

---

## Eerste stappen

1. Open een foto in Develop, of selecteer foto’s in de Library.
2. Ga naar de module **G'MIC Studio**.
3. Zoek of kies een filter in de lijst links.
4. Zet de parameters rechts.
5. **Preview** = voorbeeld (kleiner, sneller). **Apply to photo** = volle render + import als nieuwe foto.

**■ Stop** breekt een lopende Preview, Apply of batch af.

**Keep EXIF** (naast Apply) kopieert camera/lens/belichting/opnamedatum van de bron naar de nieuwe JPEG/PNG.

---

## Eén filter versus de stack

### Eén filter

1. Zoek of klik een filter in de lijst.
2. Past parameters aan → **Preview** → **Apply to photo**.

**Belangrijk:** een filter in de lijst kiezen (ook na zoeken) **leegt de stack**. Je verlaat dan stack-modus en werkt met dat ene filter. Een stap in de stack zelf aanpassen doe je door die stap rechts in de stack aan te klikken — niet door opnieuw in de filterlijst te zoeken.

### Stack (meerdere filters)

De stack staat rechts. Filters lopen van boven naar beneden (max. 8 stappen).

1. Kies een filter, zet de schuiven.
2. **+ Add to empty slot** — huidige filter + waarden in een nieuw vak.
3. Herhaal voor volgende stappen.
4. **Preview stack** / **Apply stack** (de knop telt de actieve stappen).

Op een stap: naam = laden om te bewerken · ●/○ = aan/uit · ↑↓ = volgorde · × = weg · **Clear stack** = alles leeg.

### Sjablonen

Onder de stack: stack bewaren onder een naam, later weer laden. Hetzelfde naam overschrijft. Potlood = hernoemen.

---

## Meer foto’s tegelijk

**Apply to selection (N)** past het huidige filter of de stack toe op elke geselecteerde Library-foto.

- Elke foto krijgt een eigen resultaat én een eigen **bake-recept** op die bronfoto.
- Tijdens Apply/batch blijft de bronfoto vast: wisselen in de filmstrip schrijft niet naar een andere foto.
- Filters die een tweede laag nodig hebben: selecteer hoofdfoto’s, laatste = andere laag. Die laatste krijgt geen bake.

---

## Bake-geschiedenis (recepten)

Na een geslaagde Apply bewaart Studio op de **bronfoto** welk filter of welke stack je gebruikte.

- Open die bronfoto (Library-focus) om de lijst te zien.
- Een bake-resultaat toont die lijst **niet** — alleen de bron.
- Een recept laden → aanpassen → opnieuw Apply = nieuwe bake naast de vorige.
- Bakins blijven in de Library-stack bij de bron; die stack wordt opengehouden.

---

## Preview versus Apply

| | Preview | Apply / bake |
|---|---|---|
| Formaat | Verkleind (standaard lange zijde 1024) | Volle foto (`Apply size` 0) of jouw limiet |
| Diepte | 8-bit (snel) | JPEG 8-bit, PNG/TIFF 16-bit |
| Resultaat | Alleen in Studio | Nieuwe catalogusfoto |

Filters die op randen rekenen (cartoon, graphic novel, potlood) kunnen er op volle resolutie anders uitzien dan in het voorbeeld. Dat is normaal.

In Voorkeuren → **G'MIC Studio**: outputformaat, kwaliteit, bestandsnaam, preview-/apply-grootte, auto-preview-vertraging, auto-stack met bron.

---

## Grid, View, Zoom

- **Zoom** op het Studio-voorbeeld (Fit … 8×), muiswiel, slepen als je ingezoomd bent.
- **Grid**: raster/hulplijnen.
- **View**: voor/na (Full, splits, duplicate, checkered) nadat er een preview is.

---

## Opslag: wat zit waar?

Handig als je Safelight op een **andere computer** opent.

| Wat | Waar | Meenemen naar andere PC? |
|---|---|---|
| Bake-recepten | Project `.safelight/blobs/` (`gmic-studio.bake-history`) | Ja, met hetzelfde project |
| Bake-bestanden + Library-stack | Foto’s op schijf + `.safelight`-catalogus | Ja, met dat project |
| Templates, favorieten, stack-UI, prefs, Keep EXIF | `api.settings` op **die** machine | Nee (per computer) |
| Filtercatalogus-cache | `localStorage` op die machine | Nee (wordt opnieuw opgebouwd) |

Op een andere machine heb je opnieuw nodig: de plugin, `gmic`, en één keer toestemming voor `api.programs`.

---

## Terminal (optioneel)

```text
gmic-studio-api status
gmic-studio-api filters [zoekwoord]
```

---

## Tips

- Eerst Preview, dan Apply — vooral bij zware filters.
- Stack bewaren als sjabloon als je hem vaker gebruikt.
- Batch: filter/stack vastzetten vóór je start; schuiven tijdens de batch tellen niet meer mee.
- Na Apply: Library-stack van de bron openklappen om bron + bakins naast elkaar te zien.
