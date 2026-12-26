# Web UserServer protocol

The browser consumes a **field projection**, not the full private protocol.
To compare it against a canonical checkout you already have:

```sh
node scripts/project-user-protocol.mjs /path/to/canonical/protos --check
```

Remove `--check` to regenerate the JSON and official static JavaScript/type
declarations after reviewing the explicit allowlist. Only
objects in the local Git database at `source-revision.txt` are read; the script
does not fetch a repository or copy the source files. Field numbers, message
types, enum values and the request/response union tags come from the original.
Do not add fields for OAuth, admin operations, application telemetry, ad/share or action rewards. The only exchange method exposed is an explicit invitation-code redemption.

The Operation projection includes the three signed invitation rule fields (inviter coin, invitee coin and feedback duration) and the existing public source policy:
official and featured addresses, global add/view blocks, and the corresponding
regional allowed/blocked lists. It does not expose unrelated Operation settings
or account management fields. The production catalog reads the same fixed
signed publisher; the separate isolated test publisher override never enables
production reading.

An account connection resolves the fixed Operation IPNS publisher and uses
only the paired `user_server.web_peer_id` and `user_server.web_peer_addrs`.
New connections prefer WSS (`/wss` or `/tls/ws`, with a DNS name or explicit
TLS SNI) and may try WebTransport before sending a request. WSS requires
a browser-trusted certificate. Mixed records allow up to two WSS attempts
before WebTransport. Each WebTransport address carries two
distinct SHA-256 certificate pins. Both transports authenticate the peer.
The browser adds a missing `/p2p` suffix and rejects a conflicting one.
The projection keeps the native peer ID to reject a shared identity and
omits the native addresses. Invitation rules stay on `user_server`.
Older records without a Web endpoint leave accounts unavailable.
There is no HTTP or guest fallback. The server must accept the actual Web client version.
Integration tests can select their own signed Operation only on a loopback-only
network. All Web account and coin operations use the dedicated
`/otaku-room/user-web/1.0.0` stream over WSS or WebTransport with the existing
UserServer Protobuf messages and business rules. The native App uses its
separate protocol; the Web client never falls back to it.

Browsing a scene and opening an attachment are distinct normal purchases.
There is no price-quote method here: price and remaining coins are authoritative
only in a successful purchase reply. If the request may already have reached
the service, do not retry automatically. Do not log account credentials, packets
or purchase replies. Server-side eligibility, charging and Web restrictions are
not changed by the Web schema.
