# Zentask agent instructions

After implementing each feature, use the Zero Review skill to review the change. Address the findings and recheck any fixes before considering the feature complete. If the skill is unavailable, report that explicitly.

Always test the running application after a feature change. Exercise the changed flow through its normal entry point against the real backend and database when applicable. Run the relevant automated tests, including Playwright for affected browser flows, and report any checks that could not be run. See the README for setup and test commands.

When the user asks for „další krok“, finish the current slice in this order:

1. Commit the verified slice if it is still uncommitted.
2. Push the commit to the current branch's configured upstream and verify the push.
3. Start the next slice only after the push succeeds.
