# Website scope (TUN-2)

**Status:** DRAFT for Nate's review. Anything in `[[TODO: …]]` is unconfirmed and must be filled
or removed before launch. Audiences and messages below are a proposal, not a decision.

## Purpose

A small, plain website that lets someone check that Tunistic Capital exists, understand what it is
doing, see what it is _not_ doing, and get in touch. It is a reference page, not a sales page.

What the site can say as fact today:

- Tunistic Capital is building in-house strategy research and backtesting tooling, written in Rust.
- The current scope is research and backtesting; paper trading is the next stage.
- There is no live trading, no client money, and no outside capital under management.
- The founder's background is derivatives trading and trading-operations engineering.
- It is run from Amsterdam, the Netherlands.

Everything else (legal entity, registration, address, team, contact channel, regulatory wording)
is a placeholder.

## Audiences and the call to action for each

| Audience | What they want to know | Call to action |
| --- | --- | --- |
| Service providers and counterparties doing a basic check (data vendors, brokers, banks, accountants) | That the business is real, what it does, where it is, who to contact | Email `[[TODO: contact email]]`; company details in the footer and on About |
| Engineers and researchers who may want to collaborate or work with the firm | What is being built, how the work is done, the background behind it | Read Approach; email `[[TODO: contact email]]` |
| Industry peers and acquaintances | A short, accurate description they can point others to | Read About; email if relevant |

**Not an audience:** prospective investors or clients. The site does not invite investment
enquiries, and the contact page says so.

## Pages and key message

| Page | URL | Key message |
| --- | --- | --- |
| Home | `/` | Tunistic Capital builds its own tooling to research and test systematic strategies. Today that means research and backtesting, then paper trading; no live trading and no outside money. |
| About | `/about/` | Who is behind it (background, not names), where it is, the stage it is at, and the company facts a reader can check. |
| Approach | `/approach/` | Research first, systematic, risk controlled: a written hypothesis, honest testing, limits set before anything runs, and paper trading before capital. High level, no results. |
| Contact | `/contact/` | One channel, what to expect, and what not to send (no investment requests, nothing confidential). |
| Privacy notice | `/privacy/` | What personal data the site and its providers handle (hosting logs, optional Sentry error reports, email you send), why, for how long, and your GDPR rights. `noindex` until approved. |
| Terms of use | `/terms/` | Information only; not an offer, solicitation or investment advice; no regulated activity; no client relationship; liability and governing law. `noindex` until approved. |
| Footer (every page) | — | Short disclaimer, company details placeholder, links to Privacy, Terms and Contact. |

## Who writes and approves

- **Drafts:** Claude (agent), from the facts above, on a pull request.
- **Edits and approval:** Nate. Nothing is merged without his approval of the wording.
- **Legal pages:** Nate approves. `[[TODO: decide whether a lawyer reviews the privacy notice, terms and footer disclaimer before launch]]` (recommended, given the financial context).
- **Launch gate:** every `[[TODO: …]]` filled or removed, `noindex` dropped from Privacy and Terms,
  and the "DRAFT" notices removed.

## Assets that exist

- Brand and design system: `docs/design/brand.md` (editorial, typography-led, one accent).
- Stylesheet with all tokens and components: `src/static/styles.css`.
- Wordmark: the site name set in live serif text (no image).
- `src/static/logo.svg`: a **placeholder** "T" mark, also the favicon.
- `src/static/og-image.png`: a **placeholder** 1200×630 social card.
- No photography, illustrations, team portraits or real logo. None are needed for launch.

## Not building

- No client or investor portal, login or account area.
- No blog, news, research notes or newsletter.
- No performance figures, backtest results, returns, track record, AUM or charts of results.
- No fundraising or solicitation language: no "invest with us", no "partner with us", no
  capital-raising, no investor enquiries.
- No contact form, mailing list, cookies, analytics or advertising pixels.
- No claim of any regulatory licence or authorisation.
- No named team members or former employers until Nate decides otherwise.
- No third-party fonts, embeds or scripts beyond the optional Sentry loader already in the build
  (TUN-7 owns any other vendor decision).
