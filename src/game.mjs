import { pack, unpack } from "./lesson.mjs";
import {
  Chess,
  castlingSide,
  isImpossibleCheck,
  isStandardMaterial,
} from "chessops/chess";
import { parseFen, makeFen, INITIAL_FEN, makePiece } from "chessops/fen";
import { makeSan, parseSan } from "chessops/san";
import { kingCastlesTo, rookCastlesTo, makeSquare } from "chessops/util";
import { defaultHeaders, makePgn, parsePgn, parseVariant } from "chessops/pgn";

export { parseFen, makeFen, INITIAL_FEN, makePiece, makeSquare };

export function validate(setup) {
  const res = Chess.fromSetup(setup);
  if (res.isErr) {
    const errors = {
      ERR_EMPTY: "空棋盘",
      ERR_KINGS: "双方各需要一个王",
      ERR_OPPOSITE_CHECK: "非行棋方正在被将军",
      ERR_PAWNS_ON_BACKRANK: "兵不能停在底线",
    };
    return { reason: errors[res.error.message] || "请检查棋子位置和行棋方" };
  }
  const pos = res.value;
  if (!isStandardMaterial(pos) || isImpossibleCheck(pos))
    return { reason: "子力或将军状态不符合规则" };
  if (pos.epSquare !== setup.epSquare)
    return { reason: "过路兵目标格与局面不符" };
  for (const sq of setup.castlingRights) {
    if (
      ![0, 7, 56, 63].includes(sq) ||
      pos.board.kingOf(sq < 8 ? "white" : "black") !== (sq < 8 ? 4 : 60)
    )
      return { reason: "标准易位需要王和车在原始位置" };
  }
  if (!pos.castles.castlingRights.equals(setup.castlingRights))
    return { reason: "易位权与王或车的位置不符" };
  return { pos };
}
export function readFen(text) {
  const res = parseFen(text.trim());
  if (
    res.isErr ||
    res.value.pockets ||
    res.value.remainingChecks ||
    res.value.board.promoted.nonEmpty()
  )
    throw Error("请检查 FEN 的棋盘、行棋方、易位权和回合数");
  return res.value;
}
export function fen(pos) {
  return makeFen({ ...pos.toSetup(), epSquare: pos.epSquare });
}
export function status(n) {
  const p = n.pos;
  if (n.claimed) return { end: "已申请和棋", result: "1/2-1/2" };
  if (p.isCheckmate())
    return {
      end: p.turn === "white" ? "黑方将死获胜" : "白方将死获胜",
      result: p.turn === "white" ? "0-1" : "1-0",
    };
  if (p.isStalemate()) return { end: "逼和", result: "1/2-1/2" };
  if (p.isInsufficientMaterial())
    return { end: "子力不足 · 和棋", result: "1/2-1/2" };
  if (p.halfmoves >= 150 || n.repeat >= 5)
    return {
      end: (n.repeat >= 5 ? "五次重复" : "75 回合规则") + " · 和棋",
      result: "1/2-1/2",
    };
  return {
    claim: n.repeat >= 3 ? "三次重复" : p.halfmoves >= 100 ? "50 回合规则" : "",
    check: p.isCheck(),
  };
}

