// A recorded clip keeps its exact phrase source plus the slice after the
// preceding comma in the song line. Whole-song edits can reorder references
// without reformatting any other clip or changing a running performance.
const Order = (() => {
  const syntax =
    /^(\s+!?)([a-z][a-z0-9_]{0,31})(?:\s+from\s+(\d+))?(\s+for\s+)(\d+)(\s+)(beats|bars)(?:\s*\*\s*(\d+))?(\s*)$/;
  function term(part) {
    if (typeof part !== "string" || part.length > 65536)
      throw Error("Invalid phrase");
    const m = syntax.exec(part);
    if (!m)
      throw Error(
        "Use a space before each name, e.g. song p1 for 4 beats, p2 from 3 for 2 bars * 2",
      );
    const [, prefix, name, from, , n, , unit, times] = m;
    const span = Number(n) * (unit === "bars" ? 4 : 1),
      offset = Number(from ?? 1) - 1,
      count = Number(times ?? 1);
    if (
      span < 1 ||
      span > 100000 ||
      offset < 0 ||
      offset > 10000000 ||
      count < 1 ||
      count > 256
    )
      throw Error("Choose 1–100000 beats, a positive start and 1–256 repeats.");
    return { name, prefix, span, offset, count, entry: prefix.endsWith("!") };
  }
  function fresh(clips) {
    const used = new Set(
      clips.filter((t) => t.part).map((t) => term(t.part).name),
    );
    let i = 1;
    while (used.has("p" + i)) i++;
    return "p" + i;
  }
  function phrase(name, offset, span) {
    return (
      " " +
      name +
      (offset ? " from " + (offset + 1) : "") +
      " for " +
      span +
      " beats"
    );
  }
  function materialize(clips) {
    // Older projects and live recordings store just the beat range.
    const byScore = new Map(),
      used = new Set();
    for (const t of clips)
      if (t.part) {
        const x = term(t.part);
        if (x.span !== t.span || x.offset !== t.offset)
          throw Error("Inconsistent beat range");
        used.add(x.name);
        byScore.set(t.text, x.name);
      }
    let i = 1;
    const known = new Map();
    return clips.map((t) => {
      if (!t.part) {
        while (used.has("p" + i)) i++;
        if (!byScore.has(t.text)) byScore.set(t.text, "p" + i++);
        t = {
          ...t,
          part: phrase(
            (t.entry ? "!" : "") + byScore.get(t.text),
            t.offset,
            t.span,
          ),
        };
      }
      const { name } = term(t.part);
      if (known.has(name) && known.get(name) !== t.text)
        throw Error("Ambiguous phrase " + name);
      known.set(name, t.text);
      return t;
    });
  }
  function code(clips) {
    return "song" + clips.map((t) => t.part).join(",");
  }
  function parse(source, clips) {
    if (source.length > 65536 || !/^song\s/.test(source))
      throw Error("Begin with song followed by a space.");
    const dict = new Map(clips.map((t) => [term(t.part).name, t.text]));
    return source
      .slice(4)
      .split(",")
      .map((part) => {
        const { name, span, offset } = term(part);
        if (!dict.has(name))
          throw Error(
            "Unknown phrase " + name + ". Use a name from the timeline.",
          );
        return { text: dict.get(name), part, span, offset };
      });
  }
  function expand(clips) {
    const out = [];
    for (const t of clips) {
      const { count } = term(t.part);
      if (out.length + count > 2048)
        throw Error("Replay supports up to 2048 clips.");
      for (let i = 0; i < count; i++) out.push(t);
    }
    return out;
  }
  function seek(t, offset) {
    if (t.offset === offset) return t;
    const part = t.part.replace(
      /^(\s+!?\w+)(?:(\s+from\s+)\d+)?/,
      (_, name, gap) => name + (gap ?? " from ") + (offset + 1),
    );
    return { ...t, part, offset };
  }
  function resize(t, span) {
    const part = t.part.replace(
      /(\s+for\s+)\d+(\s+)(beats|bars)/,
      (_, a, b, unit) =>
        a +
        (unit === "bars" && span % 4 === 0
          ? span / 4 + b + "bars"
          : span + b + "beats"),
    );
    return { ...t, part, span };
  }
  function repeat(t, n) {
    const head = t.part.trimEnd(),
      tail = t.part.slice(head.length);
    const part =
      (head.includes("*")
        ? head.replace(/\d+$/, String(n))
        : head + " * " + n) + tail;
    return { ...t, part };
  }
  function move(clips, from, to) {
    if (
      ![from, to].every(
        (i) => Number.isInteger(i) && i >= 0 && i < clips.length,
      )
    )
      throw Error("Choose a block in this timeline.");
    const result = clips.slice();
    result.splice(to, 0, ...result.splice(from, 1));
    return result;
  }
  function split(t, cut) {
    const { count, name } = term(t.part);
    cut ??= count > 1 ? count - 1 : Math.floor(t.span / 2);
    if (
      !Number.isInteger(cut) ||
      cut < 1 ||
      cut >= (count > 1 ? count : t.span)
    )
      throw Error("Choose a split point inside the block.");
    if (count > 1) return [repeat(t, cut), repeat(t, count - cut)];
    if (t.offset + cut > 10000000)
      throw Error(
        "Choose a clip with at least two beats and room for a later start.",
      );
    const offset = t.offset + cut,
      span = t.span - cut;
    return [
      resize(t, cut),
      { text: t.text, part: phrase(name, offset, span), offset, span },
    ];
  }
  // Split around one occurrence. All timing, song markers and untouched
  // spelling remain attached to their original pass.
  function unique(t, pass, name) {
    const { count } = term(t.part);
    if (!Number.isInteger(pass) || pass < 1 || pass > count)
      throw Error("Choose a pass in this block.");
    const slice = (n) =>
      n === 1
        ? { ...t, part: t.part.replace(/\s*\*\s*\d+(\s*)$/, "$1") }
        : repeat(t, n);
    const clips = [detach(slice(1), name, t.text)];
    if (pass > 1) clips.unshift(slice(pass - 1));
    if (pass < count) clips.push(slice(count - pass));
    return clips;
  }
  function boundary(t) {
    const part = t.part.replace(
      /^(\s+)(!?)/,
      (_, gap, flag) => gap + (flag ? "" : "!"),
    );
    return { ...t, part };
  }
  function detach(t, name, text) {
    const old = term(t.part);
    return {
      ...t,
      part:
        old.prefix + name + t.part.slice(old.prefix.length + old.name.length),
      text,
    };
  }
  function sameStart(a, b) {
    return a.offset === b.offset && term(a.part).entry === term(b.part).entry;
  }
  // Compare expanded passes, so typing an equivalent song line and editing
  // a block are graded identically. Names and spacing are not musical edits.
  function trimmed(sequence, original) {
    if (!Array.isArray(original) || original.length !== sequence.length)
      return false;
    let shorter = false;
    const before = materialize(original);
    return (
      sequence.every((clip, i) => {
        const old = before[i];
        if (!sameStart(clip, old) || clip.text !== old.text) return false;
        if (clip.span === old.span) return true;
        if (i === 0 || i === sequence.length - 1 || clip.span > old.span)
          return false;
        shorter = true;
        return true;
      }) && shorter
    );
  }
  function exception(sequence, history) {
    if (sequence.length < 2) return;
    // A repeat may have been detached with Make unique or with Split and
    // Use draft. Look back through the same bounded undo stack for the pair.
    for (let h = history.length - 1; h >= 0; h--) {
      const before = expand(materialize(history[h].take));
      if (before.length !== sequence.length) continue;
      let index = -1;
      const match = sequence.every((clip, i) => {
        const old = before[i];
        if (clip.span !== old.span || !sameStart(clip, old)) return false;
        if (old.text === clip.text) return true;
        if (index >= 0 || term(old.part).name === term(clip.part).name)
          return false;
        index = i;
        return true;
      });
      if (!match || index < 0) continue;
      const pass = before[index];
      if (
        before.some(
          (t, i) =>
            i !== index &&
            term(t.part).name === term(pass.part).name &&
            t.span === pass.span &&
            sameStart(t, pass),
        )
      )
        return { index, text: pass.text };
    }
  }
  return {
    exception,
    trimmed,
    term,
    fresh,
    materialize,
    code,
    parse,
    expand,
    resize,
    seek,
    repeat,
    move,
    split,
    boundary,
    detach,
    unique,
  };
})();
