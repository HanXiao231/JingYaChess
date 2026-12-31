import { decodeFile, parseFile, limit } from "./pgn-import.mjs";
self.onmessage = async ({ data: { file, en } }) => {
  try {
    if (file.size > limit)
      throw Error(en ? "File exceeds 100 MiB" : "文件超过 100 MB");
    const raw = file.textContent ?? decodeFile(await file.arrayBuffer());
    const bytes = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(raw),
    );
    const digest = Array.from(new Uint8Array(bytes), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    const result = parseFile(
      raw,
      file.name,
      (percent, n) => self.postMessage({ percent, n }),
      en,
    );
    self.postMessage({ result: { ...result, digest } });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
