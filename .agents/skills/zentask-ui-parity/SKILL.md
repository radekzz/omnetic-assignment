---
name: zentask-ui-parity
description: Keep Zentask screens visually consistent with the design prototype when changing UI, and verify parity and pixel baselines.
---

Use when a change touches a screen, component, style prop, design token, text, or layout, or when asked whether the app still matches the prototype.

The design source is [prototype/index.html](../../../prototype/index.html). Tokens live in [src/theme/tokens.ts](../../../src/theme/tokens.ts), shared Chakra props in [src/theme/prototypeStyles.ts](../../../src/theme/prototypeStyles.ts). Keep texts, roles, and aria labels stable, since tests select by them.

## Steps

1. Find the matching prototype screen (hash routes `#/login`, `#/register`, `#/app`, `#/new`, `#/detail/<key>`, `#/edit/<key>`) and its CSS.
2. Implement with tokens and shared style props, not literal colors or sizes.
3. Extend `e2e/prototype-parity.spec.ts` when a new element has a prototype counterpart. Record a deliberate difference in its `Known` map with the reason.
4. Re-record pixel baselines only for intended changes: run the CI workflow with `update_visual_baselines`, or `npm run test:visual:update` in Docker. Inspect every changed PNG before committing it.

## Required checks

`npx playwright test --project=desktop e2e/prototype-parity.spec.ts`, `npm run test:visual` (or the CI visual job), and `npm run test:e2e` for affected flows.

## Output

The screens touched, the parity differences found or resolved, the baselines changed with a one-line reason each, and the commands with their real results.
