# Security policy

## Supported versions

While pikslots is on `0.x`, only the **latest minor version** gets fixes, security fixes included. Upgrade to it to get them; see [Upgrading](https://docs.pikslots.com/docs/self-hosting/upgrading).

| Version                    | Supported |
| -------------------------- | --------- |
| Latest `0.x` minor release | Yes       |
| Older `0.x` releases       | No        |
| `edge` and `sha-*` images  | No        |

## Reporting a vulnerability

**Please don't open a public issue, pull request or discussion for a security problem.**

Report it privately through GitHub: [**Report a vulnerability**](https://github.com/Pikslots/pikslots/security/advisories/new) (the repository's Security tab → Advisories → Report a vulnerability). Only the maintainers can see it.

Include what you can of:

- what the problem is and what an attacker could do with it
- the steps to reproduce it, or a proof of concept
- the version (the image tag, or the `version` that `/health` returns) and how pikslots is deployed
- any fix or mitigation you'd suggest

We'll confirm that we've received it, keep you updated while we work on a fix, and agree with you when to publish the advisory. We'd like to credit you in it; tell us if you'd rather not be named.

## Scope

In scope: the code in this repository and the `pikslots/pikslots-api` and `pikslots/pikslots-ui` images.

Out of scope: problems that need an install's secrets to be left at the self-host bundle's example values, vulnerabilities in third-party services or base images that we don't change (please report those upstream; we'll update once a fix is out), and findings from automated scanners without a way to exploit them.
