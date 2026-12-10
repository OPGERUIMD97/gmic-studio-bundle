# G'MIC Studio

Filterbrowser, voorbeeld, stack, Apply en bake-recepten. `gmic` draait via Safelight `api.programs` (3.2.6 of nieuwer). Apply schrijft een nieuw bestand. Het origineel blijft staan.

Geen andere extensie is nodig. **To layers** verschijnt alleen als Image Layers aanstaat.

Full how-to (add-on vs Safelight tools; Favorites/New/categories; Preferences; open-after-Apply; batch; bake history): see **[HOWTO.md](../HOWTO.md)** and the root **[README.md](../README.md)** (English).

## Eerste keer

1. Open de module **G'MIC Studio**.
2. Klik **Find G'MIC**. Safelight vraagt of dat programma mag. Bevestig één keer.
   Staat `gmic` niet op het pad, gebruik **Choose gmic…** en wijs het programma aan.
3. Open een foto in Develop, of selecteer foto’s in de Library.
4. Kies een filter, zet de schuiven, en klik **Preview** of **Apply to photo**.

**Update filters** haalt nieuwere filterdefinities op (een keer internet) en leest de lijst daarna opnieuw. **↻ Reload catalogue** leest de lijst alleen opnieuw.

## Het scherm

- Links: zoeken, filterchips en de filterlijst.
- Midden: het voorbeeld, met Grid, View en Zoom.
- Rechts van het voorbeeld: de parameters van het gekozen filter.
- Helemaal rechts: de stack en de sjablonen.

## Filterchips

De chips zitten boven de lijst. Eén klik kiest een groep. De lijst eronder toont alleen die groep.

- **Favorites** staat altijd vooraan. Het getal is hoeveel filters je een ster hebt gegeven.
- **New** zijn filters die er sinds de vorige catalogus bij zijn gekomen, na **Update filters** of **↻ Reload catalogue**. Een nieuw filter heeft een gekleurde streep links en het label **new**. **Clear new marks** haalt alleen die labels weg, niet de filters.
- De overige chips zijn de groepen van G'MIC, zoals Frames of Deformations.

In de lijst:

- Klik de naam om het filter te kiezen. Dat **leegt de stack** en gaat naar één filter. Een stap in de stack bewerken: die stap rechts aanklikken.
- **☆** zet het filter bij Favorites. **★** haalt het eraf.
- Een grijs filter kan Studio niet sturen. Apply blijft daar uit.
- Het zoekveld filtert de lijst die je nu ziet.

## Eén filter

1. Klik een chip, of zoek op naam.
2. Klik het filter.
3. Zet de parameters rechts. **Reset to defaults** zet ze terug naar G'MIC.
4. Klik **Preview**. De eerste keer kan de catalogus even duren.
5. Klik **Apply to photo**. Safelight importeert het resultaat als nieuwe foto. **Keep EXIF**, naast die knop, zet het camerarecord van de bron op de nieuwe foto: camera, lens, belichting en de oorspronkelijke opnamedatum. De schakelaar staat aan en zit in de module, niet in Voorkeuren. De oriëntatie blijft normaal, want het resultaat staat al rechtop.

**■ Stop** breekt een lopende preview, Apply of batch af, en stopt `gmic`.

In Voorkeuren, onder **G'MIC Studio**:

- **Output format**, kwaliteit, bestandsnaam en map.
- **Auto-stack Apply results with source** legt het resultaat in de Library bij de bronfoto. Dat is de fotostapel van Safelight, geen extra extensie.
- **Preview size** is de lange zijde van het voorbeeld. **Apply size** `0` is de volle foto.
- **Auto-preview delay** wacht na een wijziging en toont dan zelf een voorbeeld. `0` zet dat uit.

## Zoom

Zoom gaat over het voorbeeld, niet over de foto in Develop.

- De schuif **Zoom** loopt van **Fit** (de foto past in het vlak) tot 8×. Het percentage staat naast de schuif.
- Het muiswiel op het voorbeeld zoomt in en uit, in stappen van ongeveer 15%.
- Boven Fit verander de cursor in een hand. Sleep dan de foto om te verschuiven.
- **Fit** zet zoom en verschuiving terug.

