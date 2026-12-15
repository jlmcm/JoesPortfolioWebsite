# Floppy Cat leaderboard
The game remains on GitHub Pages. Ranked play is opt-in and disabled until the Worker URL is configured. Ordinary practice and the browser's existing personal best still work. The database stores only the submitted nickname, verified score, time, ruleset and an opaque one-use ID. Hops and the ticket are not kept in the database.
 
## Cloudflare setup
1. In the intended personal Cloudflare account, create a free D1 database named `floppy-cat-leaderboard`. Put its ID in `leaderboard/wrangler.json` in a deployment checkout. Apply `leaderboard/schema.sql` to the new database only.
2. Create a cryptographically random secret of at least 32 characters and add it to the Worker as `TICKET_SECRET`. Never commit that secret, a Cloudflare API token, or production config values that include credentials.
3. Deploy the Worker with the D1 binding using Wrangler in the authenticated account. Check the actual Workers Free CPU budget with a long replay, plus request throttling, CORS, and a real cross-browser test. Limit writes to this Worker, not the frontend. A Worker can verify the submitted game inputs, but it cannot tell a human from a scripted player.
4. Set `leaderboardURL` in `leaderboard-config.mjs` to the deployed HTTPS Worker URL. Test a fresh ranked run and a public nickname post, then remove the test score. Keep the public table empty until someone opts in.
 
Gameplay and validation share `floppy-engine.mjs` to keep seeded courses and collision rules in sync. Bump the rules version on changes that affect ranked scoring. Ranked runs have a 3-minute simulation limit and their tickets expire after 30 minutes. The production site should be updated only after verifying the backend.