function node(pos, parent = null, move = null, data = {}) {
  const key = makeFen(pos.toSetup(), { epd: true });
  let repeat = 1,
    a = parent;
  for (let i = 0; a && i < pos.halfmoves; i++, a = a.parent)
    if (a.key === key) repeat++;
  return {
    pos,
    key,
    repeat,
    parent,
    move,
    data,
    children: [],
    depth: parent ? parent.depth + 1 : 0,
  };
}
function add(n, m, data = {}) {
  if (!m || !n.pos.isLegal(m)) throw Error("非法走法 " + (data.san || ""));
  const p = n.pos.clone(),
    san = makeSan(p, m),
    side = castlingSide(p, m);
  const move = { ...m };
  if (side) {
    move.to = kingCastlesTo(p.turn, side);
    move.rook = [
      (p.turn === "white" ? 0 : 56) + (side === "h" ? 7 : 0),
      rookCastlesTo(p.turn, side),
    ];
  }
  p.play(m);
  const child = node(p, n, move, { ...data, san });
  n.children.push(child);
  return child;
}
export function destinations(p, from) {
  const ds = [];
  for (const to of p.dests(from)) {
    const side = castlingSide(p, { from, to });
    ds.push(side ? kingCastlesTo(p.turn, side) : to);
  }
  return ds;
}
export class Study {
  constructor(pos = Chess.default(), headers = defaultHeaders(), comments) {
    this.root = this.at = node(pos);
    this.headers = headers;
    if (status(this.root).end)
      this.headers.set("Result", status(this.root).result);
    this.comments = comments;
    this.dirty = false;
  }
  get name() {
    const h = this.headers.get("Event");
    return h && h !== "?" ? h : "未命名棋局";
  }
  go(n) {
    if (!n) return;
    this.at = n;
    for (let a = n; a.parent; a = a.parent) a.parent.choice = a;
  }
  get next() {
    return this.at.choice || this.at.children[0];
  }
  play(m) {
    const n = this.at;
    if (status(n).end || !n.pos.isLegal(m)) return false;
    const san = makeSan(n.pos, m);
    const known = n.children.find((c) => c.data.san === san);
    if (!known) {
      this.dirty = true;
      const fresh = add(n, m);
      this.go(fresh);
      this.updateResult();
    } else this.go(known);
    return true;
  }
  updateResult() {
    let n = this.root;
    while (n.children.length) n = n.children[0];
    if (n !== this.mainEnd) {
      this.headers.set("Result", status(n).result || "*");
      this.mainEnd = n;
    }
  }
  claim() {
    if (!status(this.at).claim || this.at.children.length) return false;
    this.at.claimed = true;
    this.dirty = true;
    if (this.at === this.mainEnd || this.at === this.root)
      this.headers.set("Result", "1/2-1/2");
    return true;
  }
  promote(n) {
    if (!n.parent) return;
    const siblings = n.parent.children;
    siblings.splice(siblings.indexOf(n), 1);
    siblings.unshift(n);
    this.dirty = true;
    this.updateResult();
  }
  remove(n) {
    if (!n.parent) return;
    const p = n.parent;
    p.children.splice(p.children.indexOf(n), 1);
    if (p.choice === n) delete p.choice;
    this.go(p);
    this.dirty = true;
    this.updateResult();
  }
  pgn(tags = this.headers) {
    const headers = new Map(tags),
      start = fen(this.root.pos);
    if (start !== INITIAL_FEN) {
      headers.set("SetUp", "1");
      headers.set("FEN", start);
    } else {
      headers.delete("SetUp");
      headers.delete("FEN");
    }
    const moves = { children: [] },
      todo = [[this.root, moves]];
    while (todo.length) {
      const [n, target] = todo.pop();
      for (const c of n.children) {
        const copy = {
          data: {
            ...c.data,
            comments: pack(c.data.comments, c.lesson, c.review),
          },
          children: [],
        };
        target.children.push(copy);
        todo.push([c, copy]);
      }
    }
    return makePgn({
      headers,
      moves,
      comments: pack(this.comments, this.root.lesson),
    });
  }
  static load(text) {
    const games = parsePgn(text.trim());
    if (games.length !== 1)
      throw Error(
        games.length ? "请先选择只含一盘棋的 PGN 文件" : "没有找到棋谱",
      );
    const { headers, comments, moves } = games[0];
    if (parseVariant(headers.get("Variant")) !== "chess")
      throw Error("当前只支持标准国际象棋");
    const { pos, reason } = validate(
      readFen(headers.get("FEN") || INITIAL_FEN),
    );
    if (!pos) throw Error(reason);
    if (
      !moves.children.length &&
      !text.trim().startsWith("[") &&
      text.trim() !== "*"
    )
      throw Error("没有识别到有效走法");
    const study = new Study(pos, headers, comments);
    study.comments = unpack(study.root, comments);
    const todo = [[moves, study.root]];
    let count = 0;
    while (todo.length) {
      const [from, n] = todo.pop();
      for (const c of from.children) {
        if (++count > 12000 || n.depth > 1500)
          throw Error("棋谱过长，请拆分后打开");
        const m = parseSan(n.pos, c.data.san);
        if (!m)
          throw Error("第 " + n.pos.fullmoves + " 回合无法识别 " + c.data.san);
        const next = add(n, m, c.data);
        next.data.comments = unpack(next, c.data.comments);
        todo.push([c, next]);
      }
    }
    study.mainEnd = study.root;
    while (study.mainEnd.children.length)
      study.mainEnd = study.mainEnd.children[0];
    if (headers.get("Result") === "1/2-1/2" && status(study.mainEnd).claim)
      study.mainEnd.claimed = true;
    return study;
  }
}
