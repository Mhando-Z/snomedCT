"use client";

import { useEffect, useRef, useState } from "react";
import { ROOT } from "@/lib/release.mjs";
import Concept from "./concept";
import { formatDate, Icon, Pager } from "./ui";

const categories = [
  { tag: "disorder", title: "Disorders", description: "Diseases and clinical conditions", symbol: "✚", color: "mint" },
  { tag: "procedure", title: "Procedures", description: "Tests, treatments, and interventions", symbol: "≋", color: "violet" },
  { tag: "body structure", title: "Body structures", description: "Anatomy, tissues, and structures", symbol: "◇", color: "peach" },
  { tag: "substance", title: "Substances", description: "Biological and chemical substances", symbol: "◌", color: "blue" },
];

const navigation = [
  ["explore", "Search concepts", "search"],
  ["hierarchy", "Browse hierarchy", "hierarchy"],
  ["guide", "Quick guide", "guide"],
];

const blank = { view: "explore", q: "", tag: "", status: "active", written: false, page: 1, browse: false, id: "", tab: "", returnPage: 1 };
const number = new Intl.NumberFormat("en-GB");

function readPage(value) {
  return Math.max(1, Math.min(100000, Number.parseInt(value, 10) || 1));
}

function readLocation() {
  const query = new URLSearchParams(window.location.search);
  return {
    ...blank,
    view: query.get("view") || blank.view,
    q: query.get("q") || "",
    tag: query.get("tag") || "",
    status: query.get("status") || blank.status,
    written: query.get("written") === "1",
    page: readPage(query.get("page")),
    browse: query.get("browse") === "1",
    id: query.get("concept") || "",
    tab: query.get("tab") || "",
    returnPage: readPage(query.get("returnPage")),
  };
}

function locationFor(state) {
  const params = new URLSearchParams();
  if (state.view !== "explore") params.set("view", state.view);
  if (state.q) params.set("q", state.q);
  if (state.tag) params.set("tag", state.tag);
  if (state.status !== "active") params.set("status", state.status);
  if (state.written) params.set("written", "1");
  if (state.browse) params.set("browse", "1");
  if (state.id) params.set("concept", state.id);
  if (state.tab) params.set("tab", state.tab);
  if (state.page > 1) params.set("page", state.page);
  if (state.id && state.returnPage > 1) params.set("returnPage", state.returnPage);
  return params.size ? `?${params}` : "/";
}

function useResource(url) {
  const [result, setResult] = useState({});
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error);
        if (!controller.signal.aborted) setResult({ url, data: body });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ url, error: error.message });
      });
    return () => controller.abort();
  }, [url]);
  return url && result.url === url ? result : {};
}


function ResultList({ rows, linkFor }) {
  return <div className="results-list">
    {rows.map((row) => <a className="result-row" key={row.id} {...linkFor(row.id)}>
      <span className="result-icon" aria-hidden="true">◇</span>
      <span className="result-title"><strong>{row.title}</strong><small>{row.fsn && row.fsn !== row.title ? row.fsn : row.id}</small></span>
      <span className="result-meta">
        {!row.active && <span className="pill retired">Inactive</span>}
        {row.tag && <span className="pill">{row.tag}</span>}
        {row.written === 1 && <Icon name="guide" />}
        <span className="arrow" aria-hidden="true">→</span>
      </span>
    </a>)}
  </div>;
}

function Intro({ input, draft, setDraft, search, data, compact }) {
  return <section className={`hero ${compact ? "compact" : ""}`} aria-labelledby="hero-title">
    <div className="hero-art" aria-hidden="true">
      <i /><i /><i /><b /><b /><b /><b /><b />
    </div>
    <div className="hero-content">
      <p className="eyebrow"><span /> INTERNATIONAL EDITION</p>
      <h1 id="hero-title">Explore SNOMED CT</h1>
      <p className="hero-description">Find clinical concepts, understand their meaning, and see how they connect.</p>
      <form className="searchbar" onSubmit={(event) => { event.preventDefault(); search(draft); }}>
        <Icon name="search" />
        <input ref={input} aria-label="Search by term or concept ID" type="search" maxLength={120}
          placeholder="Search by term or concept ID" value={draft} onChange={(event) => setDraft(event.target.value)} />
        <kbd title="Keyboard shortcut">/</kbd>
        <button type="submit">Search <span aria-hidden="true">→</span></button>
      </form>
      {!compact && data?.examples.length > 0 && <div className="examples">
        <span>Try</span>
        {data.examples.map(({ id, title }) => <button key={id} onClick={() => search(title)}>{title}</button>)}
      </div>}
    </div>
  </section>;
}

