# Forslag: slik fungerer spillet

Dette er forslaget til hvordan delene henger sammen, og det som nå er bygget i testversjonen. Alle tall er startverdier som skal justeres når vi spiller. Spørsmål som trenger en beslutning står til slutt.

## Kort om testversjonen

- Alt kjører i nettleseren og lagres i nettleseren (localStorage). Det finnes ingen server ennå.
- Spillogikken ligger i `src/game/` og kampmotoren i `src/engine/`. Begge er ren TypeScript uten React, slik at de kan flyttes til serveren uten endringer.
- Du starter en ny klubb, Brakvik FK, i divisjon 5 mot ni KI-klubber. Første runde er i dag.
- Alle motstandere er KI i testversjonen og er merket med KI.

## 1. Kampen

**Slik er det nå**

- En kamp er 5 minutter: to omganger på 2:30 og en kort pause på 3 sekunder.
- Motoren regner ut kampen i biter på 15 sekunder. Hver bit regnes ut rett før klokka kommer dit.
- Endringer du gjør, gjelder fra neste bit. Panelet viser nøyaktig når, for eksempel «Gjelder fra 1:45».
- Du kan endre formasjon, press, pasninger og tempo, og bytte spillere. Byttene er flygende og ubegrensede. Keeperen byttes ikke underveis.
- Spillerne mister energi på banen og henter seg inn på benken. Automatisk bytte tar ut spillere under grensen du har satt.
- Kampen vises ovenfra i 2D. Motoren bestemmer hva som skjer. Visningen finner bare på hvordan spillerne beveger seg mellom hendelsene. 3D kan senere bruke den samme hendelseslista.
- Hastighet: 1× er ekte tid. 2×, 4× og 8× er for testing. «Hopp til slutt» spiller resten med lagret taktikk.
- Går du til en annen fane under en ligakamp, fortsetter kampen. Nede i hjørnet ser du stillingen og klokka.

**Etter kampen**

- Resultat, målscorere og statistikk: ballbesittelse, skudd, skudd på mål, forventede mål, ballvinn høyt, kontringer og lange baller.
- Karakter fra 1 til 10 for hver spiller, og kampens spiller. Mål, målgivende, skudd på mål, taklinger og redninger trekker opp. Baklengsmål og tap trekker ned.
- «Hvorfor det gikk som det gikk»: to til fire setninger om taktikk, slitasje, sjanser og lagstyrke. Målet i designdokumentet er at du skal forstå hvorfor du tapte.
- Sammendrag på 30 til 45 sekunder. Alle mål er alltid med, og resten fylles med de største sjansene og redningene.
- Hele kampen kan ses igjen. De to siste rundene lagres i full lengde.

## 2. Liga og kampdager

- 10 lag i hver divisjon. Alle møter alle hjemme og borte, så det blir 18 runder.
- Terminlista lages slik at ingen klubb spiller borte mer enn tre ganger på rad.
- Kampdager er mandag til fredag. Fast avspark er 19:00.
- Seier gir 3 poeng og uavgjort 1. Ved likt antall poeng teller målforskjell, deretter scorede mål.
- Når du ser ligakampen din, spilles resten av runden samtidig. Du ser stillingen i de andre kampene og tabellen oppdatert mens kampen pågår.
- **Testversjon:** du starter runden selv, enten med «Se kampen direkte» eller «Spill uten å se». I det ferdige spillet starter runden på avspark, uansett om du er pålogget.

**Sesongslutt**

- De 2 øverste rykker opp og de 2 nederste rykker ned. Divisjon 5 er laveste nivå, så der rykker ingen ned.
- Alle spillere blir ett år eldre.
- Spillere til og med 21 år blir 2 til 5 poeng bedre. Fra 22 til 24 år blir de 1 til 3 poeng bedre. Fra 25 til 29 år står de omtrent stille. Fra 30 til 32 år går de ned 1 til 3 poeng, og fra 33 år går de ned 3 til 5.
- Spillere legger opp ved 35 år, og noen allerede ved 33.
- Akademiet gir én ung spiller hvis det er plass i stallen.
- Nye KI-klubber fyller divisjonen på riktig nivå.

## 3. Stall, form og slitasje

- Stallen har 10 spillere: 5 starter, 3 sitter på benken og 2 er reserver.
- Startfemmeren har alltid nøyaktig én keeper. Flytter du en spiller inn i en full gruppe, bytter han plass med den som passer best. Det er først en spiller med samme posisjon, deretter den med lavest form.
- **Form** er energien spilleren tar med seg inn i neste kamp.
  - En spiller som spilte, henter 12 prosentpoeng før neste kampdag. En spiller som hvilte, henter 35.
  - En spiller som starter hver kamp, faller derfor sakte. Én kamp hvile tar ham nesten helt tilbake.
- Treningskamper bruker ikke opp form og teller ikke.

## 4. Taktikk og forhåndsinstrukser

- Du lagrer formasjon, press, pasninger, tempo, grensen for automatisk bytte, kaptein og hvem som skyter først. Laget bruker dette når du ikke ser kampen.
- Siden viser hva hver formasjon slår og taper mot, og hva motstanderen pleier å spille (speiding).
- **Forhåndsinstrukser** er regler med «når» og «gjør». De sjekkes hvert 15. sekund.
  - Når-delen kan være: vi leder med 2 eller mer, vi leder, vi ligger under, vi ligger under etter pause, det står likt etter pause, eller siste minutt.
  - Gjør-delen kan være: endre press, pasninger eller tempo, bytte formasjon, eller bytte slitne spillere tidligere.
