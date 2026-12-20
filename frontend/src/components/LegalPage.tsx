interface LegalPageProps {
  mode: "privacy" | "terms";
}

export function LegalPage({ mode }: LegalPageProps) {
  if (mode === "privacy") {
    return (
      <div className="page-shell">
        <div className="page-container contact-container">
          <div className="page-header-row">
            <div>
              <span className="page-eyebrow">LEGAL</span>
              <h1>Privacy Policy</h1>
              <p>Last updated: December 17, 2026</p>
            </div>
          </div>
          <div className="info-card">
            <h2>Local-First Workload Storage</h2>
            <p>
              TokenIQ stores your configured workloads, chat session history,
              and optional price-alert email signups in your browser&apos;s
              local storage. Manual workload configuration and deterministic
              cost calculations run locally without transmitting your traffic
              estimates to third-party servers.
            </p>
            <br />
            <h2>Server-Side AI Extraction</h2>
            <p>
              When an optional server-side LLM provider key is configured,
              messages sent in the TokenIQ Assistant are forwarded through the
              backend extraction endpoint solely to parse structured workload
              fields. Provider API keys remain strictly on the server.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <div className="page-container contact-container">
        <div className="page-header-row">
          <div>
            <span className="page-eyebrow">LEGAL</span>
            <h1>Terms of Service</h1>
            <p>Last updated: December 17, 2026</p>
          </div>
        </div>
        <div className="info-card">
          <h2>Informational Cost Modeling</h2>
          <p>
            TokenIQ provides deterministic cost modeling based on documented
            provider pricing and public benchmark tiers. Actual provider billing
            may vary based on context thresholds, regional routing, cache TTL
            policies, and enterprise agreements.
          </p>
          <br />
          <h2>No Guarantee of Benchmark Equivalence</h2>
          <p>
            Model quality tiers reflect public evaluations and provider
            documentation. Teams should validate candidate models against their
            own production evaluation suites prior to cutting over traffic.
          </p>
        </div>
      </div>
    </div>
  );
}
