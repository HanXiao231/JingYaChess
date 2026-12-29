import { position, decode } from "./puzzle-core.mjs";
import { fen } from "./game.mjs";
// Lichess stores the opponent's move first. Keep the original FEN and UCI list for audit.
export function convert(line) {
  const [
    sourceId,
    original,
    moves,
    rating,
    deviation,
    likes,
    plays,
    tags,
    url,
  ] = line.trim().split(",");
  if (
    !/^[A-Za-z0-9]{5,10}$/.test(sourceId) ||
    !/^https:\/\/lichess\.org\//.test(url) ||
    !/^\w+( \w+)*$/.test(tags) ||
    ![rating, deviation, likes, plays].every((x) => Number.isSafeInteger(+x))
  )
    throw Error("Invalid Lichess row");
  const p = position(original),
    list = moves.split(" ");
  if (list.length < 2 || list.length > 80) throw Error("Invalid move count");
  p.play(decode(p, list.shift()).move);
  const start = fen(p),
    side = start.split(" ")[1],
    pieces = [...p.board].length;
  const answer = list
    .map((u) => {
      const { move, san } = decode(p, u);
      p.play(move);
      return san;
    })
    .join(" ");
  return {
    sourceId,
    original,
    moves,
    fen: start,
    side,
    answer,
    rating: +rating,
    deviation: +deviation,
    likes: +likes,
    plays: +plays,
    tags,
    url,
    pieces,
  };
}

export * from "./puzzle-core.mjs";
