// A Playwright reporter for CI (C-1, T700): a run – or a part of one (`--shard N/M`) – with no test at all is a failure.
// Playwright ends such a shard with exit 0 (only a run without --shard says "No tests found"), so a `test.only` left in a
// file or a wrong `testDir` would pass the gate green. `forbidOnly` in the configurations stops the first case at load;
// this one stops whatever else leaves a part empty.
import type { FullConfig, FullResult, Reporter, Suite } from '@playwright/test/reporter'

export default class NonEmpty implements Reporter {
  private tests = 0
  private part = ''

  onBegin(config: FullConfig, suite: Suite): void {
    this.tests = suite.allTests().length
    this.part = config.shard ? ` (część ${config.shard.current}/${config.shard.total})` : ''
  }

  async onEnd(_result: FullResult): Promise<{ status: FullResult['status'] } | undefined> {
    if (this.tests > 0) return undefined
    console.error(`Brak testów do uruchomienia${this.part} – sprawdź testDir, --shard i pozostawione .only.`)
    return { status: 'failed' }
  }

  printsToStdio(): boolean {
    return false
  }
}
