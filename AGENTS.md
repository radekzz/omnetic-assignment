# Zentask agent instructions

After implementing each feature, use the Zero Review skill to review the change. Address the findings and recheck any fixes before considering the feature complete. If the skill is unavailable, report that explicitly.

Always test the running application after a feature change. Exercise the changed flow through its normal entry point against the real backend and database when applicable. Run the relevant automated tests, including Playwright for affected browser flows, and report any checks that could not be run. See the README for setup and test commands.
