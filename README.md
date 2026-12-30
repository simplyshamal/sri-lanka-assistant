# Помощник по Шри-Ланке

A website in Russian where tourists ask an AI assistant questions about Sri Lanka and get help with problems on the trip.

## Run it

Needs Node.js 22.13 or newer.

    npm install
    ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
    npm start        # with a .env file: node --env-file=.env server.js

Tests need no key: `npm test`.

## Put it online

**The page, on GitHub Pages.** Settings, Pages, "Deploy from a branch", branch `main`, folder `/docs`. It opens at https://simplyshamal.github.io/sri-lanka-assistant/. Without an AI server it shows the prepared answers from `docs/answers.js`.

**The AI server.** GitHub Pages can't keep the API key secret, so AI answers need a host that runs Node.js from this repository.

1. Build command `npm ci`, start command `npm start`, health check `/health`.
2. In the host's settings add `ANTHROPIC_API_KEY` and `ALLOWED_ORIGINS=https://simplyshamal.github.io`.
3. Set `TRUST_PROXY=1` only if the host adds the visitor's address last in `X-Forwarded-For`; otherwise the per-visitor limit can count everyone as one visitor.
4. Put the server's address in `docs/config.js` and commit. The page then uses the AI.

Never put the key in this repository.

## Paid access

Off until `PASS_PRICE` is set. Then every visitor gets `FREE_QUESTIONS` a day (counted by internet address), and after that needs a pass: a code worth `PASS_QUESTIONS` questions, valid `PASS_DAYS` days from its first question. Emergency numbers and urgent prepared answers stay free. All settings are in `.env.example`; to change the price, change `PASS_PRICE` and restart.

Two ways to get a code; either or both can be on:

- **PayHere.** Needs `PAYHERE_MERCHANT_ID`, `PAYHERE_SECRET`, `SERVER_URL` (the AI server) and `SITE_URL` (the page, `https://simplyshamal.github.io/sri-lanka-assistant/`). In PayHere, Integrations, add the page's domain to get the secret. It uses the PayHere sandbox, which moves no money, until `PAYHERE_LIVE=1`; the sandbox has its own account, ID and secret.
- **By hand, for cash.** Set `ADMIN_KEY` to a long random text and open `/admin` on the AI server to create a code. `PASS_CONTACT` tells visitors how to reach you.

Codes are kept in the file `DATA_FILE`. **The host must have a permanent disk for it**: on hosts that wipe files on restart, paid codes would be lost. Run one copy of the server.

Before `PAYHERE_LIVE=1`: make one sandbox payment from start to finish, and publish refund terms and a privacy notice.

## Before launch

- **Where visitors are.** Anthropic's [supported countries](https://www.anthropic.com/supported-countries) include Sri Lanka but not Russia. Serving people who are in Russia needs a different AI provider. Only `src/chat.js` talks to the AI.
- **Cost.** Every question is paid for by the owner of the key. `MAX_QUESTIONS_PER_DAY` and a per-visitor limit cap it; also set a spend limit in the Claude Console. `CLAUDE_MODEL` changes the model.
- **Data.** Questions go to Anthropic and are not stored by this server. The chat is kept in the visitor's own browser. The default model needs 30-day data retention at Anthropic. Add a privacy notice.

## Where things are

- `src/prompt.js`: what the assistant knows and how it answers. Facts were checked on 30 December 2026; recheck them regularly.
- `src/chat.js`: the AI call, with web search. `src/app.js`: web server. `src/limits.js`: limits.
- `src/passes.js`: codes and counting. `src/payhere.js`: the only file that knows PayHere on the server; the buyer form is in `docs/index.html`. `src/setup.js`: reads the settings. `admin/`: the page for creating codes.
- `docs/`: the page. Emergency numbers are in `docs/index.html`, `docs/answers.js` and `src/prompt.js`; change all three.
- `preview/transport.js`: only for the private preview on claude.ai.
