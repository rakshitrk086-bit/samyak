import { useState } from "react";
import Comparison from "./components/Comparison";
import "./styles.css";

type ActiveTab = "dashboard" | "comparison";

function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("dashboard");

  return (
    <>
      <header className="top-header">
        <div className="header-inner">
          <div className="brand-wrap">
            <div className="brand-icon">G</div>
            <div>
              <h1 className="brand-title">GSTR-2A Reconciliation</h1>
              <p className="brand-subtitle">GST Portal Integration</p>
            </div>
          </div>
          <div className="header-right">
            <div className="icon-strip">
              <button className="icon-btn" aria-label="Notifications">
                <span className="icon">🔔</span>
              </button>
              <button className="icon-btn" aria-label="Starred">
                <span className="icon">☆</span>
              </button>
              <button className="icon-btn" aria-label="Apps">
                <span className="icon">⌂</span>
              </button>
              <button className="icon-btn" aria-label="User Profile">
                <span className="icon">◯</span>
              </button>
            </div>
            <div className="links-strip">
              <button type="button">Help</button>
              <button type="button">Settings</button>
            </div>
          </div>
        </div>

        <nav className="main-nav">
          <button
            type="button"
            className={activeTab === "dashboard" ? "active" : ""}
            onClick={() => setActiveTab("dashboard")}
          >
            Dashboard
          </button>
          <button type="button">Data Import</button>
          <button type="button">Reconciliation</button>
          <button
            type="button"
            className={activeTab === "comparison" ? "active" : ""}
            onClick={() => setActiveTab("comparison")}
          >
            GST 2A V/s PR
          </button>
          <button type="button">Reports</button>
        </nav>
      </header>

      {activeTab === "dashboard" ? <DashboardContent /> : <Comparison />}
    </>
  );
}

function DashboardContent() {
  return (
    <main className="main-container">
      <section className="page-head">
        <h2>Dashboard</h2>
        <p>Overview of your GSTR -2A reconciliation status</p>
      </section>

      <section className="stats-grid">
        <article className="stat-card">
          <div className="stat-top">
            <div className="stat-icon blue">📄</div>
            <span className="trend green">+8.2%</span>
          </div>
          <h3>₹12,45,680</h3>
          <p>Total ITC Available</p>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div className="stat-icon mint">✓</div>
            <span className="trend dark">94.2%</span>
          </div>
          <h3>856</h3>
          <p>Matched Invoices</p>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div className="stat-icon rose">⊗</div>
            <span className="trend dark">4.6%</span>
          </div>
          <h3>42</h3>
          <p>Mismatched</p>
        </article>

        <article className="stat-card">
          <div className="stat-top">
            <div className="stat-icon amber">⚠</div>
            <span className="trend dark">1.2%</span>
          </div>
          <h3>11</h3>
          <p>Missing in Portal</p>
        </article>
      </section>

      <section className="bottom-grid">
        <article className="panel">
          <div className="panel-head">
            <h3>Recent Activity</h3>
            <button type="button">View All</button>
          </div>
          <ul className="activity-list">
            <li>
              <span className="dot"></span>
              <div>
                <strong>Reconciliation completed</strong>
                <p>Feb 2026</p>
              </div>
              <time dateTime="2026-03-06">2026-03-06</time>
            </li>
            <li>
              <span className="dot"></span>
              <div>
                <strong>Data imported from Portal</strong>
                <p>Feb 2026</p>
              </div>
              <time dateTime="2026-03-05">2026-03-05</time>
            </li>
            <li>
              <span className="dot"></span>
              <div>
                <strong>Purchase register uploaded</strong>
                <p>Feb 2026</p>
              </div>
              <time dateTime="2026-03-05">2026-03-05</time>
            </li>
          </ul>
        </article>

        <article className="panel">
          <div className="panel-head no-link">
            <h3>Quick Actions</h3>
          </div>
          <div className="quick-actions">
            <button className="action-btn primary">↗ Start Reconciliation</button>
            <button className="action-btn">📄 Import Data</button>
            <button className="action-btn">⇩ Export Report</button>
          </div>
        </article>
      </section>
    </main>
  );
}

export default App;