Klikken op de foto verplaatst geen punt. Een filter met een punt: kies eerst de stip (in de lijst of op de stip zelf) en sleep daarna alleen die stip.

## Grid en View

Links onder het voorbeeld:

- **Grid** toont raster, hulplijnen en linialen. **Size** zet de celgrootte, van 8 tot 80 pixels.
- **View** is de voor/na-indeling, in de stijl van G'MIC-Qt. Die lijst blijft dicht tot er een preview is.

De standen:

- **Full** toont alleen het resultaat.
- **Forward** en **Backward**, horizontaal of verticaal, verdelen het vlak in voor en na.
- **Duplicate** legt voor en na naast of boven elkaar: Top, Left, Bottom, Right, Horizontal, Vertical.
- **Checkered** en **Checkered Inverse** zetten voor en na in een dambord.

Sleep de scheidingslijn om de grens te verschuiven.

## De stack

De stack staat rechts. Filters lopen van boven naar beneden. Hoogstens 8 stappen. Het voorbeeld dat er al in staat is **Folds and Frame**: vier Page Curls, en daarna Frame [Blur].

1. Kies een filter en zet de schuiven.
2. Klik **+ Add to empty slot**. De huidige filter én de schuiven gaan in het volgende lege vak. Bestaande stappen blijven staan.
3. Herhaal dat voor de volgende filter.
4. Klik **Preview stack** of **Apply stack**. De knop telt de stappen die aanstaan.

Op een stap:

- De naam aanklikken laadt die stap, zodat je de schuiven aanpast.
- **●** zet de stap uit, **○** zet hem weer aan. Een uitgezette stap telt niet mee.
- **↑** en **↓** verplaatsen de stap.
- **×** haalt de stap weg.
- **Clear stack** maakt de lijst leeg.

## Sjablonen

Onder de stack, bij **G'MIC templates**:

1. Zet de stack zoals je hem wilt.
2. Typ een naam en bewaar. Dezelfde naam overschrijft dat sjabloon.
3. Klik een sjabloon om hem in de stack te laden.
4. Hernoem of verwijder hem met de knoppen naast de naam.

**Folds and Frame** komt bij het openen terug, ook als je het hebt hernoemd of weggegooid. Een sjabloon dat je zelf hebt opgeslagen blijft staan tot je het met **×** verwijdert.

Hernoemen: klik het potlood **✎** naast de naam. Er komt een veld. Een lege naam of een naam die al bestaat, wordt niet opgeslagen. Annuleren laat de oude naam staan.

## Meer foto’s

**Apply to selection** voert de filter of de stack uit op elke geselecteerde foto in de Library. De Library gaat pas open als de hele reeks klaar is. Zonder selectie blijft de knop dof.

Sommige filters vragen een tweede foto. Dan verschijnt **Main + other layer**. Selecteer eerst de hoofdfoto’s en als laatste de andere laag. Apply slaat die laatste foto over. **⇄ Swap** wisselt hoofd en andere laag.

## Naar lagen

**To layers** staat er alleen als Image Layers aanstaat. De knop stuurt een PNG naar die extensie. Biedt Image Layers al een laag voor deze foto aan, dan heet de knop **Replace layer**. Zonder Image Layers blijven Preview, Apply en de stack hetzelfde.

## Experiment Lab

Bij een paar filters, zoals Poincaré Disk, staat **Experiment Lab**. Zet de assen aan die mogen variëren. **Run grid** maakt het rooster van die assen. **Run random** trekt steekproeven. De lab verandert het filter zelf niet.

## Bake-geschiedenis

Na Apply bewaart Studio het recept op de **bronfoto** (project `.safelight/blobs/`). Open die bron in de Library om de lijst te zien; een bake-resultaat toont die lijst niet. Recept laden → aanpassen → opnieuw Apply.

## Opslag

Favorites, de stack, sjablonen en de voorkeuren staan in `api.settings` op die machine (`filterMemory`, `favorites`, `filterStack`, `stackTemplates`, prefs, Keep EXIF). De filtercatalogus-cache blijft `localStorage`. Bake-recepten zitten in het project (`.safelight/blobs/`), niet in localStorage.
