// Library browsing has no access to the live transport. Source is parsed
// with the studio's reader and crosses into the draft only on confirmation.
const Library = (() => {
  const keys = [
    "C",
    "C#",
    "D",
    "Eb",
    "E",
    "F",
    "F#",
    "G",
    "Ab",
    "A",
    "Bb",
    "B",
  ];
  const pitch = (n) => keys[n % 12] + (Math.floor(n / 12) - 1);
  const categories = ["Voice", "Melody", "Chords", "Rhythm", "Scene"];
  const favoriteKey = "musik-favorites-1";
  const length = (row) => row.notes.length / row.division;
  function beats(n) {
    return +n.toFixed(3) + (n === 1 ? " beat" : " beats");
  }
  function index(pack, voices, entries, read) {
    if (
      pack?.version !== 1 ||
      typeof pack.credit !== "string" ||
      !pack.credit.trim() ||
      !Number.isInteger(pack.minorTonic) ||
      pack.minorTonic < 0 ||
      pack.minorTonic > 11 ||
      !pack.examples?.default ||
      !pack.collections ||
      !Array.isArray(entries) ||
      entries.length > 4096
    )
      throw Error("Check the library pack");
    const ids = new Set();
    const examples = voices.map((voice) => {
      const role = voice.split("_").at(-1);
      const phrase = Object.hasOwn(pack.examples, role)
        ? pack.examples[role]
        : pack.examples.default;
      return ["Voice", voice, voice + " " + phrase];
    });
    return examples.concat(entries).map((item) => {
      if (
        !Array.isArray(item) ||
        item.length !== 3 ||
        !item.every((x) => typeof x === "string" && x.length)
      )
        throw Error("Check the library entry");
      const [type, name, text] = item;
      const group =
        type === "Voice"
          ? name.includes("_")
            ? name.split("_")[0]
            : "dawn"
          : name.split(" ")[0];
      const collection = group.charAt(0).toUpperCase() + group.slice(1);
      const style = Object.hasOwn(pack.collections, collection)
        ? pack.collections[collection]
        : "Other";
      const id = type + "/" + name;
      if (
        !categories.includes(type) ||
        (type === "Voice" && !voices.includes(name)) ||
        ids.has(id) ||
        name.length > 80 ||
        typeof style !== "string"
      )
        throw Error("Check " + name);
      ids.add(id);
      const parsed = read(type === "Scene" ? text : "tempo 80\n" + text);
      if (parsed.error || (type !== "Scene" && parsed.rows.length !== 1))
        throw Error("Check " + name);
      const duration = type === "Scene" ? null : length(parsed.rows[0]);
      const description =
        type === "Scene"
          ? ""
          : (pack.descriptions?.[parsed.rows[0].voice] ?? "");
      const summary =
        type === "Scene" ? parsed.tempo + " BPM" : beats(duration);
      return {
        id,
        tonic: pack.minorTonic,
        type,
        name,
        text,
        style,
        collection,
        duration,
        summary,
        description,
        search: [name, collection, style, description, text]
          .join(" ")
          .toLowerCase(),
      };
    });
  }

  function browse({
    root,
    items,
    credit,
    append,
    button,
    changeVoice,
    prepare,
    apply,
    canListen,
    listen,
    silence,
    slotAt,
    close,
  }) {
    let favorites = new Set();
    try {
      const saved = JSON.parse(localStorage.getItem(favoriteKey));
      if (Array.isArray(saved))
        favorites = new Set(saved.filter((id) => typeof id === "string"));
    } catch {
      /* Storage may be disabled. */
    }
    const filters = append(root, "div", "", "lib-filters");
    const search = append(filters, "input", "");
    search.type = "search";
    search.placeholder = "Search";
    search.title = "Search by name, instrument, role or note";
    search.setAttribute("aria-label", "Search library");
    function filter(label, options, describe = String) {
      const select = append(filters, "select", "");
      select.setAttribute("aria-label", label);
      append(select, "option", label).value = "";
      for (const value of options)
        append(select, "option", describe(value)).value = value;
      select.onchange = refresh;
      return select;
    }
    const collection = filter(
      "All collections",
      [...new Set(items.map((x) => x.collection))].sort(),
    );
    const style = filter("All styles", new Set(items.map((x) => x.style)));
    const duration = filter(
      "All lengths",
      [...new Set(items.map((x) => x.duration).filter(Boolean))].sort(
        (a, b) => a - b,
      ),
      beats,
    );
    duration.hidden = changeVoice;
    const tabs = append(root, "div", "", "lib-tabs");
    let tab = "Voice";
    for (const type of [
      ...(changeVoice ? ["Voice"] : categories),
      "★ Favorites",
    ]) {
      button(
        tabs,
        type,
        () => {
          tab = type;
          if (type === "Scene") duration.value = "";
          refresh();
        },
        "lib-tab",
      );
    }
    const count = append(root, "small", "", "lib-count");
    count.setAttribute("role", "status");
    const panes = append(root, "div", "", "lib-panes");
    const list = append(panes, "div", "", "list");
    const detail = append(panes, "section", "", "lib-detail");
    const warning = append(root, "small", "", "lib-warning");
    warning.setAttribute("role", "status");
    const attribution = append(root, "a", credit, "lib-credit");
    attribution.href = "credits.txt";
    attribution.target = "_blank";
    attribution.rel = "noopener";
    let chosen;
    function refresh() {
      silence();
      duration.disabled = tab === "Scene";
      for (const b of tabs.children)
        b.setAttribute("aria-pressed", b.textContent === tab);
      list.replaceChildren();
      detail.replaceChildren();
      list.scrollTop = 0;
      const words = search.value.trim().toLowerCase().split(/\s+/);
      const matches = items.filter(
        (entry) =>
          (tab === "★ Favorites"
            ? favorites.has(entry.id)
            : entry.type === tab) &&
          (!duration.value || entry.duration === +duration.value) &&
          (!collection.value || entry.collection === collection.value) &&
          (!style.value || entry.style === style.value) &&
          words.every((word) => entry.search.includes(word)),
      );
      count.textContent = matches.length + " of " + items.length + " sounds";
      for (const entry of matches) {
        const option = button(
          list,
          entry.name,
          () => select(entry, option),
          "lib-item",
        );
        option.dataset.info = changeVoice ? entry.collection : entry.summary;
        option.setAttribute("aria-pressed", "false");
        option.onkeydown = (e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          const next =
            e.key === "ArrowDown"
              ? option.nextElementSibling
              : option.previousElementSibling;
          if (next) {
            next.focus();
            next.click();
          }
        };
        option.setAttribute("aria-description", option.dataset.info);
      }
      if (matches.length) select(matches[0], list.firstChild);
      else
        append(
          detail,
          "p",
          tab === "★ Favorites"
            ? "Star a sound to find it here. Check your filters too."
            : "No matches. Try a different length or clear your search.",
        );
    }
    function select(entry, option, shift = 0) {
      silence();
      chosen?.setAttribute("aria-pressed", "false");
      chosen = option;
      chosen.setAttribute("aria-pressed", "true");
      detail.replaceChildren();
      const info = prepare(entry, shift);
      if (info.error) {
        append(detail, "p", info.error);
        return;
      }
      const title = append(detail, "div", "", "lib-title");
      append(title, "h3", entry.name);
      const star = button(
        title,
        "",
        () => {
          if (favorites.has(entry.id)) favorites.delete(entry.id);
          else favorites.add(entry.id);
          try {
            localStorage.setItem(favoriteKey, JSON.stringify([...favorites]));
          } catch {
            warning.textContent =
              "Favorites unavailable after closing this library.";
          }
          if (tab === "★ Favorites") refresh();
          else starState();
        },
        "lib-star",
      );
      function starState() {
        const saved = favorites.has(entry.id);
        star.textContent = saved ? "★" : "☆";
        star.setAttribute("aria-label", "Favorite " + entry.name);
        star.setAttribute("aria-pressed", saved);
      }
      starState();
      append(
        detail,
        "small",
        entry.style + " · " + entry.collection + " · " + info.tempo + " BPM",
      );
      if (entry.description)
        append(detail, "div", entry.description, "lib-description");
      if (entry.type === "Scene" && entry.collection === "Lagoon")
        append(detail, "p", "Full arrangement in Set list → Add Lagoon set");
      const tones = info.rows.flatMap((r) =>
        r.notes.flatMap((n) => n.tones || []),
      );
      if (tones.length && !changeVoice) {
        const fit = append(detail, "div", "", "lib-fit");
        const key = append(fit, "select", "");
        key.setAttribute("aria-label", "Fit to minor key");
        for (let n = -5; n <= 6; n++) {
          append(
            key,
            "option",
            keys[(12 + entry.tonic + n) % 12] +
              " minor" +
              (n ? " · " + (n > 0 ? "+" : "") + n : ""),
          ).value = n;
        }
        key.value = shift;
        key.onchange = () => {
          select(entry, option, +key.value);
          detail.querySelector(".lib-fit select")?.focus();
        };
        append(
          fit,
          "small",
          pitch(Math.min(...tones)) + " – " + pitch(Math.max(...tones)),
        );
      }
      const grid = append(detail, "div", "", "lib-grid");
      const lanes = info.rows.map((row) => {
        const lane = append(grid, "div", "", "lib-lane");
        append(lane, "small", row.voice + " · " + beats(length(row)));
        const strip = append(lane, "div", "", "lib-strip");
        return row.notes.map((n, j) => {
          const cell = append(
            strip,
            "span",
            n.tones
              ? n.tones.map(pitch).join("+")
              : n.text === "."
                ? "·"
                : n.text === "-"
                  ? "—"
                  : n.text,
          );
          if (j % row.division === 0) cell.className = "downbeat";
          return cell;
        });
      });
      append(detail, "pre", info.text);
      const tools = append(detail, "div", "", "lib-tools");
      let together;
      if (canListen() && !info.layerError) {
        const label = append(detail, "label", "", "lib-mix");
        together = append(label, "input", "");
        together.type = "checkbox";
        together.onchange = () => silence();
        label.append("Listen with draft · " + info.mix.tempo + " BPM");
      }
      function position(pos, id, slots) {
        const first = together?.checked ? info.mix.previewRow : 0;
        lanes.forEach((cells, i) => {
          const j =
            pos == null
              ? -1
              : (slots?.[first + i] ?? slotAt(info.rows[i], pos));
          cells.forEach((cell, k) => cell.classList.toggle("lit", k === j));
        });
      }
      const message = append(detail, "p", "", "lib-note");
      message.setAttribute("role", "status");
      let playing = false;
      const play = button(
        tools,
        "▶ Listen",
        () => {
          if (playing) return silence();
          playing = true;
          play.textContent = "■ Stop";
          listen(together?.checked ? info.mix : info, position, (error) => {
            playing = false;
            position(null);
            play.textContent = "▶ Listen";
            if (error) message.textContent = error;
          });
        },
        "lib-listen",
      );
      play.disabled = !canListen();
      if (!changeVoice) {
        const layer = button(
          tools,
          "Layer",
          () => apply(entry, info, true),
          "lib-layer",
        );
        layer.disabled = !!info.layerError;
        layer.title =
          info.layerError || "Append to your draft at its current tempo";
      }
      const keep = button(
        tools,
        changeVoice ? "Apply voice" : "Keep as draft",
        () => apply(entry, info, false),
        "lib-keep",
      );
      keep.disabled = changeVoice && !!info.layerError;
      button(tools, "Cancel", close, "lib-cancel");
      message.textContent = [
        play.disabled
          ? "Visual only during a set. Stop playback to listen."
          : `Listen uses the main output for ${beats(info.previewBeats)}.`,
        info.layerError ||
          (changeVoice
            ? "Only the instrument name will change."
            : "Layer adds to your draft. Keep replaces it. Neither launches."),
      ].join(" ");
    }
    search.oninput = refresh;
    refresh();
  }
  function lagoonEntries(pack) {
    return pack.entries.concat(
      pack.songs.map((song) => [
        "Scene",
        "Lagoon " + song.title,
        song.clips[1].text,
      ]),
    );
  }
  return { index, browse, lagoonEntries };
})();
