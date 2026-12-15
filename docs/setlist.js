// Stored songs are snapshots of the existing timeline format. Only the
// private, in-memory plan contains parsed notes and worklet buffers.
const SetList = (() => {
  function valid(songs) {
    return (
      Array.isArray(songs) &&
      songs.length <= 24 &&
      songs.every(
        (s) =>
          s &&
          typeof s.title === "string" &&
          s.title.trim() &&
          s.title.length <= 48 &&
          Array.isArray(s.clips) &&
          s.clips.length > 0 &&
          s.clips.length <= 2048 &&
          s.clips.every(
            (t) =>
              t &&
              typeof t.text === "string" &&
              Number.isInteger(t.span) &&
              t.span >= 1 &&
              t.span <= 100000 &&
              Number.isInteger(t.offset) &&
              t.offset >= 0 &&
              t.offset <= 10000000 &&
              (t.part === undefined || typeof t.part === "string"),
          ),
      ) &&
      new TextEncoder().encode(JSON.stringify(songs)).length <= 524288
    );
  }
  function prepare(song, read, voices) {
    try {
      const clips = Order.expand(Order.materialize(song.clips));
      if (clips.length > 128) throw Error("Shorten this song to 128 passes.");
      const assets = new Map(),
        packs = new Set();
      let size = 0,
        seconds = 0;
      const timeline = clips.map((t, i) => {
        let part = assets.get(t.text);
        if (!part) {
          const data = read(t.text);
          if (data.error) {
            const missing = t.text
              .split(/\r?\n/)
              .map(
                (line) =>
                  line.match(
                    /^\s*(?:pattern\s+\w+\s*=\s*)?([a-z0-9_]+)\s*\[/,
                  )?.[1],
              )
              .find((name) => name && !voices.includes(name));
            throw Error(
              "Section " +
                (i + 1) +
                " · " +
                (missing ? "Missing voice " + missing : data.error),
            );
          }
          for (const row of data.rows) {
            const pack = row.voice.includes("_")
              ? row.voice.split("_")[0]
              : "dawn";
            packs.add(pack[0].toUpperCase() + pack.slice(1));
          }
          part = { data, buffer: new TextEncoder().encode(t.text + "\0") };
          assets.set(t.text, part);
        }
        size += part.buffer.byteLength;
        if (size > 131072)
          throw Error("Reduce repeated scores to 128 KiB per song.");
        seconds += (60 * t.span) / part.data.tempo;
        return { ...t, ...part };
      });
      return {
        timeline,
        size,
        seconds,
        packs: Array.from(packs),
        tempo: timeline[0].data.tempo,
      };
    } catch (e) {
      return { error: e.message };
    }
  }
  return { valid, prepare };
})();
