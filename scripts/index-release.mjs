import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { FSN, SYNONYM, PREFERRED, GB, US, INDEX_VERSION } from "../src/lib/release.mjs";

const output = resolve(".snomed", "release.sqlite");
const root = resolve(process.argv[2] ?? process.env.SNOMED_RF2_ROOT ?? "..");
const { effectiveTime } = JSON.parse(await readFile(join(root, "release_package_information.json"), "utf8"));
if (!/^\d{8}$/.test(effectiveTime)) throw new Error("Invalid RF2 release date.");
const release = effectiveTime.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");

function isCurrent() {
  let db;
  try {
    db = new DatabaseSync(output, { readOnly: true });
    const metadata = db.prepare("SELECT release, version FROM metadata").get();
    return metadata?.release === release && metadata.version === INDEX_VERSION;
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

async function load(db, path, prefix, header, insert, transform = (row) => row) {
  const filename = `${prefix}_INT_${effectiveTime}.txt`;
  const input = createReadStream(join(root, "Snapshot", path, filename), { encoding: "utf8" });
  const lines = createInterface({ input, crlfDelay: Infinity });
  const statement = db.prepare(insert);
  const columns = header.split(" ");
  let lineNumber = 0;
  db.exec("BEGIN");
  try {
    for await (const line of lines) {
      lineNumber++;
      if (lineNumber === 1) {
        if (line.replace(/^\uFEFF/, "") !== columns.join("\t")) throw new Error("Unexpected header");
        continue;
      }
      const fields = line.split("\t");
      if (fields.length !== columns.length || !/^[01]$/.test(fields[2])) throw new Error("Invalid RF2 row");
      const row = transform(fields);
      if (row) statement.run(...row);
    }
    if (!lineNumber) throw new Error("Missing header");
    db.exec("COMMIT");
    console.log(`Indexed ${filename}`);
  } catch (error) {
    db.exec("ROLLBACK");
    throw new Error(`${filename} at line ${lineNumber || 1}: ${error.message}`, { cause: error });
  } finally {
    lines.close();
    input.destroy();
  }
}

async function build(db) {
  db.exec(`
    PRAGMA cache_size = -100000;
    PRAGMA temp_store = FILE;
    CREATE TABLE metadata (release TEXT, version INTEGER, activeCount INTEGER, definedCount INTEGER);
    CREATE TABLE concept (
      id TEXT PRIMARY KEY, effective TEXT, active INTEGER, module TEXT, definitionStatus TEXT,
      title TEXT, fsn TEXT, tag TEXT, written INTEGER DEFAULT 0
    ) WITHOUT ROWID;
    CREATE TABLE description (id TEXT PRIMARY KEY, concept TEXT, active INTEGER, type TEXT, term TEXT) WITHOUT ROWID;
    CREATE TABLE dialect (description TEXT, region TEXT, preferred INTEGER, PRIMARY KEY (description, region)) WITHOUT ROWID;
    CREATE TABLE relation (source TEXT, target TEXT, concrete TEXT, groupNumber INTEGER, type TEXT);
    CREATE TABLE mapping (concept TEXT, groupNumber INTEGER, priority INTEGER, rule TEXT, advice TEXT, target TEXT, category TEXT);
  `);
  await load(db, "Terminology", "sct2_Concept_Snapshot", "id effectiveTime active moduleId definitionStatusId",
    "INSERT INTO concept (id, effective, active, module, definitionStatus) VALUES (?, ?, ?, ?, ?)",
    ([id, date, active, module, status]) => [id, date, Number(active), module, status]);

  const descriptionHeader = "id effectiveTime active moduleId conceptId languageCode typeId term caseSignificanceId";
  const descriptionRow = ([id, , active, , concept, language, type, term]) =>
    language === "en" ? [id, concept, Number(active), type, term] : null;
  for (const file of ["sct2_Description_Snapshot-en", "sct2_TextDefinition_Snapshot-en"]) {
    await load(db, "Terminology", file, descriptionHeader, "INSERT INTO description VALUES (?, ?, ?, ?, ?)", descriptionRow);
  }
  await load(db, join("Refset", "Language"), "der2_cRefset_LanguageSnapshot-en",
    "id effectiveTime active moduleId refsetId referencedComponentId acceptabilityId",
    "INSERT INTO dialect VALUES (?, ?, ?)", ([, , active, , refset, id, acceptability]) =>
      active === "1" && (refset === GB || refset === US)
        ? [id, refset === GB ? "GB" : "US", Number(acceptability === PREFERRED)]
        : null);
  for (const [file, target] of [["sct2_Relationship_Snapshot", "destinationId"], ["sct2_RelationshipConcreteValues_Snapshot", "value"]]) {
    await load(db, "Terminology", file,
      `id effectiveTime active moduleId sourceId ${target} relationshipGroup typeId characteristicTypeId modifierId`,
      "INSERT INTO relation VALUES (?, ?, ?, ?, ?)",
      ([, , active, , source, value, group, type, characteristic]) =>
        active === "1" && characteristic === "900000000000011006"
          ? [source, target === "destinationId" ? value : null, target === "value" ? value : null, Number(group), type]
          : null);
  }
  await load(db, join("Refset", "Map"), "der2_iisssccRefset_ExtendedMapSnapshot",
    "id effectiveTime active moduleId refsetId referencedComponentId mapGroup mapPriority mapRule mapAdvice mapTarget correlationId mapCategoryId",
    "INSERT INTO mapping VALUES (?, ?, ?, ?, ?, ?, ?)",
    ([, , active, , refset, concept, group, priority, rule, advice, target, , category]) =>
      active === "1" && refset === "447562003" ? [concept, Number(group), Number(priority), rule, advice, target, category] : null);

  console.log("Building search and hierarchy indexes...");
  db.exec(`
    BEGIN;
    CREATE INDEX description_concept ON description (concept, type, active DESC);
    CREATE INDEX relation_source ON relation (source, type, groupNumber);
    CREATE INDEX relation_target ON relation (target, type, source);
    CREATE INDEX mapping_concept ON mapping (concept, groupNumber, priority);
    UPDATE concept AS c SET fsn = (
      SELECT d.term FROM description d LEFT JOIN dialect l ON l.description = d.id AND l.region = 'GB'
      WHERE d.concept = c.id AND d.type = '${FSN}'
      ORDER BY d.active DESC, coalesce(l.preferred, 0) DESC, d.id LIMIT 1
    ), written = EXISTS (
      SELECT 1 FROM description d WHERE d.concept = c.id AND d.type = '900000000000550004' AND d.active = 1
    );
    UPDATE concept AS c SET title = coalesce((
      SELECT d.term FROM description d LEFT JOIN dialect l ON l.description = d.id AND l.region = 'GB'
      WHERE d.concept = c.id AND d.type = '${SYNONYM}' AND (l.preferred = 1 OR c.active = 0)
      ORDER BY d.active DESC, coalesce(l.preferred, 0) DESC, length(d.term), d.id LIMIT 1
    ), fsn, id);
    CREATE VIRTUAL TABLE search USING fts5(term, concept UNINDEXED, tokenize='unicode61 remove_diacritics 2', prefix='2 3');
    INSERT INTO search SELECT DISTINCT d.term, d.concept FROM description d JOIN concept c ON c.id = d.concept
      WHERE d.type IN ('${FSN}', '${SYNONYM}') AND (d.active = 1 OR c.active = 0);
    COMMIT;
  `);
  const setTag = db.prepare("UPDATE concept SET tag = ? WHERE id = ?");
  db.exec("BEGIN");
  for (const { id, fsn } of db.prepare("SELECT id, fsn FROM concept WHERE fsn IS NOT NULL").iterate()) {
    const tag = fsn.match(/\(([^()]+)\)$/)?.[1];
    if (tag) setTag.run(tag, id);
  }
  db.exec(`
    CREATE INDEX concept_browse ON concept (active, title COLLATE NOCASE, id);
    CREATE INDEX concept_tag ON concept (active, tag, title COLLATE NOCASE, id);
    CREATE INDEX concept_written ON concept (active, title COLLATE NOCASE, id) WHERE written = 1;
    CREATE TABLE tags AS SELECT tag, count(*) AS count FROM concept WHERE active = 1 AND tag IS NOT NULL GROUP BY tag;
    COMMIT;
    ANALYZE;
  `);
  db.prepare("INSERT INTO metadata SELECT ?, ?, count(*), sum(written) FROM concept WHERE active = 1")
    .run(release, INDEX_VERSION);
}

if (isCurrent()) {
  console.log(`SNOMED CT ${release} index is ready.`);
} else {
  await mkdir(resolve(".snomed"), { recursive: true });
  const temporary = `${output}.${process.pid}.tmp`;
  try {
    const db = new DatabaseSync(temporary);
    try {
      await build(db);
    } finally {
      db.close();
    }
    await rename(temporary, output);
    console.log(`SNOMED CT ${release} index is ready.`);
  } finally {
    await rm(temporary, { force: true });
  }
}
