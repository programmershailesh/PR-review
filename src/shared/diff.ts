export type DiffLineKind = "add" | "del" | "ctx";

export interface DiffLine {
  kind: DiffLineKind;
  oldLine?: number;
  newLine?: number;
  text: string;
}

export interface DiffHunk {
  header: string;
  lines: DiffLine[];
}

export interface DiffFile {
  path: string;
  /** The path before this change, when the diff names one. Differs from path on a rename. */
  oldPath?: string;
  hunks: DiffHunk[];
  binary: boolean;
}

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/;

/** Reads a path from a "+++ b/x" line, including git's quoted form for unusual names. */
function parsePath(raw: string): string {
  let p = raw.trim();
  if (p.startsWith('"') && p.endsWith('"')) {
    try {
      p = JSON.parse(p) as string;
    } catch {
      p = p.slice(1, -1);
    }
  }
  return p.replace(/^[ab]\//, "");
}

export function parseDiff(patch: string): DiffFile[] {
  const files: DiffFile[] = [];
  let file: DiffFile | undefined;
  let hunk: DiffHunk | undefined;
  let oldNo = 0;
  let newNo = 0;

  for (const line of patch.split("\n")) {
    if (line.startsWith("diff --git ")) {
      const m = /^diff --git (?:"?a\/.*"?) ("?b\/.*"?)$/.exec(line);
      file = { path: m?.[1] ? parsePath(m[1]) : "", hunks: [], binary: false };
      files.push(file);
      hunk = undefined;
      continue;
    }
    if (!file) continue;
    if (!hunk) {
      if (line.startsWith("--- ") && !line.startsWith("--- /dev/null")) {
        file.oldPath = parsePath(line.slice(4));
      } else if (line.startsWith("+++ ") && !line.startsWith("+++ /dev/null")) {
        file.path = parsePath(line.slice(4));
      } else if (line.startsWith("Binary files ")) {
        file.binary = true;
      }
    }
    const m = HUNK.exec(line);
    if (m) {
      oldNo = Number(m[1]);
      newNo = Number(m[2]);
      hunk = { header: line, lines: [] };
      file.hunks.push(hunk);
      continue;
    }
    if (!hunk) continue;
    const text = line.endsWith("\r") ? line.slice(0, -1) : line;
    const mark = text[0];
    if (mark === "+") hunk.lines.push({ kind: "add", newLine: newNo++, text: text.slice(1) });
    else if (mark === "-") hunk.lines.push({ kind: "del", oldLine: oldNo++, text: text.slice(1) });
    else if (mark === " ") hunk.lines.push({ kind: "ctx", oldLine: oldNo++, newLine: newNo++, text: text.slice(1) });
    // "\ No newline at end of file" and the trailing empty line carry no content.
  }
  return files;
}

/** Keeps only the hunks holding a line a finding points at, and drops files left with none. */
export function diffForFindings(files: DiffFile[], findings: { file: string; line: number }[]): DiffFile[] {
  return files.flatMap((f) => {
    const lines = new Set(findings.filter((x) => x.file === f.path).map((x) => x.line));
    if (!lines.size) return [];
    const hunks = f.hunks.filter((h) => h.lines.some((l) => l.newLine !== undefined && lines.has(l.newLine)));
    return hunks.length ? [{ ...f, hunks }] : [];
  });
}

/** Where a line of the new file sits in the old one. oldLine is absent on an added line. */
export interface LineAnchor {
  oldPath: string;
  oldLine?: number;
}

/** Providers only accept inline comments on lines that appear in the diff. Keyed by path, then new line number. */
export function commentableLines(files: DiffFile[]): Map<string, Map<number, LineAnchor>> {
  const map = new Map<string, Map<number, LineAnchor>>();
  for (const f of files) {
    const lines = new Map<number, LineAnchor>();
    for (const h of f.hunks) {
      for (const l of h.lines) {
        if (l.newLine === undefined) continue;
        lines.set(l.newLine, { oldPath: f.oldPath ?? f.path, ...(l.oldLine === undefined ? {} : { oldLine: l.oldLine }) });
      }
    }
    map.set(f.path, lines);
  }
  return map;
}
