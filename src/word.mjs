import { parseBoardFen } from "chessops/fen";
// Native Word tables, editable captions and shared high-resolution PNG parts.
import { zipSync, strToU8 } from "fflate";
import { diagram } from "./worksheet.mjs";
const escape = (s) =>
  String(s)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const tw = (mm) => Math.round((mm * 1440) / 25.4);
const rel =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const drawing = "http://schemas.openxmlformats.org/drawingml/2006/";
const pkg = "http://schemas.openxmlformats.org/package/2006/relationships";
async function raster(item, o, mm, draw = diagram) {
  const n = Math.max(540, Math.min(2200, Math.ceil((mm * 300) / 25.4)));
  const svg = draw(item, o).replace(
    "<svg ",
    '<svg width="' + n + '" height="' + n + '" ',
  );
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, n, n);
  ctx.drawImage(img, 0, 0, n, n);
  return new Uint8Array(
    await (await new Promise((resolve) => c.toBlob(resolve))).arrayBuffer(),
  );
}
function para(text, size = 18, mm = 4.5, bold = false, raw = false) {
  return (
    '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="' +
    (raw ? 240 : tw(mm)) +
    '" w:lineRule="' +
    (raw ? "auto" : "exact") +
    '"/><w:jc w:val="center"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Microsoft YaHei"/><w:color w:val="233F40"/><w:sz w:val="' +
    size +
    '"/>' +
    (bold ? "<w:b/>" : "") +
    "</w:rPr>" +
    (raw ? text : '<w:t xml:space="preserve">' + escape(text) + "</w:t>") +
    "</w:r></w:p>"
  );
}
function picture(id, seq, mm, height = mm) {
  const extent =
    'cx="' +
    Math.round(mm * 36000) +
    '" cy="' +
    Math.round(height * 36000) +
    '"';
  return para(
    '<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ' +
      extent +
      '/><wp:docPr id="' +
      seq +
      '" name="Board ' +
      seq +
      '"/><a:graphic><a:graphicData uri="' +
      drawing +
      'picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="' +
      seq +
      '" name="Board"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId' +
      id +
      '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ' +
      extent +
      '/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>',
    2,
    mm + 1,
    false,
    true,
  );
}
export function fixedWord(pages, l) {
  const files = {},
    images = [];
  const scale = Math.min((l.width - 4) / l.width, (l.height - 7) / l.height);
  const parts = pages.map((data, i) => {
    files["word/media/" + i + ".png"] = data;
    images.push(
      '<Relationship Id="rId' +
        i +
        '" Type="' +
        rel +
        '/image" Target="media/' +
        i +
        '.png"/>',
    );
    return picture(i, i + 1, l.width * scale, l.height * scale);
  });
  return pack(files, images, parts, l);
}
export function editableBoard(item, orientation, mm, opts) {
  const board = parseBoardFen(item.board).unwrap();
  const flip =
    orientation === "black" || (orientation==="original"&&item.flipped) || (orientation === "solver" && item.black);
  const roles = ["king", "queen", "rook", "bishop", "knight", "pawn"];
  const unit = tw(mm / 8);
  let xml =
    '<w:tbl><w:tblPr><w:tblW w:w="' +
    unit * 8 +
    '" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblCellMar>' +
    ["top", "bottom", "left", "right"]
      .map((k) => "<w:" + k + ' w:w="0" w:type="dxa"/>')
      .join("") +
    "</w:tblCellMar></w:tblPr><w:tblGrid>" +
    ('<w:gridCol w:w="' + unit + '"/>').repeat(8) +
    "</w:tblGrid>";
  for (let r = 0; r < 8; r++) {
    xml +=
      '<w:tr><w:trPr><w:trHeight w:val="' +
      unit +
      '" w:hRule="exact"/></w:trPr>';
    for (let c = 0; c < 8; c++) {
      const i = 56 - r * 8 + c,
        pc = board.get(flip ? 63 - i : i),
        symbol = pc
          ? String.fromCodePoint(
              9812 + roles.indexOf(pc.role) + (pc.color === "black" ? 6 : 0),
            )
          : " ";
      const color = (r + c) % 2 ? opts.dark : opts.light;
      if (!/^#[a-f0-9]{6}$/i.test(color)) throw Error("Invalid square color");
      xml +=
        '<w:tc><w:tcPr><w:tcW w:w="' +
        unit +
        '" w:type="dxa"/><w:shd w:fill="' +
        color.slice(1) +
        '"/><w:vAlign w:val="center"/></w:tcPr>' +
        para(symbol, Math.floor(unit * 0.074), mm / 8)
          .replaceAll("Arial", "Segoe UI Symbol")
          .replaceAll("Microsoft YaHei", "Segoe UI Symbol") +
        "</w:tc>";
    }
    xml += "</w:tr>";
  }
  return xml + "</w:tbl>" + para("", 2, 0.4);
}
export async function word(items, o, l, labels) {
  const files = {},
    images = [],
    pageParts = [];
  const mm = (i) => l.placements[i].size * (o.coords ? 546 / 512 : 1);
  for (const [i, item] of items.entries()) {
    if (o.card || ["symbols", "text"].includes(o.wordStyle)) continue;
    files["word/media/" + i + ".png"] = await raster(
      item,
      { ...o, orientation: l.placements[i].orientation },
      mm(i),
    );
    images.push(
      '<Relationship Id="rId' +
        i +
        '" Type="' +
        rel +
        '/image" Target="media/' +
        i +
        '.png"/>',
    );
  }
  const nx = l.cutX ? 2 : 1,
    ny = l.cutY ? 2 : 1;
  let seq = 0;
  for (const [page, copies] of l.pages.entries()) {
    const grid = l.settings[page],
      cols = grid.cols * nx,
      cw = (l.width - 2) / cols;
    let table =
      '<w:tbl><w:tblPr><w:tblW w:w="' +
      tw(l.width - 2) +
      '" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblCellMar>' +
      ["top", "bottom", "left", "right"]
        .map((k) => "<w:" + k + ' w:w="0" w:type="dxa"/>')
        .join("") +
      "</w:tblCellMar></w:tblPr><w:tblGrid>" +
      ('<w:gridCol w:w="' + tw(cw) + '"/>').repeat(cols) +
      "</w:tblGrid>";
    for (let y = 0; y < ny; y++) {
      const tr = (h) =>
        '<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="' +
        tw(h) +
        '" w:hRule="exact"/></w:trPr>';
      function cell(x, span, content, bottom = false) {
        const border = (k) =>
          "<w:" + k + ' w:val="dashed" w:sz="5" w:color="879590"/>';
        return (
          '<w:tc><w:tcPr><w:tcW w:type="dxa" w:w="' +
          tw(cw * span) +
          '"/><w:gridSpan w:val="' +
          span +
          '"/><w:tcBorders>' +
          (x === grid.cols && nx === 2 ? border("left") : "") +
          (bottom && y === 0 && ny === 2 ? border("bottom") : "") +
          '</w:tcBorders><w:vAlign w:val="center"/></w:tcPr>' +
          content +
          "</w:tc>"
        );
      }
      const head = l.header + l.margin - 1;
      table += tr(head);
      for (let x = 0; x < nx; x++)
        table += cell(
          x * grid.cols,
          grid.cols,
          para(
            (o.grids?.[page]?.heading || o.title) + (o.card ? o.cardTitle : ""),
            28,
            7,
            true,
          ) + para(labels.fields, 18, 5),
        );
      table += "</w:tr>";
      const h = (l.height / ny - head - l.footer - 3 / ny) / grid.rows;
      for (let r = 0; r < grid.rows; r++) {
        table += tr(h);
        for (let x = 0; x < cols; x++) {
          const slot =
            copies[y * nx + Math.floor(x / grid.cols)].cells[
              r * grid.cols + (x % grid.cols)
            ];
          let content = "<w:p/>";
          if (slot) {
            const i = slot.index,
              label = labels.cells[i];
            content =
              para(label.title, 18, 5, true) +
              (label.prompt ? para(label.prompt, 16, 4) : "") +
              (o.card || o.wordStyle === "text"
                ? ""
                : o.wordStyle === "symbols"
                  ? editableBoard(items[i], slot.orientation, slot.size, o)
                  : picture(i, ++seq, mm(i)));
            content += o.teacher
              ? para(label.answer, 16, 4)
              : label.blanks
                  .map((v) =>
                    para(v || "_".repeat(Math.floor((cw - 10) / 1.8)), 17, 5),
                  )
                  .join("");
          }
          table += cell(x, 1, content, r === grid.rows - 1 && !l.footer);
        }
        table += "</w:tr>";
      }
      if (l.footer) {
        table += tr(l.footer);
        for (let x = 0; x < nx; x++)
          table += cell(
            x * grid.cols,
            grid.cols,
            para(page + 1 + " / " + l.pages.length, 14, 4),
            true,
          );
        table += "</w:tr>";
      }
    }
    pageParts.push(table + "</w:tbl>");
  }
  return pack(files, images, pageParts, l);
}
function pack(files, images, pageParts, l) {
  const gap = para('<w:br w:type="page"/>', 2, 0.5, false, true);
  const section =
    '<w:sectPr><w:pgSz w:w="' +
    tw(l.width) +
    '" w:h="' +
    tw(l.height) +
    '" w:orient="' +
    (l.width > l.height ? "landscape" : "portrait") +
    '"/><w:pgMar w:top="56" w:right="56" w:bottom="56" w:left="56" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>';
  files["word/document.xml"] = strToU8(
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="' +
      rel +
      '" xmlns:wp="' +
      drawing +
      'wordprocessingDrawing" xmlns:a="' +
      drawing +
      'main" xmlns:pic="' +
      drawing +
      'picture"><w:body>' +
      pageParts.join(gap) +
      para("", 2, 0.5) +
      (l.handout ? section.replaceAll('="56"', '="680"') : section) +
      "</w:body></w:document>",
  );
  files["word/_rels/document.xml.rels"] = strToU8(
    '<Relationships xmlns="' +
      pkg +
      '">' +
      images.join("") +
      "</Relationships>",
  );
  files["_rels/.rels"] = strToU8(
    '<Relationships xmlns="' +
      pkg +
      '"><Relationship Id="rId1" Type="' +
      rel +
      '/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  files["[Content_Types].xml"] = strToU8(
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  return zipSync(files, { level: 1 });
}

export async function handoutWord(blocks, opts, draw, progress) {
  const files = {},
    images = [],
    pages = [];
  let body = "",
    count = 0;
  const text = (s, size, bold = false) =>
    String(s)
      .split(/\r?\n/)
      .map((v) => para(v, size, size * 0.23, bold))
      .join("");
  for (const block of blocks) {
    if (block.kind === "break") {
      pages.push(body);
      body = "";
      continue;
    }
    if (block.kind !== "figures") {
      const heading = ["heading", "title"].includes(block.kind);
      body += text(
        block.text,
        block.kind === "title" ? 32 : heading ? 26 : 20,
        heading || block.kind === "moves",
      );
      continue;
    }
    const width = 180 / block.columns,
      mm = Math.min(width - 7, 105);
    body +=
      '<w:tbl><w:tblPr><w:tblW w:w="' +
      tw(180) +
      '" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' +
      ('<w:gridCol w:w="' + tw(width) + '"/>').repeat(block.columns) +
      "</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>";
    for (let c = 0; c < block.columns; c++) {
      const card = block.cards[c];
      body +=
        '<w:tc><w:tcPr><w:tcW w:w="' + tw(width) + '" w:type="dxa"/></w:tcPr>';
      if (card) {
        const id = count++;
        progress(count);
        files["word/media/" + id + ".png"] = await raster(card, opts, mm, draw);
        images.push(
          '<Relationship Id="rId' +
            id +
            '" Type="' +
            rel +
            '/image" Target="media/' +
            id +
            '.png"/>',
        );
        body +=
          picture(id, count, mm) +
          text(card.title, 18, true) +
          (card.note ? text(card.note, 18) : "");
      } else body += "<w:p/>";
      body += "</w:tc>";
    }
    body += "</w:tr></w:tbl>" + para("", 2, 1);
  }
  pages.push(body);
  return pack(files, images, pages, { width: 210, height: 297, handout: true });
}
