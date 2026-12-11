import { runSetupWizard } from "../src/wizard.js";

/**
 * Interactive setup script invoked by `npm run setup`.
 */
runSetupWizard().catch((err) => {
  console.error(`\n[ERROR] Setup failed: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
