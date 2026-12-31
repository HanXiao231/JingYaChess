import { mainLine } from "./puzzle-core.mjs";
export const modes = {
  talk: ["课堂讲解", "Explain", "教师手动揭晓与推演", "Step through answers"],
  quiz: [
    "课堂答题",
    "Class quiz",
    "保留学生走法，教师控盘",
    "Teacher-led solving",
  ],
  free: [
    "自由训练",
    "Free play",
    "按原顺序，随时结束",
    "Work at your own pace",
  ],
  theme: ["专项训练", "Theme", "集中练习一种战术", "Focus on one motif"],
  level: [
    "难度训练",
    "Difficulty",
    "按题目难度抽题",
    "Choose a difficulty band",
  ],
  timed: [
    "限时训练",
    "Timed",
    "在规定时间内完成一轮",
    "Practice against a clock",
  ],
  streak: ["连胜训练", "Streak", "首次失误结束本轮", "Stop at the first miss"],
  rush: [
    "战术冲刺",
    "Puzzle rush",
    "默认 3 分钟，错 3 题结束",
    "3 minutes, 3 mistakes",
  ],
  custom: [
    "自定义训练",
    "Custom",
    "组合题型、时间和容错",
    "Combine rules and filters",
  ],
};
export const levels = {
  any: {},
  easy: { max: 1199 },
  medium: { min: 1200, max: 1699 },
  hard: { min: 1700 },
};
export function rules(mode, options) {
  const custom = mode === "custom",
    rush = mode === "rush";
  const bound = (n, min, max) =>
    Math.min(max, Math.max(min, Math.trunc(Number(n) || 0)));
  return {
    mode,
    form: custom ? options.form || "move" : "move",
    limit: bound(options.limit, 1, 200),
    seconds:
      mode === "timed" || rush || (custom && options.clock)
        ? bound(options.seconds, 1, 7200)
        : 0,
    errors:
      mode === "streak"
        ? 1
        : rush || custom
          ? bound(options.errors, 0, 200)
          : 0,
    increasing: (rush || custom) && options.increasing,
    auto: rush || mode === "timed" || mode === "streak" || options.auto,
    log: options.log,
    sound: options.sound,
    animate: options.animate,
    first: options.first,
    manual: options.manual,
    volume: options.volume,
  };
}
export function makeRound(rows, config, now) {
  const queue = rows.slice();
  if (config.increasing) {
    const rating = (r) => Number(JSON.parse(r.meta || "{}").rating) || 0;
    queue.sort((a, b) => rating(a) - rating(b));
  }
  return {
    queue,
    config,
    deadline: config.seconds ? now + 1000 * config.seconds : null,
    index: 0,
    correct: 0,
    missed: 0,
    streak: 0,
    longest: 0,
    history: [],
    end: null,
  };
}
export function remaining(round, now) {
  return round.deadline === null
    ? null
    : Math.max(0, Math.ceil((round.deadline - now) / 1000));
}
export function record(round, ok, now, line = []) {
  if (round.end) return;
  if (remaining(round, now) === 0) {
    round.end = "timeout";
    return;
  }
  const row = round.queue[round.index++];
  if (ok) {
    round.correct++;
    round.streak++;
    round.longest = Math.max(round.longest, round.streak);
  } else {
    round.missed++;
    round.streak = 0;
  }
  if (round.config.log) round.history.push({ row, ok, line });
  if (round.config.errors && round.missed >= round.config.errors)
    round.end = "errors";
  else if (round.index >= round.queue.length) round.end = "complete";
}

export function expandQuestions(rows) {
  return rows.flatMap((r) => {
    const doc = JSON.parse(r.body || "{}");
    if (!(doc.questions?.length > 1)) return [r];
    return doc.questions.map((q, i) => ({
      ...r,
      part: i + 1,
      body: JSON.stringify({ ...doc, questions: [q] }),
      answer: mainLine(q.root),
    }));
  });
}

// Follow the main attacking choice and split at each recorded defense.
export function defenseDrills(rows) {
  const drills = [];
  function add(row) {
    if (drills.length >= 200)
      throw Error(
        "超过200个练习，请减少题量 / Select fewer puzzles (max 200 drills)",
      );
    drills.push(row);
  }
  for (const r of rows) {
    const doc = JSON.parse(r.body || "{}"),
      q = doc.questions?.[0];
    if (!q?.root?.children.length) {
      add(r);
      continue;
    }
    function walk(node, depth, route) {
      const choices = node.children.filter((x) => x.correct !== false);
      if (!choices.length) {
        if (!route.length) {
          add(r);
          return;
        }
        let child;
        for (const m of route.slice().reverse())
          child = { ...m, children: child ? [child] : [] };
        const root = { children: [child] };
        add({
          ...r,
          drill: true,
          body: JSON.stringify({
            ...doc,
            questions: [{ ...q, mode: "strict", root }],
          }),
          answer: mainLine(root),
        });
        return;
      }
      for (const m of depth % 2 ? choices : choices.slice(0, 1))
        walk(m, depth + 1, [...route, m]);
    }
    walk(q.root, 0, []);
  }
  return drills;
}
