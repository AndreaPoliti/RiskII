# Pending: Serve UI text from a typed Italian message catalog instead of Angular $localize

- **Date**: 2026-12-10
- **Status**: accepted
- **Tags**: frontend, i18n
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

Templates, components and LocalSessionGateway held hard-coded Italian strings, which fails the rule-mcp English-only text guardrail. Italian stays the only shipped language. The project had no i18n setup. Angular $localize needs build-time extraction, XLF files and a build per locale. Specs need to assert on visible text without repeating the Italian copy.

## Decision

Keep every user-facing string in src/app/i18n/messages.it.ts (MESSAGES_IT, as const). translate(key, params) in src/app/i18n/translate.ts looks up a typed MessageKey (a dot-path union that the compiler derives from the catalog), fills {name} placeholders, picks plural forms with Intl.PluralRules and formats numbers with Intl.NumberFormat for LOCALE 'it'. An unknown key throws. Templates use the pure TranslatePipe (name: translate). Static maps hold MessageKey values instead of text. Specs call translate() to build the expected text. Services such as LocalSessionGateway import @app/i18n/translate directly; the engine (src/engine) does not.

## Consequences

Positive: no new dependency, one build, compile-time key checks in TypeScript, and specs follow copy changes automatically. Negative: strictTemplates is off, so keys used in templates are only checked at runtime (translate throws). Adding a locale later needs a locale switch and a second catalog with the same shape. Text that comes from the engine (territory and continent names, AI general titles, engine error messages) is still Italian and outside the catalog. Services now depend on src/app/i18n.

## What would end this

The app ships a second language, or needs translator tooling (XLF/ICU workflows), at which point $localize or a runtime i18n library becomes cheaper than extending the typed catalog.

## Alternatives Considered

1. Angular $localize with i18n attributes and XLF extraction: per-locale builds and tooling for a single locale
1. ngx-translate or Transloco: a runtime dependency and untyped keys loaded from JSON over HTTP
