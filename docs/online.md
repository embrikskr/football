# Online league: how it runs

Supabase project `femmer` (ref `fiwhkuzxtlgygslolshn`, EU North).

- `supabase/migrations/`: tables (`leagues`, `memberships`, `matches`, `match_orders`) and the
  once-a-minute `game-tick` cron job (pg_cron + pg_net). RLS is on everywhere; clients may only
  read their own membership. Matches hold the seed and are never readable by clients.
- `src/server/online.ts`: pure league logic (kickoff times, joining, freezing a round at kickoff,
  replaying a match from seed + orders, live view up to now, season end).
- `src/server/handler.ts`: request handling for the edge function. Tested against an in-memory
  database in `handler.test.ts` (`src/server/fakeDb.ts`).
- `supabase/functions/game/`: the deployed function. `npm run build:edge` bundles
  `src/server/handler.ts` (with `src/game` and `src/engine`) into `handler.js`.

## Cup

Every league has its own cup (`src/game/cup.ts`, `cupDraw.ts`). Cup kickoffs are stored in the
league document (`doc.cup.rounds[i].kickoff`). Cup match rows use `round` 100 to 103.
`advance` plays league and cup rounds in time order; the season ends after the final.

## Actions (POST /functions/v1/game)

| action | who | what |
| --- | --- | --- |
| `tick` | anyone (cron) | starts and finishes due rounds in every league; safe to repeat |
| `me` | signed in | my league as I see it, or `{ needsClub: true }` |
| `create` | signed in, no club | join an open division 5 league of the chosen mode, or make one |
| `act` | member | `saveTactics`, `setRole`, `listPlayer`, `bid` (checked by `applyAction`) |
| `live` / `order` | member | my match this round, events up to now; orders apply from the next 15 s |
| `replay` | member | a finished match in my league |
| `invite` | owner | new one-time invite code for a role (coach or director) |
| `join` | signed in, no club | join a club with an invite code |
| `member` | owner, or self | change a member's role, remove a member, or leave |

Roles (`src/game/members.ts`): owner may do everything; coach saves tactics, picks the squad,
sets training and gives live orders; director bids, sells and builds. `act` and `order` check the
role before anything runs.

## Deploy

1. `npm run build:edge`, commit and push.
2. Deploy `supabase/functions/game` with verify_jwt off (the function checks the user itself).
   With the Supabase CLI: `supabase functions deploy game --no-verify-jwt`.
   The live version was deployed through the Supabase connector with `index.ts` importing
   `handler.js` from the pushed commit via jsDelivr (`cdn.jsdelivr.net/gh/embrikskr/football@<sha>/...`).
3. Auth: e-mail links. Add the site's address under Authentication → URL configuration when the
   game gets a public address (localhost:3000 works out of the box).

The publishable key in `.env` is public by design.
