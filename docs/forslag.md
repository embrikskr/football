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

**Inntekter** (deles likt på 18 kampdager, unntatt billetter og premier)

- Sponsorer: 42 % av divisjonens budsjett. TV-penger: 23 %.
- Billetter, bare i hjemmekamper: plasser på stadion × hvor fullt det er × billettpris. Et lag med vanlige resultater fyller 65 %. En god rekke (poeng siste fem kamper) og topp tre trekker flere, en dårlig rekke færre. Mellom 35 og 100 %.
- Billettprisen følger divisjonen, slik at 65 % fullt på stadion nivå 1 gir 35 % av budsjettet (15 kr i divisjon 5).
- Premiepenger ved sesongslutt etter plassering: fra 25 % av budsjettet for 1. plass ned til 2 % for 10. KI-klubber får aldri pengepremier.
- Budsjettet per sesong er som før: 170 000 i divisjon 5 og 1 000 000 i divisjon 1, med stadion nivå 1.

**Utgifter**

- Lønn trekkes hver kampdag. Vedlikehold av anlegg trekkes også hver kampdag.
- Lønn pluss vedlikehold kan aldri passere budsjettet. Det sjekkes når du byr og når du bygger.
- Gebyrene tar penger ut av spillet: 10 % auksjonsgebyr ved salg og 5 % signeringsbonus ved kjøp.
- Kassa starter på 60 000.

**Overgangsbudsjett** er kassa minus bud du leder. **Lønnsrom** er budsjettet minus lønn og vedlikehold.

**Anlegg** (ett byggeprosjekt om gangen, betales når du starter, ferdig etter 3 kampdager)

| Nivå | Stadion, plasser | Kostnad | Vedlikehold per runde | Treningsanlegg, utvikling | Kostnad | Vedlikehold per runde |
|---|---|---|---|---|---|---|
| 1 | 700 | – | 0 | ×1,0 | – | 0 |
| 2 | 875 | 30 000 | 250 | ×1,1 | 25 000 | 300 |
| 3 | 1 050 | 70 000 | 600 | ×1,2 | 60 000 | 700 |
| 4 | 1 250 | 140 000 | 1 100 | ×1,3 | 120 000 | 1 200 |
| 5 | 1 500 | 260 000 | 1 800 | ×1,4 | 220 000 | 1 900 |

- Større stadion gir mer billettinntekt og høyere lønnstak. Nivå 2 betaler seg på rundt tre sesonger i divisjon 5, og raskere høyere opp fordi billettene er dyrere der.
- Treningsanlegget ganger opp treningsdelen av utviklingen. Kampminutter teller som før.
- Alt er spillpenger. Ingenting kan kjøpes for ekte penger.
- Økonomi har egen fane med kasse, budsjett, anlegg og siste bevegelser per kampdag.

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
- Varsler på e-post eller push før avspark. I spillet viser bjella siste nytt.
- Kjøp av premium-sporet i sesongpasset.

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
- Treningsanlegget (se Økonomi) ganger opp treningsdelen. KI-klubber trener på nivå 1.

## Spillerinstrukser (valgte standarder)

- Hver utespiller kan få tre instrukser: posisjon (Bli bak, Normal, Gå fram), avslutning (Spill heller, Normal, Skyt mer) og dekking av én motspiller.
- Settes i Taktikk før kampen og endres under kampen. Endringer gjelder fra neste 15 sekunder, som resten av taktikken.
- Instrukser til benkespillere gjelder når de kommer inn.
- Dekking i Taktikk gjelder neste motstander. Står den markerte spilleren ikke på banen, gjør instruksen ingenting.
- Hver motspiller dekkes av bare én av dine.
- Forhåndsinstrukser («når … gjør …») endrer ikke spillerinstrukser ennå. Det kan legges til.
- Den smarte KI-manageren trekker alle bak når den leder siste minutt, og sender midtbane og spiss fram når den ligger under på slutten.

## Valgene vi tok nå (instrukser og økonomi)

1. **Tre instrukser per spiller**, ikke flere, så det er lett å forstå hva som skjer.
2. **Ingen instruks er gratis.** Alle har en kostnad, sjekket i `npm run orders`.
3. **Inntekten deles i sponsor, TV, billetter og premier.** Budsjettet er det samme som før.
4. **Lønnstaket bruker budsjettet** med vanlig tilskuertall, ikke faktisk inntekt, så det ikke svinger fra kamp til kamp.
5. **Fem nivåer** på stadion og treningsanlegg. Ett prosjekt om gangen, 3 kampdager byggetid, betales ved start.
6. **Vedlikehold** trekkes hver kampdag og teller mot lønnstaket.
7. **Premiepenger** etter plassering, betales ved sesongslutt. KI-klubber får ingenting.

## Klubb med flere medlemmer (valgte standarder)

