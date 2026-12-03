A usage limit can stop every running subagent at once; resume them with a message instead of starting new ones, and have them commit early.

- Twice in this project the account's usage limit ended all background agents mid-task. Files already written stayed on disk; uncommitted work was at risk.
- Resuming the same agent keeps its context and is cheaper than a fresh agent re-reading everything.
- Tell build agents to commit their folder after every passing feature and to update features.json as they go, so a stop loses minutes, not the whole job.