function Filters({ state, data, change }) {
  return <div className="filters" aria-label="Search filters">
    <label>Semantic tag
      <select value={state.tag} onChange={(event) => change({ tag: event.target.value })}>
        <option value="">All tags</option>
        {state.tag && !data?.tags.some(({ tag }) => tag === state.tag) && <option>{state.tag}</option>}
        {data?.tags.map(({ tag }) => <option key={tag}>{tag}</option>)}
      </select>
    </label>
    <label>Status
      <select value={state.status} onChange={(event) => change({ status: event.target.value })}>
        <option value="active">Active</option><option value="inactive">Inactive</option><option value="all">Any status</option>
      </select>
    </label>
    <label className="checkbox"><input type="checkbox" checked={state.written}
      onChange={(event) => change({ written: event.target.checked })} /> Has written definition</label>
    {(state.tag || state.status !== "active" || state.written) && <button className="text-button"
      onClick={() => change({ tag: "", status: "active", written: false })}>Clear filters</button>}
  </div>;
}

function QuickGuide() {
  return <section className="content-view">
    <div className="section-heading"><div><p className="kicker">GETTING STARTED</p><h1>Quick guide</h1>
      <p>Use these terms to read any concept in the explorer.</p></div></div>
    <div className="guide-grid">
      <article className="card"><Icon name="search" /><h2>Concept and concept ID</h2><p>A concept represents a distinct meaning. Its identifier stays with that meaning and is the most precise way to find it.</p></article>
      <article className="card"><Icon name="guide" /><h2>Preferred term and synonyms</h2><p>The preferred term is the display name for a dialect. Synonyms are alternate names. The fully specified name includes a semantic tag such as <em>(disorder)</em> to clarify the meaning.</p></article>
      <article className="card"><Icon name="guide" /><h2>Written definition</h2><p>Some concepts include a narrative explanation. When a release has no written definition, the fully specified name and relationships can help you understand the meaning.</p></article>
      <article className="card"><Icon name="hierarchy" /><h2>Hierarchy</h2><p>An “is a” relationship connects a more specific concept to a broader one. A concept can have more than one parent.</p></article>
      <article className="card"><Icon name="hierarchy" /><h2>Attributes and definition status</h2><p>Attributes express properties such as finding site. A sufficiently defined concept has a set of defining conditions that identifies it by its meaning. A primitive concept has conditions that are necessary but insufficient to do so.</p></article>
      <article className="card"><Icon name="guide" /><h2>ICD-10 maps</h2><p>Map rows are organized by group and priority. The rule and advice explain when a target applies. A row can have no target code.</p></article>
    </div>
    <a className="text-button guide-link" href="https://docs.snomed.org/snomed-ct-practical-guides/snomed-ct-starter-guide/5-snomed-ct-logical-model" target="_blank" rel="noreferrer">Read the SNOMED CT Starter Guide ↗</a>
  </section>;
}

