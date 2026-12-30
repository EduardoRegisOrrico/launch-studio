# Lowkey references

A catalog of product launch films from [Lowkey](https://lowkey.so/), to study before a storyboard: the hook, when the product and the demo appear, the chapters, and a written breakdown of each.

Agents search it for every video (step 1b of [launch-video](../../skills/launch-video/SKILL.md)). From the studio folder:

```bash
pnpm ref:lowkey search "screen recording changelog" --tag product-ui
pnpm ref:lowkey show linear/diffs
pnpm ref:lowkey tags

# Write the films you picked in a video's REFERENCES.md
pnpm ref:lowkey refs linear/diffs attio/ask-attio mobbin/mcp --video <project>/<slug>
```

These work offline. `refs` also takes words instead of names, and then takes the first 4 results. It never replaces references you already wrote, unless you add `--force`.

These use the internet:

```bash
pnpm ref:lowkey stills raycast/glaze   # a picture of each chapter, in .cache/, which Git ignores
pnpm ref:lowkey guides                 # Lowkey's own guides
pnpm ref:lowkey sync                   # gets the catalog again
```

`catalog.json` is made by `sync`. Don't edit it by hand.

Use the films for structure, pacing, openings and camera language, and rebuild those with the product's real interface. Never put their footage, logos or distinctive shots in a video. The texts belong to Lowkey: see [THIRD_PARTY.md](../../THIRD_PARTY.md#lowkey-catalog).
