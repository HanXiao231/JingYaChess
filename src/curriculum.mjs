import { pattern, transform } from "./forge-core.mjs";
import { makeRecord, question, insertLine } from "./puzzle-core.mjs";
// Each lesson uses one original position and two explicitly identified transformations.
// Source IDs refer to CC0 puzzles already included in the base library.
const groups = [
  [
    [
      "Ka1 Nf3 re5 kh8",
      "f3e5",
      "先比较双方的攻击格，再检查吃子后的安全。",
      "Compare attacked squares and check that the capturing piece is safe.",
      "capture",
    ],
    [
      "Ke1 Bd2 re8 kh8",
      "d2e3",
      "被将时依次检查吃将军子、挡将和移王。无合法着时还要判断是否被将。",
      "Test capture, interposition and moving the king. With no legal move, distinguish mate from stalemate.",
      "defensiveMove",
    ],
    [
      "Kf3 Qd3 ke1",
      "d3e2",
      "王负责保护贴身将军的后，逐格检查逃路。",
      "The king supports the queen. Check every flight square.",
      "mateIn1",
    ],
    [
      "Kh1 Re1 ne6 ka8",
      "e1e6",
      "先找没有保护的棋子，算完对方回吃再比较子力。",
      "Find a loose piece and count material after possible recaptures.",
      "hangingPiece",
    ],
    [
      "Ke1 Ne5 rb8 kf8",
      "e5d7 f8e8 d7b8",
      "马将军同时攻击车，迫使对方先救王。",
      "Check and attack the rook at the same time.",
      "fork",
    ],
    [
      "Ka1 Bc1 nf6 ke7",
      "c1g5",
      "找出王、被牵制的马和象所在的同一条斜线。",
      "Align bishop, knight and king on one diagonal.",
      "pin",
    ],
    [
      "Kb1 Ra1 kc5 qg5",
      "a1a5 c5d6 a5g5",
      "用车将军，等王移开再吃后。",
      "Check along the rank and capture the queen after the king moves.",
      "skewer",
    ],
    [
      "Kg1 Re1 Be2 ke8",
      "e2b5",
      "移开象打开车线，同时让象也将军。双将必须动王。",
      "Move the bishop with check to uncover a rook check. The king must move.",
      "doubleCheck",
    ],
    [
      "Kg3 Qd3 ke1",
      "d3c2 e1f1 c2f2",
      "先限制王的逃格，再用后完成贴身将死。",
      "Restrict the king before delivering a supported queen mate.",
      "mateIn2",
    ],
    [
      "2r3k1/2r4p/4p1p1/1p1q1pP1/p2P1P1Q/P6R/4bB2/2R3K1 w - - 6 35",
      "Qxh7+ Rxh7 Rxc8+ Kg7 Rc7+",
      "弃后将军引离防守车，再沿 c 线进入。",
      "Deflect the rook with a queen sacrifice before invading the c-file.",
      "deflection",
      "001h8",
    ],
    [
      "1r2kr2/pp3p1p/2b1p3/4N3/2P1n3/1N1B4/P3KP1P/6R1 w - - 5 22",
      "Nxc6 bxc6 Bxe4",
      "先换掉保护马的象，再吃失去保护的马。",
      "Exchange the defending bishop, then take the loose knight.",
      "capturingDefender",
      "00Bp0",
    ],
    [
      "6nr/p4p1p/k1p5/1p6/1QN5/2P1P3/4KPqP/8 w - b6 0 27",
      "Qa5+ Kb7 Nd6+ Kb8 Qd8#",
      "让后与马交替将军，先封逃路再完成杀棋。",
      "Alternate queen and knight checks to close the escape route.",
      "mateIn3",
      "001wR",
    ],
    [
      "2r2rk1/pbq1bppp/8/8/2p1N3/P1Bn2P1/2Q2PBP/1R3RK1 w - - 4 24",
      "Rxb7 Qxb7 Nf6+ Bxf6 Bxb7",
      "先算强制应招，走完中间将再清点交换结果。",
      "Calculate forcing replies, including the intermediate check, before counting material.",
      "intermezzo",
      "001XA",
    ],
  ],
  [
    [
      "Kf3 Qd3 ke1",
      "d3e2",
      "后逐步缩小王的活动范围，己王靠近后保护后。注意逼和。",
      "Box in the king with the queen, bring your king closer and avoid stalemate.",
      "queenEnd",
    ],
    [
      "Kg6 Ra1 kh8",
      "a1a8",
      "王封住相邻横线，车沿底线将军。",
      "The king seals the adjacent rank. Check along the back rank.",
      "rookEnd",
    ],
    [
      "Ka1 Ra7 Rb1 kh8",
      "b1b8",
      "一车封住退路，另一车从远处将军。",
      "Use one rook to cut off the king and the other to check.",
      "tactical",
    ],
    [
      "Kf7 Bd3 Bf4 kh8",
      "f4e5",
      "双象分别控制两色格，王封住边线逃路。",
      "The bishops cover both colors and the king controls the remaining flight squares.",
      "tactical",
    ],
    [
      "Kf7 Nf8 Bf4 kh8",
      "f4e5",
      "把王赶向象能控制的角。马封角旁异色格，象完成将军。",
      "Drive the king to the bishop’s corner. The knight closes the opposite color and the bishop checks.",
      "tactical",
    ],
    [
      "Kg1 Re2 kg8 pf7 pg7 ph7",
      "e2e8",
      "先看兵墙是否阻断己王退路，再检查能否挡车。",
      "Check the pawn wall and whether the rook check can be blocked.",
      "backRankMate",
    ],
    [
      "Ka1 Nh6 kh8 rg8 pg7 ph7",
      "h6f7",
      "对方棋子包围自己的王，马跳入将军。",
      "The king is boxed in by friendly pieces. Deliver a knight check.",
      "smotheredMate",
    ],
    [
      "Ka1 Nf6 Ra7 kh8",
      "a7h7",
      "马保护贴王车并封角旁逃格。",
      "The knight protects the rook and covers the other escape square.",
      "tactical",
    ],
    [
      "Ka1 Ne7 Ra2 kh7 pg7",
      "a2h2",
      "马控制两个逃格，王旁的兵形成屏障，车从边线进攻。",
      "The knight covers two flights. A pawn blocks the king as the rook checks along the edge.",
      "tactical",
    ],
    [
      "Ka1 Bf4 Bc4 kc8 rd8 pd7",
      "c4a6",
      "利用对方车兵堵路，让两象斜线交叉封王。",
      "Exploit the rook and pawn blocking the king while the bishops cross diagonals.",
      "tactical",
    ],
    [
      "Ke8 Be5 Bd3 kg8 ph7",
      "d3c4",
      "一象控制角格，另一象控制王和逃格，注意己子封堵。",
      "One bishop controls the corner and the other checks through a flight square.",
      "tactical",
    ],
    [
      "Ka1 Bd3 Qg6 kh8",
      "g6h7",
      "先找到象保护的将军格，再用后贴王。",
      "Find the contact square protected by the bishop before moving the queen.",
      "tactical",
    ],
    [
      "Ka1 Nf6 Qa7 kh8",
      "a7h7",
      "马控制关键逃格并为后提供保护。",
      "The knight guards a key flight and supports the queen.",
      "tactical",
    ],
    [
      "Ka1 Nf6 Rg1 kh8",
      "g1g8",
      "马守住车落点并控制另一侧，车沿底线将军。",
      "The knight guards the landing square and the other flight. Check with the rook.",
      "tactical",
    ],
    [
      "Kf7 Pa7 kh8 ph7",
      "a7a8q",
      "升变前逐格核对王的退路，比较升后和升车的效果。",
      "Before promotion, compare a queen and a rook by checking every flight square.",
      "promotion",
    ],
  ],
];
export function courseSamples(group, english = false) {
  return groups[group].map(([start, moves, zh, en, tag, source], i) => {
    const f = start.includes("/") ? start : pattern([start, moves]).fen;
    return ["original", "color", "file"].map((kind, n) => {
      const { fen, line } = n
        ? transform(f, moves, kind)
        : { fen: f, line: moves };
      const q = question();
      insertLine(fen, q.root, [], line);
      if (!group && i === 8)
        insertLine(
          fen,
          q.root,
          [],
          transform(f, "d3c2 e1f1 c2d1", kind === "original" ? "same" : kind)
            .line,
        );
      q.mode = "multi";
      q.zh = group ? "一步将死" : i === 8 ? "二步将死" : "请演示本课战术。";
      q.en = group
        ? "Mate in one"
        : i === 8
          ? "Mate in two"
          : "Demonstrate the lesson motif.";
      q.notes = english ? en : zh;
      const origin = source ? "Lichess • " + source : "JingYaChess";
      return makeRecord({
        fen,
        tags: tag + (group ? " mateIn1" : ""),
        title: (english ? "Lesson " : "课程 ") + (i + 1) + " · " + (n + 1),
        source: origin + " / " + kind,
        questions: [q],
      });
    });
  });
}
