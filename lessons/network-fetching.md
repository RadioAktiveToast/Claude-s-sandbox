Fetch with `curl -sSL` from Bash, not WebFetch; retry transient proxy 403s; ibo.org, celeste.ink, and github.com HTML block automated access.

- WebFetch failed for most hosts in this environment while plain curl worked (MDN, w3.org, gutenberg.org, boe.es, copyright.gov, raw.githubusercontent.com).
- The proxy sometimes answers 403 to CONNECT for a host that works seconds later. Retry 2-3 times before giving up.
- Sites behind a bot challenge (ibo.org, celeste.ink) cannot be read at all. Do not try to get around the challenge; mark facts from those sites as unverified.
- Tell research subagents this up front, or they report "network blocked" and fall back to memory.
