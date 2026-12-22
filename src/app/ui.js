const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

export function formatDate(value) {
  if (!value) return "—";
  return date.format(new Date(value.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3")));
}

export function Icon({ name }) {
  return <span className={`icon icon-${name}`} aria-hidden="true" />;
}

export function Pager({ page, more, change }) {
  if (page === 1 && !more) return null;
  return <nav className="pager" aria-label="Pagination">
    <button disabled={page === 1} onClick={() => change(page - 1)}>← Previous</button>
    <span>Page {page}</span>
    <button disabled={!more || page === 100000} onClick={() => change(page + 1)}>Next →</button>
  </nav>;
}
