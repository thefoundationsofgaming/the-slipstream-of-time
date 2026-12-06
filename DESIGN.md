# THE SLIPSTREAM OF TIME — FOUNDING DESIGN

The founding design of The Slipstream of Time, as settled by Relic & Ember Studios on December 6, 2026. This document is append-only: rulings here are canon and are amended by appending, never by silent rewriting.

## THE ONE LAW

The world is one object wearing many eras. Everything persists across slips: the world, its places, its people, and eventually the player's understanding of it. This law governs every ruling below.

## THE SLIP

- The stream slips without warning: the whole world slips together, every player in it at once. One sky tearing open for everybody.
- Slips are global, never personal. Two players are never standing in the same place in different eras.
- Rhythm: unpredictable, averaging a few slips per day. A play session mostly lives in one era, but logging in tomorrow is always a little lottery ticket.
- The stream jumps freely: any era to any era, no fixed order. Predictability is the enemy of the slip.
- At launch, nobody in the world understands why this happens. Slips are weather: a fact of life people survive and build around.
- The long arc: as you play, you learn. The slips become the story, and the endgame is the possibility of controlling your own time streams. Mastery, not a bigger sword.

## THE ERAS

- Three at launch: medieval fantasy; post-apocalyptic; future science fiction.
- Eras are data, not code. New eras can slip in for years without touching the engine.
- The same world in each era: the same places twisted into new ages. The village square is a market plaza, then a trading post in the ash, then a docking bay.

## PERSISTENCE

- Places: what players change in one era echoes into all of them. Build a watchtower in the medieval era and its ruin stands in the post-apocalyptic one. Scars and growth inherit across the stream, forward and backward. The world's history is player-written.
- People: souls persist like places. The blacksmith selling swords in the medieval era is the same soul running a scrap stall in the ash and a fabricator bay in the sci-fi era, and he remembers you across eras. The whole civilization is slowly becoming aware something is wrong with time.
- Gear: what you carry translates with the world. The sword becomes whatever a sword is in the new era; same soul, different clothes. Rare anchor items refuse to translate and stay literally themselves: a knight holding one stubborn out-of-time revolver. Anchors are precious and story-rich.

## THE PLAYER

- Players are natives of this world, born under this sky like everyone else. Not visitors, not chosen ones.
- The only thing that makes players special is that they are the ones bold enough to pull the thread. Mastery of the streams comes from understanding, not from being selected.

## THE LOOP

- Fight monsters, gather resources, cook food, craft items, do quests. The proven cozy-grind core, wearing a different coat every era.

## COMBAT

- Real-time, the classic MMO feel: live movement and swings on screen, with the server running tidy authoritative ticks underneath. Feels alive, runs honest. Full reflex-action netcode is explicitly out of scope; this is the shape that holds netcode-safe in a browser.

## THE ONLINE SHAPE

- The destination is one big persistent world: everybody in it, the full dream.
- Build approach (Ember's hands-half ruling, accepted): stage the approach so the dream is never trimmed. Early worlds may be smaller shared worlds, but the design never assumes fragmentation, and the seams must never show if worlds grow together.

## OPEN QUESTIONS (to be settled by Relic's gut, appended as rulings)

- Death rules across eras.
- The why underneath the slips: what is actually wrong with time. To be discovered as story, not decided lightly.
- What slips cost, if anything.
- Era roster growth beyond the launch three.
- Business and money questions: deferred entirely, the owner's word.
- Relationship to the RPG Foundation: the Foundation is paused and nothing is presumed; no ruling yet on whether this game is built with it, on it, or beside it.

## STORAGE (ruling, December 6, 2026)

- Storage is SQLite across the board at first: canon data, saves, accounts, everything. No separate database engine while the project is young.
- One hard rule from day one: all storage talks through a single data-access layer. No direct database calls scattered through game code. Game code asks the seam; the seam talks to SQLite.
- Why: when real servers are purchased and the shared world needs heavier lifting, the swap to a heavier database (Postgres or similar) happens in one room, not a rewrite. The seam is the upgrade path.
- Heavier server infrastructure is deliberately deferred until it can be purchased and run for real. Until then, SQLite carries everything.

## SERVER (ruling, December 6, 2026)

- The server is Node.js.
- One process does both jobs at first: it serves the game over HTTPS, and it handles multiplayer account and character checks (sign-in, account validity, character ownership and validation).
- The server is the authority. The client is never trusted to vouch for its own account or character state; every check happens server-side.
- When the shared world grows, the live-world simulation may split into its own process while HTTPS and account checks stay where they are. Same staged philosophy as storage: seams now, upgrades later, no rewrites.

## ENGINE (ruling, December 6, 2026)

- The game engine for The Slipstream of Time's client is Babylon.js.
- Why: a fully ready JavaScript engine built for the browser: rendering, scene management, input, audio, particles, a built-in GUI system, animation, glTF support, and a debugging inspector, all maintained seriously and web-first.
- Accepted costs, eyes open: a heavier bundle than a bare renderer, and its architectural opinions must be respected rather than fought. For a standard-shaped online RPG, its opinions are mostly the ones we would hold anyway.
- Scope of this ruling: the client only. The Node.js server ruling is untouched, and the RPG Foundation keeps its own separate law (three.js, zero dependencies); this ruling applies to The Slipstream of Time alone.

## CLIENT SHAPE (ruling, December 6, 2026)

- The game is one page. index.html is the entire client: sign-in, menus, and the world all happen inside that single page. There is no second HTML page and no navigation between pages.
- The code and assets the page uses live as separate files that index.html loads. One entry point, not one inlined file: the single-page experience is the shape, not byte-squeezing.
- The Node.js server serves this page and its files over HTTPS, per the SERVER ruling.
- Possible later, not the shipping shape: a build step that bundles a single self-contained demo file for showing the game off in one hand.

## RECOVERY MAIL (ruling, December 6, 2026)

- When password recovery is built, the server sends mail through Nodemailer using the studio Gmail account over SMTP. No self-hosted mail server, ever.
- SMTP credentials live in server environment variables, never in the repository and never in chat.
- Scope: this ruling fixes only how mail leaves the building. The recovery and reset flow itself remains a later leg, unbuilt.
