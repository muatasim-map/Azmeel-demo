# Destination photography — sources and licensing

All twelve holiday-card photographs are from Unsplash under the **Unsplash Licence**
(https://unsplash.com/license): free for commercial and non-commercial use, no permission or
attribution required (credit given here as courtesy). It does not allow selling unaltered copies or
compiling them into a competing image service. Not covered: trademarks, recognisable people or
private property that may appear in a photo — none of these frames centre on such subjects, but
the client should confirm before print or paid advertising use.

Originals were downloaded from the source pages (no hotlinking), cropped to the card frame
(1.92:1), lightly graded as one set, and saved as 1600 px WebP (q72–82, all ≤ 250 KB) in
`public/media/destinations/` by `scripts/destination-photos.py`.

| File | Destination | Photographer | Source |
|---|---|---|---|
| maldives.webp | Maldives (overwater villas) | Hoodh Ahmed | https://unsplash.com/photos/uiMfrsQfYrw |
| seychelles.webp | Anse Source d'Argent, La Digue, Seychelles | Secret Travel Guide | https://unsplash.com/photos/bJYONGfuRZU |
| bali.webp | Tegallalang rice terraces, Bali | Silas Baisch | https://unsplash.com/photos/rf5R1qXwlDU |
| istanbul.webp | Ortaköy Mosque and Bosphorus Bridge, Istanbul | Spenser Sembrat | https://unsplash.com/photos/O1n-f15L668 |
| baku.webp | Flame Towers over the Caspian, Baku | Zulfugar Karimov | https://unsplash.com/photos/HXGDGFkXSpQ |
| marrakech.webp | Koutoubia Mosque minaret, Marrakesh | Annie Spratt | https://unsplash.com/photos/r9VUemOaChk |
| alps.webp | Matterhorn from Riffelsee, Zermatt | Alex Fahrer | https://unsplash.com/photos/ncRLEUpeW1o |
| tbilisi.webp | Holy Trinity Cathedral, Tbilisi | Bao Menglong | https://unsplash.com/photos/ZYff8QBFcBc |
| sarajevo.webp | Miljacka river, Sarajevo | Sporisevic Photography | https://unsplash.com/photos/jZC-7MGuu9c |
| alula.webp | Elephant Rock (Jabal AlFil), AlUla | Arne Backhaus | https://unsplash.com/photos/J8qeaGWMWsY |
| redsea.webp | Coral reef, Farasan Islands (Red Sea) | Francesco Ungaro | https://unsplash.com/photos/WaNNzPWrDFg |
| abha.webp | Mountain valley, Abha (Asir) | Mustafa Ahmed | https://unsplash.com/photos/MWQxR33Pbck |

The previous illustrated posters (`public/art/destinations/*.svg`, `scripts/destinations.mjs`) are
kept in the repo but no longer referenced.

## Chart stamp reference points

The chart stamp on each destination photo (`src/site/stamp.ts`) uses one representative point per card;
distances are great-circle from Jubail (27.0°N 49.7°E), rounded to 10 km. CLIENT: change any point in the
`DEST` table if the holiday team prefers another.

Maldives: Malé · Seychelles: La Digue · Bali: Tegallalang · Istanbul · Baku · Marrakech ·
Swiss Alps: Zermatt · Tbilisi · Sarajevo · AlUla · Red Sea: Farasan Islands · Abha.
