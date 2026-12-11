# Pending: Adopt an antique cartography theme with CSS tokens and self-hosted OFL fonts

- **Date**: 2026-12-11
- **Status**: accepted
- **Tags**: frontend, design-system
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

The UI used hard-coded slate hex colors per component and system fonts. The user chose an antique cartography style for the graphics pass. The rule-mcp constraints forbid classes and inline styles, and the app must work offline as a PWA.

## Decision

Theme tokens (parchment, ink, sepia, sea, seal red, gold, continent tints, font stacks, panel tokens) live as custom properties in src/styles.scss; components read only tokens. Player colors still reach CSS as --player-color through data-player. Fonts IM Fell English SC and EB Garamond are self-hosted as latin woff2 in public/fonts with their OFL licenses, falling back to Georgia; the service worker already prefetches woff2.

## Consequences

Positive: one place to change the look, offline fonts, no new runtime dependency. Negative: about 130 kB of font files; light theme only.

## What would end this

A dark or high-contrast theme is required, which would add a second token set.

## Alternatives Considered

1. Keep the dark tactical theme
1. Load fonts from Google Fonts
1. Add @fontsource packages as runtime dependencies
