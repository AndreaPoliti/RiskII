# 004: Use host-authoritative peer-to-peer multiplayer over PeerJS

- **Date**: 2026-12-07
- **Status**: accepted
- **Tags**: architecture, network, dependency
- **Author**: Andrea Politi <andreapoliti20@gmail.com>

## Context

The game targets groups of friends and must cost nothing to run. SPEC section 1.2 and 9 rule out a dedicated backend.

## Decision

One browser hosts the match and runs the only RiskEngine. Guests connect through PeerJS data channels in a star topology, using the room code RSK-NNNN as part of the peer id and public STUN servers. Guests send GAME_COMMAND messages; the host replies with LOBBY_SYNC, STATE_SYNC and COMMAND_ERROR. A localStorage client secret maps a browser to its slot for reconnection.

## Consequences

Positive: no server cost and one source of truth. Negative: the match stops when the host leaves and depends on the public PeerJS broker. There is no TURN fallback, and the current lobby sync leaks every client secret.

## What would end this

Players need matches that survive the host leaving, or NAT failures without TURN become common.

## Alternatives Considered

1. Dedicated game server
1. Full mesh with lockstep simulation on every peer
1. Raw RTCPeerConnection with manual signaling
