// Use an isolated, script-free print window. The main lesson never enters the document.
const { BrowserWindow, dialog, app } = require("electron");
const fs = require("node:fs/promises"),
  path = require("node:path");
module.exports = (ipc) =>
  ipc.handle(
    "save-sheet",
    async (event, { html, format, teacher, bytes, handout }) => {
      if (
        ![
          "pdf",
          "print",
          "jytemplate",
          "html",
          "docx",
          "svg",
          "png",
          "jpg",
          "csv",
          "xlsx",
          "txt",
          "fen",
          "pgn",
          "jyws",
          "zip",
        ].includes(format) ||
        typeof html !== "string" ||
        html.length > 64e6
      )
        throw Error("Invalid document");
      const { canceled, filePath } =
        format === "print"
          ? {}
          : await dialog.showSaveDialog(
              BrowserWindow.fromWebContents(event.sender),
              {
                defaultPath:
                  (teacher && handout
                    ? "Teaching-Handout"
                    : teacher
                      ? "Teacher-Key"
                      : "Student-Worksheet") +
                  "." +
                  format,
                filters: [{ name: format.toUpperCase(), extensions: [format] }],
              },
            );
      if (canceled || !filePath) return false;
      if (
        format !== "print" &&
        path.extname(filePath).toLowerCase() !== "." + format
      )
        throw Error("Invalid file extension");
      const content =
        "<!doctype html><meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none';style-src 'unsafe-inline';base-uri 'none';form-action 'none'\">" +
        html;
      let out = content;
      if (
        [
          "jytemplate",
          "csv",
          "xlsx",
          "txt",
          "fen",
          "pgn",
          "jyws",
          "zip",
        ].includes(format)
      ) {
        if (
          !(bytes instanceof Uint8Array) ||
          bytes.length > 64e6 ||
          (format === "jyws" && !teacher)
        )
          throw Error("Invalid data");
        out = bytes;
      }
      if (["svg", "png", "jpg"].includes(format)) {
        if (!(bytes instanceof Uint8Array) || bytes.length > 64e6)
          throw Error("Invalid image");
        out = bytes;
      }
      if (format === "docx") {
        if (
          !(bytes instanceof Uint8Array) ||
          bytes.length > 160e6 ||
          bytes[0] !== 80 ||
          bytes[1] !== 75
        )
          throw Error("Invalid Word document");
        out = bytes;
      }
      if (format === "pdf" || format === "print") {
        const dir = await fs.mkdtemp(
          path.join(app.getPath("temp"), "jy-paper-"),
        );
        const file = path.join(dir, "sheet.html");
        let win;
        try {
          await fs.writeFile(file, content);
          win = new BrowserWindow({
            show: false,
            webPreferences: {
              sandbox: true,
              javascript: false,
              contextIsolation: true,
              nodeIntegration: false,
            },
          });
          win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
          win.webContents.on("will-navigate", (e) => e.preventDefault());
          await win.loadFile(file);
          if (format === "print") {
            return await new Promise((resolve, reject) =>
              win.webContents.print(
                {
                  silent: false,
                  printBackground: true,
                  usePrinterDefaultPageSize: false,
                  margins: { marginType: "none" },
                },
                (ok, message) =>
                  ok
                    ? resolve(true)
                    : /cancel/i.test(message)
                      ? resolve(false)
                      : reject(Error(message)),
              ),
            );
          }
          out = await win.webContents.printToPDF({
            printBackground: true,
            preferCSSPageSize: true,
            margins: { top: 0, left: 0, right: 0, bottom: 0 },
          });
        } finally {
          win?.destroy();
          await fs.rm(file, { force: true });
          await fs.rmdir(dir);
        }
      }
      await fs.writeFile(filePath, out, { flag: "wx" });
      return true;
    },
  );
