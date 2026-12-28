# Player Team Camp

The forest Player group popup is now Team Camp. It uses the existing game dialog and adds a team crest, team name, assigned MC, shared Question Credits and member rows. Each row shows initials, name, a current-player badge, individual energy and a saved Day 1 checkpoint. Five energy segments accompany the numeric value. Missing energy displays as unavailable rather than assuming five.

The Player snapshot adds `teamCamp` only for the authenticated learner's enrolled group. The server intersects the session group roster with current enrolments, scopes every read to the college connection, cohort and V2 run, and returns only member ID, name, energy and a checkpoint label. Peer answers, drafts, reviews, marks, rewards and transaction history remain excluded. Existing personal accounts and ledger projections stay unchanged. Checkpoints describe saved evidence, not online presence or MC authorisation.

The modal keeps the map behind it, supports the existing native dialog focus/Escape behaviour, provides Back to map, and scrolls the roster on shorter PC windows. Reduced motion suppresses the entry animation. Version 1 and staff views are unchanged; no migrations, writes or balance changes are introduced.

Validation covers checkpoint rules, zero/missing energy rendering, own-team database visibility, existing tenant/account isolation, and browser layouts at 1920×1080, 1440×900, 1280×720 and 1024×600. Browser fixtures are disposable and do not access college-for-test data.
