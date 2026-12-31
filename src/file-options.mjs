import { isEnglish } from "./language.mjs";
const t = (zh, en) => (isEnglish() ? en : zh);
const options = [
  ["drop", true, "启用文件拖拽导入", "Enable file drops"],
  ["overlay", true, "拖入时显示提示", "Show drop overlay"],
  ["focus", true, "自动切换到新棋谱", "Switch to imported tab"],
  [
    "split",
    true,
    "多盘 PGN 自动拆分为章节",
    "Split PGN into chapters automatically",
  ],
  ["duplicate", true, "重复导入提醒", "Warn about duplicates"],
  ["archive", false, "自动存入本地棋谱库", "Save imports to local library"],
  [
    "engine",
    false,
    "切换至导入棋谱时启动引擎",
    "Start analysis on opening an import",
  ],
];
export function fileOptions() {
  const obj = Object.fromEntries(options.map(([k, v]) => [k, v]));
  try {
    const saved = JSON.parse(localStorage.getItem("fileOptions201"));
    for (const k in obj) if (typeof saved?.[k] === "boolean") obj[k] = saved[k];
  } catch {}
  return obj;
}
export function fileSettings() {
  const box = document.createElement("details");
  box.id = "fileOptions201";
  const head = document.createElement("summary");
  head.textContent = t("棋谱与文件", "Games and files");
  box.append(head);
  const settings = fileOptions();
  for (const [k, , zh, en] of options) {
    const row = document.createElement("label"),
      input = document.createElement("input");
    row.className = "row";
    input.type = "checkbox";
    input.id = "import-" + k;
    input.checked = settings[k];
    input.onchange = () => {
      settings[k] = input.checked;
      localStorage.setItem("fileOptions201", JSON.stringify(settings));
    };
    row.append(t(zh, en), input);
    box.append(row);
  }
  const b = document.createElement("button"),
    note = document.createElement("p");
  b.type = "button";
  b.id = "associatePGN";
  b.textContent = t(
    "设置 Windows 的 .pgn 打开方式",
    "Set Windows .pgn association",
  );
  note.textContent = t(
    "注册当前版本后，请在 Windows 默认应用中搜索 .pgn 并选择静雅棋境。",
    "Register this version, then select JingYaChess for .pgn in Windows Default apps.",
  );
  b.onclick = async () => {
    try {
      await desk.associatePGN();
      note.textContent = t(
        "已注册。请在默认应用中选择静雅棋境。",
        "Registered. Select JingYaChess in Default apps.",
      );
    } catch (e) {
      note.textContent = e.message;
    }
  };
  box.append(b, note);
  document.getElementById("content").append(box);
}
