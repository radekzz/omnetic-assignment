# Task: a small in-house component system (Button, Checkbox, Card)

Spec: [specs/task-management.md](../../specs/task-management.md), `TASK-16` ("Component system: basic building blocks (Button, Checkbox, Card…)"), currently **Partially met** in [specs/traceability.md](../../specs/traceability.md): screens spread Chakra primitives with style objects from `src/theme/prototypeStyles.ts` instead of using own components.

## Acceptance criteria

1. New folder `src/components/ui/` with thin, typed components built on Chakra UI primitives and the existing tokens/style objects (no new dependency, no new visual design):
   - `Button`: wraps Chakra `Button`; `variant` prop `'primary' | 'secondary' | 'back'` maps to `prototypePrimaryButton`, `prototypeButton`, `prototypeBack`; forwards every other Chakra Button prop (`type`, `loading`, `asChild`, `onClick`, `aria-*`, style overrides).
   - `Card`: wraps Chakra `Box` with `prototypeCard`; forwards props (e.g. `p` override, `as`).
   - `Checkbox`: wraps the Chakra `Checkbox.Root/HiddenInput/Control/Indicator` composition used in `TaskRow`, with props for `checked`, `onCheckedChange`, `disabled` and an accessible label.
   - An `index.ts` that exports them.
2. Every screen and component in `src/` uses these instead of spreading `prototypeCard`, `prototypeButton`, `prototypePrimaryButton` or `prototypeBack` onto Chakra primitives, and `TaskRow` uses the new `Checkbox`. Menu items, icon-only menu triggers and other non-button primitives may stay as they are.
3. The rendered output does not change: `e2e/prototype-parity.spec.ts` and the pixel baselines in `e2e/visual` must pass without updating any baseline. Accessible names and roles stay the same, so existing Jest and Playwright tests pass unchanged.
4. One small Jest test file for the UI components (variant mapping and prop forwarding, e.g. `type="submit"` and `aria-label` reach the DOM). Keep it short.
5. Update `TASK-16` in `specs/task-management.md` and its row in `specs/traceability.md` to **Met** with links to the components and the test, and the component paths in `architecture.md` (repository layout and frontend table). Nothing else.

## Out of scope

New visual design, a Chakra theme/recipe rewrite, changes to backend, API, routing or state.
