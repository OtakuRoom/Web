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

An account connection resolves the native app’s fixed Operation IPNS publisher,
then dials a certificate-pinned WebTransport address for the advertised peer.
There is no HTTP or guest fallback. A TCP-only advertisement, or a server that
does not accept the actual Web client version, means accounts are unavailable.
Integration tests can select their own signed Operation only on a loopback-only
network. All Web account and coin operations use the dedicated
`/otaku-room/user-web/1.0.0` stream over WebTransport with the existing
UserServer Protobuf messages and business rules. The native App uses its
separate protocol; the Web client never falls back to it.

Browsing a scene and opening an attachment are distinct normal purchases.
There is no price-quote method here: price and remaining coins are authoritative
only in a successful purchase reply. If the request may already have reached
the service, do not retry automatically. Do not log account credentials, packets
or purchase replies. Server-side eligibility, charging and Web restrictions are
not changed by the Web schema.
