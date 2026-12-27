// Reads the texts that the pack gives its skills.

export type RankLine = {rank: number; text: string};

/** "r2: Uses 2; r3: Uses 3" as one entry per rank. */
export function rankLines(text: string): RankLine[] {
  const [, ...found] = text.split(/(?:^|[;:]\s+)r([1-5]):\s*/);
  return Array.from({length: found.length / 2}, (_, n) => ({rank: Number(found[n * 2]), text: found[n * 2 + 1]!.trim()}));
}

/** The lines of a text. Lines that are points of a list come together. */
export function skillText(text: string): (string | string[])[] {
  const out: (string | string[])[] = [];
  for (const line of text.split('\n').map(l => l.trim()).filter(Boolean)) {
    const point = line.startsWith('▸') && line.slice(1).trim(), last = out.at(-1);
    if (!point) out.push(line);
    else if (Array.isArray(last)) last.push(point);
    else out.push([point]);
  }
  return out;
}

/** Whether each skill needs only the one before it. */
export const isPath = (skills: {name: string; requires: string}[]) => skills.every((s, n) => s.requires === (skills[n - 1]?.name ?? ''));
