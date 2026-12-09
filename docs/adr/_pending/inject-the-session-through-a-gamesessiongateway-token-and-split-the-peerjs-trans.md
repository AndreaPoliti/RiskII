# Pending: Inject the session through a GameSessionGateway token and split the PeerJS transport

- **Date**: 2026-12-09
- **Status**: accepted
- **Tags**: architecture, multiplayer, api
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

SPEC 2.1 asks for a GameSessionGateway interface with local and WebRTC implementations. Components injected the concrete LocalSessionGateway, which also held all PeerJS connection code, so the UI was bound to one class and the network code could not be tested alone.

## Decision

Components inject GAME_SESSION_GATEWAY, an InjectionToken for the GameSessionGateway interface, provided in root by LocalSessionGateway. PeerJS rooms, guest binding to the first JOIN_LOBBY secret, routing and disconnects move to the PeerTransport class in services/network, which reports to host and guest listeners.

## Consequences

Positive: the UI depends on an interface, and the transport has its own spec. Negative: one gateway still serves both offline and P2P play, so a separate WebRTC gateway remains future work.

## What would end this

A second gateway implementation (server or Same-Time session) is added and needs its own provider.

## Alternatives Considered

1. Keep one concrete gateway class
1. Write a separate WebRtcSessionGateway now
