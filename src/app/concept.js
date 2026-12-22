import { useState } from "react";
import { formatDate, Icon, Pager } from "./ui";

const tabs = [["overview", "Overview"], ["descriptions", "Descriptions"], ["hierarchy", "Hierarchy"], ["attributes", "Attributes"], ["maps", "ICD-10 maps"]];

function Section({ title, description, children }) {
  return <section className="card detail-card">
    <h2>{title}</h2>
    {description && <p className="section-description">{description}</p>}
    {children}
  </section>;
}

function Related({ rows, linkFor }) {
  return <ul className="related">{rows.map(({ id, title, tag }) => <li key={id}>
    <a {...linkFor(id, "hierarchy")}><span><strong>{title}</strong><small>{id}{tag ? ` · ${tag}` : ""}</small></span><span aria-hidden="true">→</span></a>
  </li>)}</ul>;
}

function Descriptions({ rows, empty }) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  return <ul className="description-list">{rows.map((row) => <li key={row.id}>
    <span>{row.term}</span>
    <span className="dialects">
      {!row.active && <span className="pill retired">Inactive</span>}
      {row.gb !== null && <span className="pill">GB {row.gb ? "preferred" : "acceptable"}</span>}
      {row.us !== null && <span className="pill">US {row.us ? "preferred" : "acceptable"}</span>}
    </span>
  </li>)}</ul>;
}

export default function Concept({ data, state, navigate, linkFor }) {
  const [copy, setCopy] = useState("");
  const tab = tabs.some(([key]) => key === state.tab) ? state.tab : "overview";
  const activate = (next) => navigate({ ...state, tab: next === "overview" ? "" : next, page: 1 });
  const parents = data.parents.map(({ target, targetTitle, targetTag }) => ({ id: target, title: targetTitle ?? target, tag: targetTag }));
  const definitions = data.definitions.filter(({ active }) => active);
  const alternate = data.synonyms.filter(({ term, active }) => term !== data.title && active);

  async function copyId() {
    try {
      await navigator.clipboard.writeText(data.id);
      setCopy("ID copied");
    } catch {
      setCopy("Copy unavailable");
    }
  }

  return <article className="concept">
    <header className="concept-header">
      <div className="concept-flags"><span className={`pill ${data.active ? "live" : "retired"}`}>{data.active ? "Active" : "Inactive"}</span>
        {data.tag && <span className="pill">{data.tag}</span>}</div>
      <h1>{data.title}</h1>
      {data.fsn && <p>{data.fsn}</p>}
      <button className="copy-id" onClick={copyId}><code>{data.id}</code><span>{copy || "Copy ID"}</span></button>
      <span className="sr-only" role="status">{copy}</span>
    </header>
    <nav className="detail-nav" aria-label="Concept sections">
      {tabs.map(([key, title]) => <button key={key} aria-current={key === tab ? "page" : undefined} onClick={() => activate(key)}>{title}</button>)}
    </nav>
    <div className="detail-grid">
      <div className="detail-main">
        {tab === "overview" && <>
          <Section title="Written definition">
            {definitions.length ? definitions.map(({ id, term }) => <p className="definition" key={id}>{term}</p>)
              : <p className="muted">This release has no active written definition for this concept.</p>}
          </Section>
          <Section title="Also known as">
            {alternate.length ? <ul className="synonyms">{[...new Set(alternate.map(({ term }) => term))].map((term) => <li key={term}>{term}</li>)}</ul>
              : <p className="muted">No alternate active synonyms in the release.</p>}
          </Section>
          <Section title="Broader concepts" description="Direct parents connected by an “is a” relationship.">
            {parents.length ? <Related rows={parents} linkFor={linkFor} /> : <p className="muted">No active parent relationships.</p>}
          </Section>
        </>}
        {tab === "descriptions" && <>
          <Section title="Fully specified names" description="Names that identify the concept’s meaning and semantic tag.">
            <Descriptions rows={data.names} empty="No fully specified names are available." />
          </Section>
          <Section title="Synonyms" description="Language reference sets mark terms as preferred or acceptable in GB and US English.">
            <Descriptions rows={data.synonyms} empty="No synonyms are available." />
          </Section>
          <Section title="Written definitions"><Descriptions rows={data.definitions} empty="No written definitions are available." /></Section>
        </>}
        {tab === "hierarchy" && <>
          <Section title="Broader concepts" description="Direct parents in the inferred hierarchy.">
            {parents.length ? <Related rows={parents} linkFor={linkFor} /> : <p className="muted">No active parent relationships.</p>}
          </Section>
          <Section title="Narrower concepts" description="Direct children in the inferred hierarchy.">
            {data.children.length ? <Related rows={data.children} linkFor={linkFor} /> : <p className="muted">No narrower concepts on this page.</p>}
            <Pager page={state.page} more={data.moreChildren} change={(page) => navigate({ ...state, page }, true)} />
          </Section>
        </>}
        {tab === "attributes" && <Section title="Inferred attributes" description="Attributes describe properties of the concept. Relationships with the same group number are modeled together.">
          {data.attributes.length ? <dl className="attribute-list">{data.attributes.map((row, index) => <div key={index}>
            <dt><a {...linkFor(row.type)}>{row.typeTitle ?? row.type}</a><small>{row.groupNumber ? `Group ${row.groupNumber}` : "Ungrouped"}</small></dt>
            <dd>{row.target ? <a {...linkFor(row.target)}>{row.targetTitle ?? row.target}</a> : <code>{row.concrete}</code>}</dd>
          </div>)}</dl> : <p className="muted">No active inferred attributes are available.</p>}
        </Section>}
        {tab === "maps" && <Section title="ICD-10 maps" description="Review each map rule and its advice to understand when a target applies.">
          {data.maps.length ? <ul className="maps">{data.maps.map((row, index) => <li key={index}>
            <div><strong>{row.target || "No target code"}</strong><span className="pill">Group {row.groupNumber} · Priority {row.priority}</span></div>
            <p>{row.advice || row.category}</p><small>Rule <code>{row.rule || "—"}</code></small>
          </li>)}</ul> : <p className="muted">This concept has no active map entries in the International Edition ICD-10 map.</p>}
        </Section>}
      </div>
      <aside className="card metadata-card">
        <div className="metadata-heading"><Icon name="guide" /><h2>Concept information</h2></div>
        <dl>
          <div><dt>Concept ID</dt><dd><code>{data.id}</code></dd></div>
          <div><dt>Semantic tag</dt><dd>{data.tag ?? "—"}</dd></div>
          <div><dt>Definition status</dt><dd>{data.definitionStatus}</dd></div>
          <div><dt>Effective date</dt><dd>{formatDate(data.effective)}</dd></div>
          <div><dt>Module</dt><dd><a {...linkFor(data.module)}>{data.moduleTitle ?? data.module}</a></dd></div>
        </dl>
      </aside>
    </div>
  </article>;
}
