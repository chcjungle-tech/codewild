# V2 Day 1 inbox

CC, MC and Player have an in-app, mail-style inbox for the selected V2 session. It includes All, Unread and Needs action views, search, grouped activity threads, message history, explicit read controls and links to the relevant activity or learner review.

Unread dots appear on the affected staff section, tab, group and learner. Player map checkpoints and Week/Day navigation have no notification dots; unread updates appear on the mail icon, which shows the total unread count. New incoming updates show a brief notification without moving focus or changing a timer. Existing foreground refresh brings in updates from other users.

Messages are projected from committed V2 evidence, releases, reviews, approvals, published demonstrations and financial ledger entries. These durable records serve as the delivery source, so a successful task cannot lose its notification between separate task and notification writes. Message IDs are deterministic. Draft saves and page visits do not generate mail. Read receipts are stored separately per user and session, with an idempotent unique key.

The inbox is scoped using the existing authoritative V2 session snapshot. Players receive their own work and visible group releases. MCs receive updates for current assigned teams. CC sees the selected college/cohort session. Team changes remove access for a former MC. Private assessments remain CC-only. Unreleased prompts, answer keys and private draft content never enter notification bodies. Inbox links use existing role views and their existing permission checks.

Reading mail does not complete, approve or score a task. Needs action is derived separately from actual pending work and current permissions. Existing navigation safeguards remain in place for unsaved reviews, and Player forms stay mounted while inbox links move between activities. Inbox errors do not prevent gameplay; access errors continue to use the existing privacy guard.

The inbox uses its own read-only GET view and a separate `inbox-read` action. Neither action writes player progress, browser approval, timers, task evidence, rewards, accounts or ledger balances. Financial notifications describe existing ledger entries and never award funds. Version 1 is unchanged. No external email is sent.
