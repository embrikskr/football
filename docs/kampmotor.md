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

## Balanse

Alle tall ligger i `TUNING` i `match.ts`. Balanse justeres bare der, aldri med mer tilfeldighet. Kjør `npm run balance` for å spille 10 000 kamper per test med datastyrte managere:

- **tilfeldig**: tilfeldig taktikk og tropp.
- **vane**: spiller alltid klubbens faste taktikk, som en manager som ikke er pålogget.
- **smart**: speider motstanderen før kampen, velger mottrekk, følger med hvert 15. sekund og svarer når motstanderen endrer seg.