- KI-klubbene har to typer managere.
  - **Vane** spiller alltid sin faste taktikk.
  - **Smart** speider deg før kampen, velger et mottrekk, og svarer når du endrer noe underveis.

## 5. Økonomi

- Inntekten per sesong følger divisjonen: 170 000 i divisjon 5 og 1 000 000 i divisjon 1. Den deles i 18 like deler, én per runde.
- Lønna følger tabellen i designdokumentet og trekkes også per runde.
- Lønna kan aldri passere inntekten. Det sjekkes når du byr.
- Kassa starter på 60 000.
- Gebyrene tar penger ut av spillet: 10 % auksjonsgebyr ved salg og 5 % signeringsbonus ved kjøp.

## 6. Overgangsmarked

- Frie spillere legges ut på auksjon: seks ved start og to nye etter hver kampdag.
- Minsteprisen er halvparten av beregnet verdi.
- Du kan bare by hvis alt dette stemmer:
  - Det er plass i stallen. Stallen holder 10, og spillere du selger regnes som borte.
  - Du har nok penger, medregnet signeringsbonusen og andre bud der du leder.
  - Lønna til den nye spilleren holder deg innenfor inntekten.
- KI-klubbene har en skjult grense for hva de vil betale, mellom 60 og 120 % av verdien. Ligger grensen over budet ditt, svarer de med en gang med minste høyning. Da ser du hvor prisen går.
- Når du legger ut en egen spiller, selges han til KI hvis noen vil betale minsteprisen. Ellers blir han i klubben.
- Du må beholde minst 8 spillere og minst én keeper.
- Spillere kjøpt i de siste fire rundene kan først spille liga neste sesong.
- **Testversjon:** en auksjon stenger etter neste kampdag. Det tilsvarer omtrent 24 timer.

## 7. Det som ikke er bygget ennå

- Overføre treningsligaen fra nettleseren til en online klubb.
- Varsler (e-post eller push) før avspark.
- Cup og turneringer på lørdager.
- Klubb med flere medlemmer og roller.
- Pause av klubb.
- Battle pass, kjøp og skins.
- 3D-kampvisning.

## 8. Online liga (bygget)

- Du logger inn med en lenke på e-post og starter en klubb: navn, forkortelse, farge og type liga.
- **Testliga:** ny runde hvert 10. minutt, hele sesongen på rundt tre timer. **Vanlig liga:** avspark kl. 19:00 mandag til fredag.
- En liga har 10 klubber. Nye managere tar over en KI-plass fram til første avspark. KI-klubbene er alltid merket KI.
- På avspark låses kampen på serveren: lag, taktikk og et hemmelig frø. Ingen kan se frøet, så ingen kan regne ut kampen på forhånd.
- Alle som ser kampen, ser den samme kampen. Serveren sender bare hendelsene fram til nå. Bildet går 2,5 sekunder bak, så det aldri hakker.
- Ordre (taktikk og bytter) lagres på serveren og gjelder fra neste 15 sekunder. Kampen regnes ut likt hver gang fra frøet og ordrene.
- Kampen spilles uansett om du er pålogget. En klokke på serveren starter og avslutter runder hvert minutt.
- Taktikk, laguttak, salg og bud sjekkes på serveren. Penger, aldring og opprykk regnes ut der.
- Når sesongen er ferdig, flyttes klubbene til en ny liga i riktig divisjon.
- Uten innlogging kan du fortsatt spille treningsligaen i nettleseren, som før.

## Valgene vi har tatt

Dette var spørsmålene. Vi har valgt slik for nå, og alt kan endres senere.

1. **Hastighet på kampen.** Ligakamper ses bare i ekte tid, fordi alle ser samme kamp. Raskere avspilling gjelder opptak og treningskamper.
2. **Bytter.** Ubegrensede, flygende bytter.
3. **Keeperbytte.** Ikke mulig underveis i kampen.
4. **Slitasje.** Beholdt: en spiller som spilte henter 12, en som hvilte henter 35.
5. **KI-bud.** KI-klubbene svarer med en gang. Vi ser på bud mot slutten senere.
6. **Straffer og dødballer.** Rollene er droppet til motoren har dødballer.
7. **Mentalitet.** Fjernet. Press, pasninger og tempo dekker det samme.

## Trening og spillerutvikling (valgte standarder)

- Utvikling skjer etter hver kampdag, uten tilfeldighet (src/game/training.ts).
- Fart etter alder: til og med 18 år raskest, nesten ingenting fra 28, null fra 30. Nedgang fra 30 skjer ved sesongslutt som før.
- Hver spiller har et talenttak. De siste 10 poengene under taket gir gradvis mindre, og taket passeres aldri. Akademispillere får høyt tak.
- Treningsmengde for hele laget: Rolig (halv utvikling, +8 % form), Normal, Hard (1,5x utvikling, −8 % form).
- Fokus per spiller: Allsidig, én egenskap (2,5x på den, 0,5x på de andre), eller Hvile (ingen trening, +12 % form).
- Spilletid gir ekstra utvikling, fordelt jevnt på egenskapene.
- KI-klubber trener på normal og allsidig.
- Ikke med ennå: kostnad for treningsanlegg, individuelle instrukser i kamp.
