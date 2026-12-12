# Kampmotoren: slik blir du god

Motoren ligger i `src/engine/`. Den er ren TypeScript, gir samme kamp for samme seed og samme ordre, og regner kampen ut i biter på 15 sekunder. Mellom hver bit kan manageren bytte spillere og endre taktikk.

## Hvordan en kamp regnes ut

Ballen er alltid i en av tre soner sett fra laget med ballen: egen tredjedel, midtbanen eller angrepstredjedelen. Hver handling er en duell mellom to enheter, for eksempel oppbyggingen til laget med ballen mot presset til det andre laget. Hvilke spillere som teller mest i en enhet, avgjøres av rollen formasjonen gir dem.

Ferdighet har avtakende effekt (`skillValue` i `strength.ts`): å gå fra 55 til 65 er verdt omtrent dobbelt så mye som fra 85 til 95.

## Fire valg som slår hverandre

| Valg | Slår | Taper mot |
|---|---|---|
| Høyt press | Kort spill (ballen vinnes høyt, rett til sjanse) | Langt spill (rom bak presset) |
| Lavt press | Langt spill (ingen rom bak) | Kort, tålmodig spill og langskudd |
| Kort spill | Lavt press | Høyt press |
| Langt spill | Høyt press | Lavt press |

Formasjonene: hver slår to og taper mot to (`FORMATION_EDGE` i `strength.ts`).

| Formasjon | Slår | Taper mot |
|---|---|---|
| 2-2 | 1-2-1, 1-1-2 | 2-1-1, 3-1 |
| 1-2-1 | 2-1-1, 3-1 | 2-2, 1-1-2 |
| 2-1-1 | 2-2, 3-1 | 1-2-1, 1-1-2 |
| 1-1-2 | 1-2-1, 2-1-1 | 2-2, 3-1 |
| 3-1 | 2-2, 1-1-2 | 1-2-1, 2-1-1 |

Tempo er ikke stein, saks, papir, men et valg om antall sjanser. Raskt tempo gir flere angrep for begge lag og sliter mer. Laget som vinner flest dueller, ønsker mange angrep. Laget som er dårligere, ønsker få.

## Slitasje

Spillerne mister energi på banen og får den tilbake på benken. Høyt press og raskt tempo sliter mest. `subAtEnergy` bytter automatisk ut spillere under grensen. Energien ved slutten av kampen kommer ut i `result.energy`, og kan sendes inn som `condition` i neste kamp.

## Forhåndsinstrukser

`instructions` på laget sjekkes hvert 15. sekund, for eksempel: leder vi med to, gå i lavt press, eller ligger vi under etter pause, bytt til 1-1-2.

## Spillerinstrukser

Hver utespiller kan få en egen instruks i `tactics.orders`. Den endres i kampen på samme måte som resten av taktikken og gjelder fra neste 15 sekunder. Alle tall ligger i `TUNING` i `match.ts`.

- **Posisjon:** Bli bak, Normal eller Gå fram. Gå fram gir spilleren mer vekt i avslutning, lange baller og press, mindre i blokk og bakerste linje, og sliter mer. Hver spiller som går fram gir motstanderen flere kontringer. Bli bak er det motsatte.
- **Avslutning:** Spill heller, Normal eller Skyt mer. Skyt mer gjør at spilleren skyter oftere når han har ballen nær mål, men sjansene blir dårligere. Lønner seg bare for de beste avslutterne.
- **Dekk:** følg én motspiller tett. Han får ballen sjeldnere og spiller dårligere, mer jo bedre forsvarsspiller den som dekker er mot farten hans. Den som dekker er borte fra angrepet og sin egen sone, og sliter mer. Gjelder bare når begge er på banen.

Uten instrukser spilles kampen nøyaktig som før, uten ekstra trekk fra tilfeldighetene. `npm run orders` viser hva hver instruks gjør i 4 000 kamper. Ingen instruks er best i alle situasjoner: alle fire fram taper mye mot høyt tempo, alle bak gir færre mål i begge ender, og skudd mer hjelper bare med en god avslutter.

Den smarte KI-manageren bruker instruksene sent i kampen: alle bak for å holde en ledelse siste minutt, og midtbane og spiss fram når den ligger under det siste halvannet minuttet.

## Balanse

Alle tall ligger i `TUNING` i `match.ts`. Balanse justeres bare der, aldri med mer tilfeldighet. Kjør `npm run balance` for å spille 10 000 kamper per test med datastyrte managere:

- **tilfeldig**: tilfeldig taktikk og tropp.
- **vane**: spiller alltid klubbens faste taktikk, som en manager som ikke er pålogget.
- **smart**: speider motstanderen før kampen, velger mottrekk, følger med hvert 15. sekund og svarer når motstanderen endrer seg.
