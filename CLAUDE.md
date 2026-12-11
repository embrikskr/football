# Femmerfotball manager (arbeidstittel)

Gratis online managerspill i nettleseren. Fem mot fem. Inntekt fra kosmetisk battle pass.

## Stack
- Next.js (App Router), React, TypeScript
- Supabase: Postgres, Auth, Realtime, cron
- Three.js via React Three Fiber og Drei til kampvisning
- Stripe til battle pass
- Vercel til drift

## Spillregler
- 5 på banen (keeper + 4), 3 på benk, 2 reserver. Stall på 10.
- Kamp: 5 minutter, to omganger på 2:30. Flygende bytter.
- Sesong: 1 måned. 10 lag per divisjon, hjemme og borte, 18 ligakamper.
- Ligakamp mandag til fredag med fast avspark. Lørdag cup eller turnering. Søndag fri.
- Kampen går på avspark uansett om managerne er pålogget. Lagret taktikk og forhåndsinstrukser brukes.
- Alle kan se alle kamper direkte, og hele kampen og et sammendrag etterpå.
- De 2 øverste rykker opp, de 2 nederste ned.
- Spillere eldes 1 år per måned, topper 25 til 29, legger opp rundt 34. Ferdighet 40 til 99.
- Overgangsmarked med auksjon på 24 timer, kun spillpenger.
- Inntekt følger divisjon. Lønn stiger bratt med ferdighet. Lønn kan ikke overstige inntekt.
- Klubb kan drives alene eller av flere medlemmer med roller.
- Klubb kan settes på pause én sesong, meldt før sesongstart.

## Regler som aldri skal brytes
- Alt som avgjør noe regnes ut på serveren: kampresultat, bud, penger, aldring. Klienten viser bare.
- Kampmotoren er ren TypeScript uten avhengighet til grafikk. Inn: to lag, taktikk, seed. Ut: hendelsesliste.
- Samme seed og samme input skal alltid gi samme kamp.
- Ingenting som påvirker kampstyrke kan kjøpes for ekte penger. Battle pass er kun utseende.
- Spillpenger kan ikke kjøpes eller tas ut.
- Liga og turneringer er gratis å delta i.
- Ingen ekte klubber, spillere, logoer eller ligaer. Alt er oppdiktet.
- KI-klubber er alltid merket som KI og kan ikke vinne pengepremier.

## Innhold som data
Drakter, steder og stadioner er JSON pluss teksturer. Nytt innhold skal kunne legges inn uten ny kode.

## Arbeidsmåte
- Skriv tester for kampmotor og økonomi.
- Små steg. Én ting om gangen, og kjør testene før du sier at noe er ferdig.
- Norsk i grensesnittet, engelsk i kode og kommentarer.
- `src/engine/` skal aldri importere fra React, Three.js, Supabase eller Next.js, og aldri bruke Math.random eller Date.
