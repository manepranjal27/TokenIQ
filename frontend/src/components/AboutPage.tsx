import { MODEL_CATALOG } from "../data/modelCatalog";

export function AboutPage() {
  return (
    <div className="page-shell">
      <div className="page-container">
        <div className="page-header-row">
          <div>
            <span className="page-eyebrow">ABOUT TOKENIQ</span>
            <h1>Make Every Token Work Smarter.</h1>
            <p>
              TokenIQ is an LLM workload modeling and cost-intelligence platform
              built to bring clarity to multi-provider AI spending.
            </p>
          </div>
        </div>

        <div className="info-cards-grid">
          <article className="info-card">
            <h2>What Is TokenIQ?</h2>
            <p>
              TokenIQ helps engineering and product teams capture structured
              profiles of their AI workloads—covering provider selection, model
              tiers, request volumes, input/output token averages, task types,
              quality tolerances, prefix repetition, and batch eligibility.
            </p>
          </article>

          <article className="info-card">
            <h2>Why TokenIQ Was Developed</h2>
            <p>
              Many teams run frontier models across every endpoint without
              visibility into how token volumes, repeated system prompts, or
              non-urgent batch traffic drive monthly API bills. TokenIQ was built
              to structure those inputs cleanly before optimization decisions are
              made.
            </p>
          </article>

          <article className="info-card">
            <h2>The Problem It Solves</h2>
            <p>
              Instead of relying on rough spreadsheets or unverified rate guesses,
              TokenIQ normalizes workloads against an auditable model catalog—and
              explicitly flags enterprise models whose public pricing requires
              verification.
            </p>
          </article>

          <article className="info-card">
            <h2>Current Capabilities</h2>
            <ul className="info-list">
              <li>
                <strong>Manual Workload Configuration:</strong> Multi-line
                structured forms with real-time validation across six providers.
              </li>
              <li>
                <strong>TokenIQ AI Assistant:</strong> Floating side-panel
                conversational workload extraction and confirmation.
              </li>
              <li>
                <strong>Deterministic Cost Analysis &amp; Shareable Reports:</strong>{" "}
                Per-workload recommendations, savings breakdowns, and
                persistent shareable reports.
              </li>
            </ul>
          </article>
        </div>

        <section className="providers-showcase" aria-labelledby="providers-title">
          <h2 id="providers-title">Supported AI Model Providers</h2>
          <p>
            TokenIQ maintains centralized model tier and pricing metadata across
            six providers:
          </p>
          <div className="provider-pills-grid">
            {MODEL_CATALOG.map((provider) => (
              <div key={provider.id} className="provider-pill-card">
                <strong>{provider.name}</strong>
                <span>{provider.models.length} cataloged models</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
