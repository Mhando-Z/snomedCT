import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  DEFINED,
  EXAMPLES,
  FSN,
  INDEX_VERSION,
  IS_A,
  PRIMITIVE,
  ROOT,
  SYNONYM,
} from "./release.mjs";

const PAGE_SIZE = 20;
const columns = "c.id, c.title, c.fsn, c.tag, c.active, c.written";
let database;

function db() {
  if (!database) {
    const connection = new DatabaseSync(resolve(".snomed", "release.sqlite"), {
      readOnly: true,
    });
    try {
      if (
        connection.prepare("SELECT version FROM metadata").get()?.version !==
        INDEX_VERSION
      ) {
        throw new Error("The SNOMED index must be rebuilt.");
      }
      database = connection;
    } catch (error) {
      connection.close();
      throw error;
    }
  }
  return database;
}

function children(id, offset = 0) {
  return db()
    .prepare(
      `
    SELECT DISTINCT ${columns} FROM relation r JOIN concept c ON c.id = r.source
    WHERE r.target = ? AND r.type = '${IS_A}' AND c.active = 1
    ORDER BY c.title COLLATE NOCASE, c.id LIMIT ? OFFSET ?
  `,
    )
    .all(id, PAGE_SIZE + 1, offset);
}

export function overview() {
  const release = db()
    .prepare("SELECT release, activeCount, definedCount FROM metadata")
    .get();
  const tags = db()
    .prepare("SELECT tag, count FROM tags ORDER BY tag COLLATE NOCASE")
    .all();
  const examples = EXAMPLES.map((id) =>
    db()
      .prepare(
        `SELECT ${columns} FROM concept c WHERE c.id = ? AND c.active = 1`,
      )
      .get(id),
  ).filter(Boolean);
  return {
    ...release,
    tags,
    examples,
    hierarchies: children(ROOT).slice(0, PAGE_SIZE),
  };
}

export function search({ query, tag, status, written, page }) {
  const restrictions = [];
  const values = [];
  if (status !== "all") {
    restrictions.push("c.active = ?");
    values.push(status === "inactive" ? 0 : 1);
  }
  if (tag) {
    restrictions.push("c.tag = ?");
    values.push(tag);
  }
  if (written) restrictions.push("c.written = 1");

  let matches = "";
  let matchColumns = "";
  let order = "c.title COLLATE NOCASE, c.id";
  if (/^\d+$/.test(query)) {
    restrictions.push("c.id = ?");
    values.push(query);
  } else if (query) {
    const words = query.match(/[\p{L}\p{N}\p{M}]+/gu);
    if (!words?.length) return { rows: [], more: false };
    matches = "JOIN search ON search.concept = c.id";
    restrictions.push("search MATCH ?");
    values.push(
      words
        .map((word) => `"${word}"${word.length > 1 ? "*" : ""}`)
        .join(" AND "),
    );
    matchColumns =
      ", min(CASE WHEN search.term = ? COLLATE NOCASE THEN 0 ELSE 1 END) AS exact, min(length(search.term)) AS matchLength";
    order = `exact, c.active DESC, (c.title = ? COLLATE NOCASE) DESC, matchLength, ${order}`;
    values.unshift(query);
    values.push(query);
  }
  const where = restrictions.length
    ? `WHERE ${restrictions.join(" AND ")}`
    : "";
  const offset = (page - 1) * PAGE_SIZE;
  const rows = db()
    .prepare(
      `
    SELECT ${columns}${matchColumns} FROM concept c ${matches} ${where}
    ${matches ? "GROUP BY c.id" : ""} ORDER BY ${order} LIMIT ? OFFSET ?
  `,
    )
    .all(...values, PAGE_SIZE + 1, offset);
  return { rows: rows.slice(0, PAGE_SIZE), more: rows.length > PAGE_SIZE };
}

export function conceptDetails(id, page) {
  const concept = db()
    .prepare(
      `
    SELECT ${columns}, c.effective, c.module, m.title AS moduleTitle, c.definitionStatus
    FROM concept c LEFT JOIN concept m ON m.id = c.module WHERE c.id = ?
  `,
    )
    .get(id);
  if (!concept) return null;

  const descriptions = db()
    .prepare(
      `
    SELECT d.id, d.term, d.type, d.active, gb.preferred AS gb, us.preferred AS us
    FROM description d
    LEFT JOIN dialect gb ON gb.description = d.id AND gb.region = 'GB'
    LEFT JOIN dialect us ON us.description = d.id AND us.region = 'US'
    WHERE d.concept = ? AND (d.active = 1 OR ? = 0)
    ORDER BY d.active DESC, gb.preferred DESC, us.preferred DESC, d.term COLLATE NOCASE, d.id
  `,
    )
    .all(id, concept.active);
  const links = db()
    .prepare(
      `
    SELECT r.target, r.concrete, r.groupNumber, r.type, t.title AS typeTitle,
      c.title AS targetTitle, c.tag AS targetTag
    FROM relation r
    LEFT JOIN concept t ON t.id = r.type LEFT JOIN concept c ON c.id = r.target
    WHERE r.source = ? ORDER BY r.groupNumber, t.title COLLATE NOCASE, c.title COLLATE NOCASE, r.target, r.concrete
  `,
    )
    .all(id);
  const maps = db()
    .prepare(
      `
    SELECT m.groupNumber, m.priority, m.rule, m.advice, m.target, c.title AS category
    FROM mapping m LEFT JOIN concept c ON c.id = m.category
    WHERE m.concept = ? ORDER BY m.groupNumber, m.priority
  `,
    )
    .all(id);
  const definitionStatus = {
    [PRIMITIVE]: "Primitive",
    [DEFINED]: "Sufficiently defined",
  };
  const childRows = children(id, (page - 1) * PAGE_SIZE);
  return {
    ...concept,
    definitionStatus:
      definitionStatus[concept.definitionStatus] ?? concept.definitionStatus,
    synonyms: descriptions.filter(({ type }) => type === SYNONYM),
    names: descriptions.filter(({ type }) => type === FSN),
    definitions: descriptions.filter(
      ({ type }) => type === "900000000000550004",
    ),
    parents: links.filter(({ type }) => type === IS_A),
    attributes: links.filter(({ type }) => type !== IS_A),
    children: childRows.slice(0, PAGE_SIZE),
    moreChildren: childRows.length > PAGE_SIZE,
    maps,
  };
}