- Tre roller: **Eier** (alt, også medlemmer, invitasjoner og pause), **Trener** (taktikk, laguttak, trening og bytter under kamp) og **Sportssjef** (overgangsmarked og anlegg).
- Eieren lager en invitasjonskode under Profil og velger rollen den gir. Koden virker én gang. En ny kode gjør den gamle ugyldig.
- Den som blir med, logger inn, velger «Har en kode» og skriver inn koden og navnet sitt.
- Opptil fem medlemmer per klubb. Eieren kan endre roller, gi bort eierskapet og fjerne medlemmer. Andre kan forlate klubben selv.
- Alle medlemmer ser alt i klubben. Serveren sjekker rollen før hver endring.
- Profil viser når hvert medlem sist var inne.
- Treningsligaen i nettleseren har bare én manager.

## Sesongpass (valgte standarder)

- Ett pass per sesong, 30 nivåer, 150 XP per nivå. Første pass heter Mørketid. Nye pass er JSON-filer i `src/content/pass/`, drakter i `src/content/kits/`.
- XP kommer bare fra å spille: 40 for en kamp, 40 for seier, 15 for uavgjort, 3 per mål (høyst 10 mål per kamp). Cupkamper gir 60, og 40 ekstra for seier.
- Tre ukeoppdrag hver uke (150 til 250 XP), for eksempel «Vinn med under 45 % ballbesittelse» eller «Slå et lag som er sterkere på papiret». De belønner taktikk, ikke tid brukt.
- En vanlig sesong gir rundt nivå 18. En god sesong med oppdragene fullført gir nivå 30.
- Gratis-sporet gir 6 drakter og 5 merker. Belønningene låses opp av seg selv og beholdes for alltid.
- Klubben kan ta i bruk en drakt og et merke. Drakten vises på klubbsiden og i kampene, i 2D og 3D. Alle medlemmer kan bytte.
- Premium-sporet vises, men kan ikke kjøpes. Det slås på når du har bestemt betaling (Stripe).
- Ingenting i passet påvirker kampene. Det er sjekket i testene.

## Fjordcupen (valgte standarder)

- Hver liga har sin egen cup med alle ti klubbene, også KI-klubbene. Den spilles på lørdager: etter runde 5, 10 og 15, og finalen etter siste ligarunde.
- Klubbene seedes etter styrken på startfemmeren før sesongen. De seks sterkeste står over første runde. De fire svakeste møtes, og vinnerne går til kvartfinalen mot seed 1 og 2. Den svakeste klubben har hjemmebane.
- Uavgjort går rett til straffer: fem hver, deretter én og én. Sjansen per straffe kommer fra skytterens avslutning mot keeperens ferdighet, og resultatet er alltid det samme for samme kamp.
- Cupkampen bruker form som en vanlig kamp. Etterpå er det helg: de som spilte henter 12 %, de andre 35 %.
- Vinneren får pokalen i troféskapet og 8 % av divisjonens sesonginntekt i spillpenger. Finalisten får 4 %. KI-klubber får aldri premier.
- Cupkamper gir XP i sesongpasset, og noen uker er det et ukeoppdrag for å spille en cupkamp.
- **Treningsligaen:** cupkampen din kommer før neste ligarunde. Cuprunder du ikke er med i, spilles av seg selv.
- **Online:** testligaen holder av et ekstra tidsrom på 10 minutter etter runde 5, 10, 15 og 18. Vanlig liga spiller cupen lørdag kl. 13:00. Sesongen er ferdig først når finalen er spilt.
- Turneringer med pengepremier (ekte penger) venter. De krever regler for premier, aldersgrense og identitetssjekk.

## Profil, historikk og æresgalleri (valgte standarder)

- Profil viser navnet ditt i klubben, rollen, nivået i sesongpasset og klubbens samlede ligarekord (alle sesonger pluss den som spilles).
- Troféskapet fylles av seg selv: seriemester (1. plass), opprykk og Fjordcupen.
- En spiller som legger opp etter minst tre sesonger i klubben kommer i æresgalleriet med sesonger, kamper og mål.
- Tabellen «Sesonger» viser divisjon, plass, rekord og mål for hver ferdige sesong.
- Bjella øverst viser siste nytt fra klubben. Prikken betyr at noe er nytt siden sist du så.

## Pause (valgte standarder)

- Bare online klubber. Eieren slår på pause under Profil når som helst i sesongen. Den gjelder neste sesong og kan angres til sesongen er ferdig.
- Når sesongen er over, tas klubben ut av ligasystemet og fryses: ingen kamper, aldring, lønn eller marked.
- Eieren henter klubben tilbake med «Kom tilbake nå» under Logg inn. Klubben går inn i neste liga som ikke har startet, i stedet for en KI-klubb.
- Plassen i divisjonen holdes i én måned. Deretter går klubben én divisjon ned per ekstra måned, aldri lavere enn divisjon 5.
- Har ingen i klubben logget inn på 30 dager når sesongen er over, settes klubben på pause av seg selv.

## Økonomi i minus og nedrykk (valgte standarder)

- En klubb i minus kan ikke by, fordi budet må dekkes av kassa.
- Etter 7 kampdager på rad i minus legges den beste spilleren ut på auksjon (aldri eneste keeper, og bare hvis stallen har mer enn 8).
- Ved nedrykk får klubben overgangsstøtte i én sesong: halve forskjellen i inntekt mellom divisjonene, fordelt på kampdagene.
