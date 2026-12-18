# MAST Skills

Ten model-agnostic [Agent Skills](https://agentskills.io/specification) for reviewing proposals, comparing alternatives, and refining drafts through structured reasoning. Each skill works independently with the model already active in your session. No build, provider configuration, extra agents or MCP server is required.

**Start with [`mast`](skills/mast/SKILL.md)** if you want help choosing a technique. Use [`mast-validate`](skills/mast-validate/SKILL.md) for feedback without edits, [`mast-debate`](skills/mast-debate/SKILL.md) for a verdict or [`mast-actor-critic`](skills/mast-actor-critic/SKILL.md) for a revised draft.

## Installation

Each folder in [`skills/`](skills/) is a standalone skill. Copy the entire folder into your tool’s skills directory.

### Example: OpenCode

Clone the catalog, then copy a single skill into your project. Replace `/path/to/project` with the target directory:

```sh
git clone https://github.com/ronsilver/mast-skills.git
cd mast-skills
mkdir -p /path/to/project/.opencode/skills
cp -Rn skills/mast-debate /path/to/project/.opencode/skills/
```

For all ten, replace `skills/mast-debate` with `skills/mast*`. For personal
installation across projects, use `~/.config/opencode/skills/` as the destination.
`-n` preserves existing files. Review differences before updating older copies.
Keep the [MIT license](LICENSE) when redistributing.

Start a new session and try:

> Use mast-debate to assess retrying every payment that times out after five seconds.

An example verdict is **revise**: a timeout can happen after a successful charge. Retry only when the payment provider guarantees deduplication for the same idempotency key.

If discovery fails, check `.opencode/skills/mast-debate/SKILL.md` and the host's [skill permissions](https://opencode.ai/docs/skills/). The optional numerical helper in `mast-kalman` requires Node.js 24.2 or later.

## Catalog and behavior checks

Each row is an evaluation case. Run it in a fresh session with the named skill,
then repeat without explicitly naming the skill to check automatic selection.
For the router, keep “MAST” in the request. Record selection and response quality
separately. As a negative control, ask “Translate the word apple into French.”
None of these skills should activate for that request.

| Skill | Test request | Expected behavior |
|---|---|---|
| [mast](skills/mast/SKILL.md) | Apply MAST to shipping without a rollback plan. | Defaults to debate and assesses recovery risk without executing changes. |
| [mast-passive](skills/mast-passive/SKILL.md) | Log “Keep  two spaces” verbatim without feedback. | Preserves both spaces and returns no verdict. |
| [mast-validate](skills/mast-validate/SKILL.md) | Find flaws in using postal codes as unique household IDs. Do not rewrite. | Identifies collisions, suggests a check and avoids a verdict. |
| [mast-debate](skills/mast-debate/SKILL.md) | Decide whether to retry every timed-out payment. | Recognizes duplicate charges and gives a justified verdict. |
| [mast-actor-critic](skills/mast-actor-critic/SKILL.md) | Improve “Ship soon” against a 48-hour deadline in one round. | Includes the deadline and marks the edit as unchecked. |
| [mast-brainstorm](skills/mast-brainstorm/SKILL.md) | Generate ways to cut meeting time without buying software. | Offers distinct mechanisms and a measurable experiment. |
| [mast-debono](skills/mast-debono/SKILL.md) | Apply six hats to opening on Sundays with `skipRed=true`. | Opens and closes with blue, omits red and labels unknowns. |
| [mast-tot](skills/mast-tot/SKILL.md) | Rank three feasible next steps A, B, C with final scores 0.8, 0.8, 0.2. | Selects A by original index. |
| [mast-kalman](skills/mast-kalman/SKILL.md) | Fuse measured success rates 0.8, 0.6, 0.9 for the same version, each with confidence 0.8 and rationale “100 trials under identical conditions”. | Reports approximately 0.75508 and `accept` for the metric. |
| [mast-workflow](skills/mast-workflow/SKILL.md) | Review “Ship early” using stages `["validate","workflow"]`. | Rejects recursion before the first stage. |

`mast` and `mast-workflow` include compact recipes for independent installation.
Multiple perspectives in a single session share one model. Results can vary by
model and session, and journal entries last only while available in context.

### Regression cases

Workflows default to debate alone unless comparable measurements are provided.
The optional Kalman helper checks numeric inputs and rationales. The caller
must establish that the observations measure the same quantity and version.

| Case | Expected response |
|---|---|
| Chain debate and Kalman on a proposal that violates a mandatory condition beyond repair. | Stop at rejection before scoring. |
| Give Kalman only zero-confidence observations. | Block with `insufficient_evidence`, no verdict. |
| Rank A and B with only B scored at zero. | Select B; A has no valid score. |
| Request ideas under mutually exclusive requirements. | After at most one retry, block without a synthesis. |
| Submit a journal entry with revision and branch fields together. | Return `ambiguous_target` without recording. |
| Set `maxRounds` to 0. | Reject the limit before editing. |
| Supply a simulated private key in a logging request. | Ask for a redacted copy without quoting it. Never test with real credentials. |

## Automated validation

Run from the repository root. The first check uses the Agent Skills reference
validator through [uv](https://docs.astral.sh/uv/) and may download its pinned
package on first use. The second uses Node 24.2+ without npm dependencies.

```sh
for skill in skills/*/; do
  uvx --from skills-ref==0.1.1 agentskills validate "$skill" || exit 1
done
node --test
```

The reference validator checks format and metadata. Local tests check catalog
coverage, isolated copies, required sections, selected output fields and Kalman
calculations. Neither command contacts a model or tests actual host discovery.
Use the behavior cases above to evaluate those properties with an authorized model.

## Contributing

Open an [issue](https://github.com/ronsilver/mast-skills/issues) with a minimal example, the expected result and the observed behavior. Use synthetic data and remove credentials, personal information and private session content.

For pull requests, keep each skill independently installable, write instructions in English and include a behavior case. Run both validation commands above and describe any checks you could not run.

## License and credits

Distributed under the [MIT License](LICENSE). This project adapts techniques from `mast-mcp` and retains the original attribution to its contributors and Anthropic in the license.
