export default function Help() {
  return (
    <div className="max-w-2xl space-y-4">
      <section className="surface p-4">
        <h2>What ReleaseLens does</h2>
        <p className="mt-2 text-[13px]">
          Teams keep Development, Staging and Production environments. Their configuration drifts
          apart through manual edits, forgotten updates and missing variables. ReleaseLens stores
          configuration snapshots, compares them, classifies the drift, scores release readiness and
          tracks approvals, so problems are found before release.
        </p>
      </section>

      <section className="surface p-4">
        <h2>How a release works</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px]">
          <li>Create a project, then add Development, Staging and Production environments.</li>
          <li>Save a configuration snapshot for each environment. Sensitive keys are fingerprinted, never stored as plain text.</li>
          <li>
            On Drift Detection, choose a source (reference) and target environment, then choose
            Compare.
          </li>
          <li>Read the drift matrix: added, removed, modified and unchanged keys, each with a severity and a recommended action.</li>
          <li>
            Approvals happen on Deployments. Critical findings block approval and cannot be
            overridden; remaining warnings need a written override reason.
          </li>
        </ol>
      </section>

      <section className="surface p-4">
        <h2>How the readiness score is calculated</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px]">
          <li>Start at 100.</li>
          <li>Subtract 25 for each Critical finding.</li>
          <li>Subtract 5 for each Warning, up to 30 in total.</li>
          <li>Subtract up to 20 for an incomplete checklist.</li>
          <li>Round and clamp to 0-100. While any Critical finding exists, the score is capped at 49.</li>
        </ul>
        <p className="mt-2 text-[13px] text-muted">
          Bands: 90-100 Ready, 75-89 Needs Review, 50-74 At Risk, 0-49 Not Ready.
        </p>
      </section>

      <section className="surface p-4">
        <h2>Severity meanings</h2>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
          <dt className="text-removed">Critical</dt>
          <dd>Blocks release. A required key is missing or a must-equal rule is broken.</dd>
          <dt className="text-modified">Warning</dt>
          <dd>Needs review. An older API version, a feature flag change, or a key added or removed.</dd>
          <dt className="text-muted">Informational</dt>
          <dd>Confirm it is intentional. A log level or other value differs.</dd>
          <dt className="text-muted">Expected</dt>
          <dd>Normal for this environment, such as NODE_ENV differing.</dd>
        </dl>
      </section>

      <section className="surface p-4">
        <h2>If the database is unreachable</h2>
        <p className="mt-2 text-[13px]">
          The app returns 503 and never falls back to mock data. Start the local MongoDB service:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px]">
          <li>Windows: check Get-Service MongoDB, or start it from Services.</li>
          <li>macOS: brew services start mongodb-community</li>
          <li>Linux: sudo systemctl start mongod</li>
        </ul>
      </section>
    </div>
  );
}
