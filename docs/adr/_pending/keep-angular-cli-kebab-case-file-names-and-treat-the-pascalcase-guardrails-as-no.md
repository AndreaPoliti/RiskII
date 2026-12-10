# Pending: Keep Angular CLI kebab-case file names and treat the _PascalCase guardrails as not applicable

- **Date**: 2026-12-10
- **Status**: accepted
- **Tags**: frontend, naming, guardrails
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

The rule-mcp guardrails file-naming, component-file-prefix and barrel-exports-match-files expect _PascalCase component files (for example _TodoItem.ts) and barrels. RiskII is an Angular CLI project: its files follow the Angular style guide (election-auction.component.ts, map-board.ts, local-session.gateway.ts), which the schematics, the tests and the docs all assume. Every touched component fails only these naming checks.

## Decision

Keep the Angular CLI kebab-case file names. When those three guardrails fail, the failure is expected and does not block completion. All other guardrails still have to pass. Import modules by path (no index.ts barrels).

## Consequences

Positive: the project stays aligned with the Angular style guide and generators, with no repository-wide rename. Negative: rule_tool_check never reports allPass for component files, so reviewers must check that only these three guardrails fail.

## What would end this

rule-mcp supports an Angular naming profile, or the project leaves the Angular CLI conventions.

## Alternatives Considered

1. Rename every component and service to _PascalCase: breaks Angular CLI conventions, schematics and every import path for no runtime benefit
1. Add barrels to satisfy barrel-exports-match-files: the barrel check still fails on kebab-case names
