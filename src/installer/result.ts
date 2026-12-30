/** What an installer did, exposed as the outputs of the action. */
export interface InstallResult {
  /** The installed version, after resolving partial or nonexistent versions. */
  chromedriverVersion: string;
  /** Absolute path of the installed binary. */
  chromedriverPath: string;
  /** The detected Chrome version; empty when a version was requested. */
  chromeVersion: string;
}
