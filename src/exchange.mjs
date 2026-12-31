import { checkNotes } from "./arrange.mjs";
import { readOverrides } from "./arrange.mjs";
import { project } from "./share.cjs";
import * as puzzleCore from "./puzzle-core.mjs";
import { zipSync, strToU8 as bytes } from "fflate";
import { makeRecord, decode, position } from "./puzzle-core.mjs";
import { layout } from "./worksheet.mjs";
const safe = (x) => String(x).replace(/[\x00-\x1f]/g, " ");
const xml = (x) =>
  safe(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
function workbook(table) {
  const ns = "http://schemas.openxmlformats.org/",
    rel = ns + "officeDocument/2006/relationships",
    sheet = ns + "spreadsheetml/2006/main";
  const link = (type, path) =>
    bytes(
      '<Relationships xmlns="' +
        ns +
        'package/2006/relationships"><Relationship Id="rId1" Type="' +
        rel +
        "/" +
        type +
        '" Target="' +
        path +
        '"/></Relationships>',
    );
  const kind = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  return zipSync({
    "[Content_Types].xml": bytes(
      '<Types xmlns="' +
        ns +
        'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
        kind +
        'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' +
        kind +
        'worksheet+xml"/></Types>',
    ),
    "_rels/.rels": link("officeDocument", "xl/workbook.xml"),
    "xl/workbook.xml": bytes(
      '<workbook xmlns="' +
        sheet +
        '" xmlns:r="' +
        rel +
        '"><sheets><sheet name="Chess" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    "xl/_rels/workbook.xml.rels": link("worksheet", "worksheets/sheet1.xml"),
    "xl/worksheets/sheet1.xml": bytes(
      '<worksheet xmlns="' +
        sheet +
        '"><cols><col min="2" max="3" width="20" customWidth="1"/><col min="4" max="6" width="62" customWidth="1"/></cols><sheetData>' +
        table
          .map(
            (r, i) =>
              '<row r="' +
              (i + 1) +
              '">' +
              r
                .map(
                  (x, j) =>
                    '<c r="' +
                    String.fromCharCode(65 + j) +
                    (i + 1) +
                    '" t="inlineStr"><is><t>' +
                    xml(x) +
                    "</t></is></c>",
                )
                .join("") +
              "</row>",
          )
          .join("") +
        "</sheetData></worksheet>",
    ),
  });
}
export function exchange(format, rows, items, o, en, html) {
  if (format === "jyws") {
    if (!o.teacher) throw Error("仅教师卷 / Teacher only");
    const safeRows = rows.map((r) => {
      const value = project(r, puzzleCore, true);
      const { id, printLabel } = r;
      return {
        id,
        printLabel,
        fen: value.fen,
        answer: value.answer,
        side: value.side,
        category: value.questions
          ? "shared"
          : value.sourceId
            ? "lichess"
            : "shared",
        body: value.questions ? JSON.stringify(value) : null,
        meta: JSON.stringify(value.questions ? { tags: value.tags } : value),
      };
    });
    const options = o.notes ? { notes: checkNotes(o.notes) } : {};
    for (const k of "paper cols rows margin gap lines stack prompts width height breaks center light style side coords fields labelMode preferredLabelMode orientation title dark copies size landscape header footer grids blocks free snap numbering startNo showName showDate showClass signature turnFormat response card cardLines wordStyle".split(
      " ",
    ))
      if (Object.hasOwn(o, k))
        options[k] = ["grids", "blocks"].includes(k)
          ? readOverrides(k, o[k])
          : o[k];
    return bytes(
      JSON.stringify({ type: "JingYaSheet1", rows: safeRows, options }),
    );
  }
  const head = en
    ? ["No.", "Turn", "Theme", "FEN", "Question", "Answer"]
    : ["题号", "先走方", "题型", "FEN", "题干", "答案"];
  const table = [
    head.slice(0, o.teacher ? 6 : 5),
    ...items.map((x, i) => [
      i + 1,
      x.black ? (en ? "Black" : "黑方") : en ? "White" : "白方",
      x.label,
      rows[i].fen,
      x.prompts.join(" / "),
      ...(o.teacher ? [x.answers.join(" / ")] : []),
    ]),
  ];
  const out = (k) => {
    if (k === "xlsx") return workbook(table);
    if (k === "csv")
      return bytes(
        "\ufeff" +
          table
            .map((r) =>
              r
                .map(
                  (v) =>
                    '"' +
                    safe(v)
                      .replace(/^(?=\s*[=+@\-＝＋＠－])/, "'")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(","),
            )
            .join("\r\n"),
      );
    if (k === "fen") return bytes(rows.map((r) => r.fen).join("\r\n"));
    if (k === "txt")
      return bytes(table.map((r) => r.map(safe).join("\t")).join("\r\n"));
    if (k !== "pgn") throw Error("Format");
    return bytes(
      rows
        .map((r, i) => {
          const f = r.fen.split(" "),
            start = (Number(f[5]) || 1) * 2 + (f[1] === "b" ? 1 : 0);
          let ply = start,
            stack = [],
            line = "";
          for (const token of (items[i].answers?.[0] || "").match(
            /\(|\)|[^\s()]+/g,
          ) || []) {
            if (token === "(") {
              stack.push(ply);
              ply--;
              line += " (";
            } else if (token === ")") {
              ply = stack.pop();
              line += ")";
            } else {
              line +=
                " " + Math.floor(ply / 2) + (ply % 2 ? "... " : ". ") + token;
              ply++;
            }
          }
          return (
            '[Event "Exercise ' +
            (i + 1) +
            '"]\n[SetUp "1"]\n[FEN "' +
            r.fen +
            '"]\n[Result "*"]\n\n' +
            line.trim() +
            " *"
          );
        })
        .join("\n\n"),
    );
  };
  return format === "zip"
    ? zipSync(
        Object.fromEntries([
          ["sheet.html", bytes('<!doctype html><meta charset="utf-8">' + html)],
          ...["pgn", "fen", "txt", "csv", "xlsx"].map((k) => [
            "sheet." + k,
            out(k),
          ]),
        ]),
      )
    : out(format);
}
export function readSheet(text, defaults) {
  const { type, rows, options } = JSON.parse(text);
  if (
    type !== "JingYaSheet1" ||
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 200
  )
    throw Error("Invalid worksheet");
  const o = { ...defaults, teacher: false };
  for (const [key, v] of Object.entries(options)) {
    if (key === "notes") {
      o.notes = checkNotes(v);
      continue;
    }
    if (key === "grids" || key === "blocks") {
      o[key] = readOverrides(key, v);
      continue;
    }
    if (key === "breaks" && Array.isArray(v)) {
      o.breaks = v.filter(
        (x) => Number.isInteger(x) && x > 0 && x < rows.length,
      );
      continue;
    }
    if (
      key === "teacher" ||
      (!Object.hasOwn(defaults, key) && !["header", "footer"].includes(key))
    )
      continue;
    if (
      typeof v !== typeof (defaults[key] ?? 0) ||
      typeof v === "object" ||
      (typeof v === "string" &&
        (v.length > 256 || (key !== "title" && !/^[#\w.-]*$/.test(v)))) ||
      (typeof v === "number" && (!Number.isFinite(v) || Math.abs(v) > 2000))
    )
      throw Error("Invalid options");
    o[key] = v;
  }
  layout(rows.length, o);
  for (const r of rows) {
    if (
      !Number.isSafeInteger(r.id) ||
      typeof r.fen !== "string" ||
      !/^[\w /-]+$/.test(r.fen) ||
      r.fen.length > 128
    )
      throw Error("Invalid row");
    position(r.fen);
    if (r.body) {
      const item = makeRecord(JSON.parse(r.body));
      if (item.fen !== r.fen) throw Error("Invalid answer");
      r.body = JSON.stringify(item);
      r.answer = item.answer;
    }
    if (r.meta) JSON.parse(r.meta);
    if (!r.body && r.answer) {
      const p = position(r.fen);
      for (const token of r.answer.trim().split(/\s+/))
        p.play(decode(p, token).move);
    }
    if (
      typeof r.answer !== "string" ||
      (r.printLabel != null && typeof r.printLabel !== "string")
    )
      throw Error("Invalid row");
  }
  return { rows, options: o };
}

export function cleanTemplate(options, defaults) {
  const out = {};
  for (const key of [...Object.keys(defaults), "header", "footer"]) {
    if (
      [
        "notes",
        "teacher",
        "card",
        "title",
        "blocks",
        "grids",
        "breaks",
      ].includes(key) ||
      !Object.hasOwn(options, key)
    )
      continue;
    const v = options[key];
    if (
      typeof v !== typeof (defaults[key] ?? 0) ||
      typeof v === "object" ||
      (typeof v === "string" && !/^[#a-zA-Z0-9_.-]{0,40}$/.test(v)) ||
      (typeof v === "number" && (!Number.isFinite(v) || Math.abs(v) > 2000))
    )
      throw Error("Invalid template");
    out[key] = v;
  }
  for (const k of ["blocks", "grids"]) {
    out[k] = readOverrides(k, options[k] || []).map((b) => {
      if (!b) return null;
      const { instruction, heading, ...style } = b;
      return style;
    });
  }
  out.breaks = (options.breaks || [])
    .filter((i) => Number.isInteger(i) && i > 0 && i < 200)
    .slice(0, 200);
  layout(1, { ...defaults, ...out });
  return out;
}
