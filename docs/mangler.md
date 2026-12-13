# Hva som mangler: designdokumentet mot koden

Gjennomgått 12. desember 2026 på grenen med økonomi (PR #8). Rekkefølgen under er rekkefølgen vi bygger i.

## Ferdig

- Kampmotor med 15-sekunders biter, formasjoner, press, pasninger, tempo, spillerinstrukser og forhåndsinstrukser.
- Kampvisning i 2D og 3D, sammendrag, karakterer og «hvorfor det gikk som det gikk».
- Liga med 10 lag, 18 runder, opprykk og nedrykk, aldring, akademi.
- Online liga med fast avspark, kampen går uten at du er pålogget, alle i runden ser samme kamp.
- Trening og utvikling, form og slitasje, overgangsmarked med auksjon, lønn mot inntekt, anlegg.

## Bygget i denne runden

| # | Del av spillet | Hva er mock eller borte i dag | Plan |
|---|---|---|---|
| 1 | Klubb med flere medlemmer | Profil viser oppdiktede medlemmer | Invitasjonskode, roller (Eier, Trener, Sportssjef), rettigheter sjekket på serveren |
| 2 | Sesongpass | Nivå, XP, oppdrag og belønninger er faste tall | Ekte XP fra kamper og ukeoppdrag, 30 nivåer, gratis spor som låses opp, drakter som kan tas i bruk |
| 3 | Cup på lørdag | Hub-kortet og Liga viser en oppdiktet cup | Fjordcupen: utslagscup i hver liga, fire lørdager, finale siste lørdag, straffer ved likt |
| 4 | Profil og varsler | Navn, statistikk, troféer og «48 kamper pågår» er mock | Ekte tall fra kampene, troféskap, æresgalleri for spillere som legger opp |
| 5 | Pause av klubb | Bryteren i Profil gjør ingenting | Meld pause før neste sesong (online), klubben fryses en sesong |
| 6 | Økonomi i minus | Mangler | Klubb i minus kan ikke by. Overgangsstøtte ved nedrykk (halve differansen) |

## Venter på deg (koster penger, lager kontoer eller er vanskelig å angre)

- **Ekte betaling for premium-sporet (Stripe).** Krever en Stripe-konto. Premium-sporet vises, men kjøpsknappen er av til du sier ja.
- **Turneringer med pengepremier.** Krever identitetssjekk, aldersgrense og regler for premier. Første versjon gir bare skins, som designdokumentet anbefaler.
- **Publisering på Vercel.** Lager et prosjekt på din konto.
- **Varsler på e-post eller push.** Trenger en e-posttjeneste eller push-nøkler.
- **Nettligaen er satt på vent (12.12.2026).** Supabase-prosjektet "femmer" er borte. Spillet kjører bare lokal treningsliga. Serverkoden og migrasjonene 0001–0005 ligger klare i repoet. For å starte igjen: lag et nytt Supabase-prosjekt, kjør migrasjonene, legg ut funksjonen "game" og fyll inn `.env`.

## Bygget 13. desember 2026

- **Lønnskrav.** Etter opprykk vil alle spillerne ha 15 % mer. Seriemester gir 5 % til. En spiller med sterk sesong (snitt 7,5 over minst 9 kamper, eller 10 mål) vil ha 10 % mer. Maks 60 % over vanlig lønn. Kravet følger spilleren til han selges; kjøperen betaler vanlig lønn.
- **Ikke videresalg på 7 kampdager.** En kjøpt spiller kan først legges ut igjen etter 7 kampdager, som i designdokumentet.
- **Steder og vær.** Fem steder i `src/content/places/*.json`: lys, tåke, farger og hvor ofte det snør, regner eller er tåke. Hjemmelaget bestemmer stedet, og været trekkes per kamp. Bare utseende, kampmotoren ser det aldri.

## Senere

- Avsparkgruppe (18, 20 eller 22) når det finnes flere enn én liga per divisjon.
- Se kamper i andre ligaer enn din egen direkte.
- Stadiondeler som modeller per sted (i dag samme tribune med stedets farger).