export default function Explorer() {
  const [state, setState] = useState(blank);
  const [draft, setDraft] = useState("");
  const input = useRef(null);
  const main = useRef(null);
  const overview = useResource("/api/terminology?view=overview");
  const data = overview.data;
  const browsing = Boolean(state.browse || state.q || state.tag || state.written || state.status !== "active");
  const searchParams = new URLSearchParams({ q: state.q, tag: state.tag, status: state.status, written: state.written ? "1" : "0", page: state.page });
  const searchResults = useResource(state.view === "explore" && browsing && !state.id ? `/api/terminology?${searchParams}` : null);
  const details = useResource(state.id ? `/api/terminology?view=concept&id=${encodeURIComponent(state.id)}&page=${state.tab === "hierarchy" ? state.page : 1}` : null);

  useEffect(() => {
    function sync() {
      const next = readLocation();
      setState(next);
      setDraft(next.q);
    }
    function shortcuts(event) {
      if (event.key === "/" && !event.altKey && !event.ctrlKey && !event.metaKey &&
        !event.target.closest?.("input, textarea, select, [contenteditable]") && input.current) {
        event.preventDefault();
        input.current.focus();
      }
    }
    sync();
    addEventListener("popstate", sync);
    addEventListener("keydown", shortcuts);
    return () => {
      removeEventListener("popstate", sync);
      removeEventListener("keydown", shortcuts);
    };
  }, []);

  function navigate(next, focus = false) {
    const url = locationFor(next);
    if (url !== locationFor(state)) window.history.pushState(null, "", url);
    setState(next);
    setDraft(next.q);
    if (focus) {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    }
  }

  function link(next) {
    return { href: locationFor(next), onClick(event) {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(next, true);
    } };
  }

  function conceptLink(id, tab = "") {
    return link({ ...state, id, tab, page: 1, returnPage: state.id ? state.returnPage : state.page });
  }

  function search(query) {
    navigate({ ...state, q: query.trim(), browse: true, page: 1 });
  }

  return <div className="shell">
    <aside className="sidebar">
      <a className="brand" {...link(blank)}>
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
        <span><strong>SNOMED CT</strong><small>TERMINOLOGY EXPLORER</small></span>
      </a>
      <p className="sidebar-label">WORKSPACE</p>
      <nav aria-label="Main navigation" className="main-nav">
        {navigation.map(([view, label, icon]) => <a key={view} aria-current={state.view === view ? "page" : undefined}
          {...link({ ...blank, view })}><Icon name={icon} />{label}</a>)}
      </nav>
      <div className="sidebar-bottom"><span className="edition-dot" /><div><strong>International Edition</strong><small>{data ? formatDate(data.release) : "SNOMED CT release"}</small></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar">
        <span>Workspace <span aria-hidden="true">/</span> <strong>{state.id ? "Concept details" : navigation.find(([view]) => view === state.view)?.[1] ?? "Search concepts"}</strong></span>
        {data && <span className="release"><i /> RF2 Snapshot <span>·</span> {formatDate(data.release)}</span>}
      </header>
      <main ref={main} tabIndex={-1} className="main-content">
        {state.id ? <>
          <a className="back-link" {...link({ ...state, id: "", tab: "", page: state.returnPage, returnPage: 1 })}>← {state.view === "hierarchy" ? "Browse hierarchy" : "Back to search"}</a>
          {details.error ? <p className="notice error" role="alert">{details.error}</p> : details.data ?
            <Concept data={details.data} state={state} navigate={navigate} linkFor={conceptLink} key={state.id} />
            : <p className="notice" role="status">Loading concept…</p>}
        </> : state.view === "guide" ? <QuickGuide /> : state.view === "hierarchy" ? <section className="content-view">
          <div className="section-heading"><div><p className="kicker">CONCEPT HIERARCHY</p><h1>Browse hierarchy</h1>
            <p>Start with a top-level concept and follow narrower concepts.</p></div>
            <a className="button" {...conceptLink(ROOT, "hierarchy")}>Open root concept →</a></div>
          {overview.error ? <p className="notice error" role="alert">{overview.error}</p> : data ?
            <ResultList rows={data.hierarchies} linkFor={(id) => conceptLink(id, "hierarchy")} /> : <p className="notice" role="status">Loading hierarchy…</p>}
        </section> : <>
          <Intro input={input} draft={draft} setDraft={setDraft} search={search} data={data} compact={browsing} />
          {overview.error && !browsing && <p className="notice error" role="alert">{overview.error}</p>}
          {browsing ? <>
            <Filters state={state} data={data} change={(changes) => navigate({ ...state, ...changes, page: 1 })} />
            <section aria-label="Search results" aria-busy={!searchResults.data && !searchResults.error}>
              <div className="section-heading result-heading"><div><h2>{state.q ? `Results for “${state.q}”` : "Concepts"}</h2>
                {searchResults.data?.rows.length > 0 && <p>{(state.page - 1) * 20 + 1}–{(state.page - 1) * 20 + searchResults.data.rows.length} on this page</p>}</div></div>
              {searchResults.error ? <p className="notice error" role="alert">{searchResults.error}</p> : searchResults.data ? <>
                {searchResults.data.rows.length ? <ResultList rows={searchResults.data.rows} linkFor={conceptLink} />
                  : <p className="notice" role="status">No concepts found. Try another term or change the filters.</p>}
                <Pager page={state.page} more={searchResults.data.more} change={(page) => navigate({ ...state, page }, true)} />
              </> : <p className="notice" role="status">Searching the release…</p>}
            </section>
          </> : <section className="browse-section">
            <div className="section-heading"><div><p className="kicker">BROWSE THE TERMINOLOGY</p><h2>Explore by category</h2>
              <p>Choose a semantic tag to narrow down the catalog.</p></div>
              <a className="button" {...link({ ...blank, browse: true })}>Browse all concepts <span aria-hidden="true">→</span></a>
            </div>
            <div className="category-grid">
              {categories.map(({ tag, title, description, symbol, color }) => {
                const count = data?.tags.find((item) => item.tag === tag)?.count;
                return <a className="category card" key={tag} {...link({ ...blank, tag, browse: true })}>
                  <span className={`category-icon ${color}`} aria-hidden="true">{symbol}</span><span className="card-arrow" aria-hidden="true">↗</span>
                  <h3>{title}</h3><p>{description}</p>{count !== undefined && <small>{number.format(count)} concepts</small>}
                </a>;
              })}
            </div>
            <div className="release-summary">
              <span className="summary-mark"><Icon name="guide" /></span>
              <div><strong>About this release</strong><p>{data ? `${number.format(data.activeCount)} active concepts · ${number.format(data.definedCount)} with a written definition · GB English display terms` : "International Edition Snapshot · GB English display terms"}</p></div>
              <a className="text-button" {...link({ ...blank, view: "guide" })}>Read the quick guide →</a>
            </div>
          </section>}
        </>}
      </main>
      <footer className="footer"><span>SNOMED CT® is a registered trademark of SNOMED International.</span></footer>
    </div>
  </div>;
}
