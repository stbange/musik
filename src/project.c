#include "project.h"
#include <stdlib.h>
#include <string.h>
#include <yyjson.h>

static const char *string(yyjson_val *v, size_t limit) {
  const char *s = yyjson_get_str(v);
  return s && yyjson_get_len(v) <= limit && strlen(s) == yyjson_get_len(v)
             ? s
             : NULL;
}
static Uint64 number(yyjson_val *v, const char *key) {
  yyjson_val *n = yyjson_obj_get(v, key);
  return yyjson_is_uint(n) ? yyjson_get_uint(n) : UINT64_MAX;
}
// Match the browser's song terms. Keep the written term on the first
// pass so a trip through the desktop needn't change spacing or bar units.
static bool space(const char **p) {
  const char *start = *p;
  while (SDL_isspace((unsigned char)**p))
    (*p)++;
  return *p != start;
}
static int digits(const char **p) {
  int value = 0;
  while (**p >= '0' && **p <= '9') {
    if (value > 10000001)
      return -1;
    value = value * 10 + *(*p)++ - '0';
  }
  return value;
}
static int term(const char *p, Clip *c, char *name) {
  if (!space(&p))
    return 0;
  c->entry = *p == '!';
  p += c->entry;
  const char *start = p;
  if (*p < 'a' || *p > 'z')
    return 0;
  while ((*p >= 'a' && *p <= 'z') || (*p >= '0' && *p <= '9') || *p == '_')
    p++;
  if (p - start > 32)
    return 0;
  memcpy(name, start, p - start);
  if (!space(&p))
    return 0;
  int from = 1;
  if (!strncmp(p, "from", 4)) {
    p += 4;
    if (!space(&p))
      return 0;
    from = digits(&p);
    if (!space(&p))
      return 0;
  }
  if (from != (int)c->offset + 1 || strncmp(p, "for", 3))
    return 0;
  p += 3;
  if (!space(&p))
    return 0;
  int n = digits(&p);
  if (n <= 0 || !space(&p))
    return 0;
  if (!strncmp(p, "bars", 4)) {
    n *= 4;
    p += 4;
  } else if (!strncmp(p, "beats", 5))
    p += 5;
  else
    return 0;
  if (n != (int)c->span)
    return 0;
  space(&p);
  int passes = 1;
  if (*p == '*') {
    p++;
    space(&p);
    passes = digits(&p);
    space(&p);
  }
  return *p || passes < 1 ? 0 : passes;
}

static bool range_ok(yyjson_val *v) {
  return string(yyjson_obj_get(v, "text"), 8000000) &&
         number(v, "offset") <= 10000000 && number(v, "span") >= 1 &&
         number(v, "span") <= MAX_BEATS &&
         (!yyjson_obj_get(v, "part") ||
          string(yyjson_obj_get(v, "part"), 65536));
}
static const char *missing_voice(const char *source) {
  static char message[96];
  for (const char *line = source; *line;) {
    const char *end = line + strcspn(line, "\r\n#");
    const char *bracket = memchr(line, '[', end - line);
    if (bracket) {
      while (bracket > line && SDL_isspace((unsigned char)bracket[-1]))
        bracket--;
      const char *name = bracket;
      while (name > line &&
             (SDL_isalnum((unsigned char)name[-1]) || name[-1] == '_'))
        name--;
      size_t len = bracket - name;
      int i = 0;
      while (i < total &&
             (strlen(bank[i].name) != len || strncmp(bank[i].name, name, len)))
        i++;
      if (i == total && len) {
        SDL_snprintf(message, sizeof message, "Missing voice %.*s",
                     (int)SDL_min(54, len), name);
        return message;
      }
    }
    line += strcspn(line, "\n");
    if (*line)
      line++;
  }
  return "Unknown voice";
}
static const char *decode(yyjson_val *a, Take *out, bool recorded, Song *song) {
  if (!yyjson_is_arr(a) || (recorded && !yyjson_arr_size(a)))
    return "Invalid timeline";
  char names[MAX_CLIPS][33] = {{0}};
  size_t i, n, bytes = 0;
  yyjson_val *v;
  int limit = song ? SONG_PASSES : MAX_CLIPS;
  const char *too_many =
      song ? "Song exceeds 128 passes" : "Timeline exceeds 2048 passes";
  out->count = 0;
  out->used = 0;
  out->recorded = recorded;
  yyjson_arr_foreach(a, i, n, v) {
    if (n > (size_t)limit || out->count >= limit)
      return too_many;
    if (!range_ok(v))
      return "Invalid clip range or source";
    const char *source = string(yyjson_obj_get(v, "text"), MAX_TEXT);
    if (!source)
      return "Score exceeds 16 KiB";
    Clip *c = &out->clips[out->count];
    SDL_zero(*c);
    c->origin = out->count;
    c->offset = (Uint32)number(v, "offset");
    c->span = (Uint32)number(v, "span");
    c->revision = yyjson_is_true(yyjson_obj_get(v, "revision"));
    c->entry = yyjson_is_true(yyjson_obj_get(v, "entry"));
    if (!store_source(out, c, source))
      return "Take exceeds 2 MiB of unique scores";
    int copies = 1;
    if (yyjson_obj_get(v, "part")) {
      const char *part = string(yyjson_obj_get(v, "part"), sizeof c->part - 1);
      char *name = names[out->count];
      if (!part)
        return "Phrase term exceeds 255 bytes";
      copies = term(part, c, name);
      if (!copies || (recorded && copies != 1))
        return "Invalid phrase or repeat";
      for (int k = 0; k < out->count; k++)
        if (!strcmp(names[k], name) &&
            strcmp(clip_text(out, &out->clips[k]), source))
          return "Conflicting phrase names";
      strcpy(c->part, part);
      c->passes = copies;
    }
    if (copies > 256)
      return "A phrase can repeat up to 256 times";
    if (copies > limit - out->count)
      return too_many;
    bytes += (strlen(source) + 1) * copies;
    if (song && bytes > 131072)
      return "Song exceeds 128 KiB";
    const char *why = parse(source);
    if (*why)
      return strstr(why, "Unknown voice") ? missing_voice(source) : why;
    if (song) {
      if (!i)
        song->tempo = draft.tempo;
      song->beats += copies * c->span;
    }
    if (recorded) {
      if (number(v, "beat") > INT32_MAX)
        return "Missing or invalid recording beat";
      c->beat = (Uint32)number(v, "beat");
      if (i && c->beat != c[-1].beat + c[-1].span)
        return "Recording skips a beat";
      if (yyjson_obj_get(v, "firstFrame") || yyjson_obj_get(v, "endFrame") ||
          yyjson_obj_get(v, "sampleRate")) {
        c->first = number(v, "firstFrame");
        c->end = number(v, "endFrame");
        Uint64 rate = number(v, "sampleRate");
        if (rate < 8000 || rate > 192000 || c->first >= c->end ||
            c->end > 9007199254740991ULL ||
            (i && (c->first != c[-1].end || rate != c[-1].rate)))
          return "Invalid recording frames";
        c->rate = (Uint32)rate;
      }
    }
    out->count++;
    for (int k = 1; k < copies; k++) {
      c[k] = *c;
      c[k].passes = 0;
      c[k].part[0] = 0;
      c[k].origin = out->count++;
    }
  }
  return NULL;
}
// Bound nesting before copying or reserializing any user-defined fields.
static bool shallow(yyjson_val *v, int depth) {
  if (depth > 10)
    return false;
  size_t i, n;
  yyjson_val *val, *key;
  yyjson_arr_foreach(v, i, n, val) if (!shallow(val, depth + 1)) return false;
  yyjson_obj_foreach(v, i, n, key,
                     val) if (!shallow(val, depth + 1)) return false;
  return true;
}
static bool valid_set(yyjson_val *a) {
  if (!yyjson_is_arr(a) || yyjson_arr_size(a) > SONGS)
    return false;
  size_t i, n, j, m;
  yyjson_val *v, *clip;
  yyjson_arr_foreach(a, i, n, v) {
    const char *s = string(yyjson_obj_get(v, "title"), 192);
    yyjson_val *clips = yyjson_obj_get(v, "clips");
    if (!s || !yyjson_arr_size(clips) || yyjson_arr_size(clips) > 2048)
      return false;
    size_t units = 0;
    for (const unsigned char *p = (const unsigned char *)s; *p; p++)
      units += (*p < 128 || *p >= 192) + (*p >= 240);
    space(&s);
    if (!*s || units > 48)
      return false;
    yyjson_arr_foreach(clips, j, m, clip) if (!range_ok(clip)) return false;
  }
  return true;
}
static bool compact(yyjson_val *v, char *dest, size_t cap) {
  size_t len;
  char *json = yyjson_val_write(v, 0, &len);
  bool ok = json && len < cap;
  if (ok)
    memcpy(dest, json, len + 1);
  free(json);
  return ok;
}
static const char *unpack(yyjson_val *root, Session *s) {
  if (number(root, "format") != 1)
    return "Expected Musik project format 1";
  if (!shallow(root, 0))
    return "Project nested too deeply";
  const char *score = string(yyjson_obj_get(root, "score"), MAX_TEXT);
  if (!score)
    return "Missing draft or draft exceeds 16 KiB";
  strcpy(s->score, score);
  yyjson_val *sections = yyjson_obj_get(root, "sections"), *v;
  size_t i, n;
  if (!yyjson_is_arr(sections) || yyjson_arr_size(sections) > SECTIONS ||
      !compact(sections, s->sections, sizeof s->sections))
    return "Expected up to 128 sections (1 MiB)";
  yyjson_arr_foreach(sections, i, n, v) {
    const char *t = string(v, MAX_TEXT);
    if (!t || *parse(t))
      return "Unplayable saved section";
  }
  yyjson_val *songs = yyjson_obj_get(root, "setlist");
  strcpy(s->songs, "[]");
  if (songs &&
      (!valid_set(songs) || !compact(songs, s->songs, sizeof s->songs)))
    return "Invalid set list or exceeds 512 KiB";
  yyjson_val *a = yyjson_obj_get(root, "take"),
             *orig = yyjson_obj_get(root, "original");
  const char *why = decode(a, &s->edit, false, NULL);
  if (why)
    return why;
  if (!orig)
    s->original = s->edit;
  else {
    why = decode(yyjson_is_true(orig) ? a : orig, &s->original, true, NULL);
    if (why)
      return why;
    for (int k = 0; k < s->edit.count; k++) {
      Clip *c = &s->edit.clips[k];
      c->origin = 0;
      // A transferred recording normally has the same row at the same
      // index. Check it first before looking for a moved or copied row.
      for (int j = -1; j < s->original.count; j++) {
        int index = j < 0 ? k : j;
        if (index >= s->original.count)
          continue;
        Clip *o = &s->original.clips[index];
        if (o->offset == c->offset && o->key == c->key &&
            !strcmp(clip_text(&s->original, o), clip_text(&s->edit, c))) {
          c->origin = index;
          if (k == index)
            break;
        }
      }
    }
  }
  s->partial.count = s->partial.used = 0;
  return NULL;
}
const char *import_project(const char *path, Session *out) {
  SDL_IOStream *file = SDL_IOFromFile(path, "rb");
  if (!file)
    return "Cannot open project";
  Sint64 size = SDL_GetIOSize(file);
  char *buf = size > 0 && size <= 8000000 ? SDL_malloc((size_t)size) : NULL;
  yyjson_doc *doc = buf && SDL_ReadIO(file, buf, (size_t)size) == (size_t)size
                        ? yyjson_read(buf, (size_t)size, 0)
                        : NULL;
  SDL_CloseIO(file);
  SDL_free(buf);
  const char *why = doc ? unpack(yyjson_doc_get_root(doc), out)
                        : "Invalid JSON or file exceeds 8 MB";
  yyjson_doc_free(doc);
  return why;
}

static yyjson_doc *array_doc(const char *s) {
  if (!*s)
    s = "[]";
  return yyjson_read(s, strlen(s), 0);
}
int inspect_set(const char *json, Song *list, int index, Take *selection) {
  yyjson_doc *doc = array_doc(json);
  yyjson_val *a = yyjson_doc_get_root(doc), *v;
  int count = 0;
  size_t i, n;
  if (valid_set(a)) {
    yyjson_arr_foreach(a, i, n, v) {
      if (index >= 0 && (int)i != index)
        continue;
      Song *s = &list[i];
      SDL_zero(*s);
      strcpy(s->title, yyjson_get_str(yyjson_obj_get(v, "title")));
      const char *why = decode(yyjson_obj_get(v, "clips"), selection, false, s);
      if (why)
        SDL_strlcpy(s->issue, why, sizeof s->issue);
      else
        s->count = selection->count;
      count++;
    }
  }
  yyjson_doc_free(doc);
  return count;
}

static bool store_array(yyjson_mut_doc *doc, char *dest, size_t cap) {
  size_t len;
  char *json = yyjson_mut_write(doc, 0, &len);
  bool ok = json && len < cap;
  if (ok)
    memcpy(dest, json, len + 1);
  free(json);
  return ok;
}
static yyjson_mut_doc *editable(const char *src) {
  yyjson_doc *doc = array_doc(src);
  yyjson_mut_doc *copy = yyjson_doc_mut_copy(doc, NULL);
  yyjson_doc_free(doc);
  return copy;
}
// Work on a private copy. Publish all of a pack, or leave the list alone.
bool change_set(Session *s, int index, int move, const char *title,
                const Take *snapshot, const char *pack) {
  yyjson_mut_doc *doc = editable(s->songs);
  yyjson_mut_val *a = yyjson_mut_doc_get_root(doc);
  int size = (int)yyjson_mut_arr_size(a);
  bool ok = false;
  if (pack) {
    yyjson_doc *src = array_doc(pack);
    yyjson_val *items = yyjson_doc_get_root(src), *v;
    if (yyjson_is_obj(items))
      items = yyjson_obj_get(items, "songs");
    size_t i, n;
    ok = valid_set(items) && shallow(items, 0) &&
         yyjson_arr_size(items) + size <= SONGS;
    if (ok)
      yyjson_arr_foreach(items, i, n, v) ok =
          ok && yyjson_mut_arr_append(a, yyjson_val_mut_copy(doc, v));
    yyjson_doc_free(src);
  } else if (snapshot && size < SONGS && snapshot->count) {
    SDL_IOStream *io = SDL_IOFromDynamicMem();
    if (io && json_take(io, snapshot, false)) {
      void *buf = SDL_GetPointerProperty(
          SDL_GetIOProperties(io), SDL_PROP_IOSTREAM_DYNAMIC_MEMORY_POINTER,
          NULL);
      yyjson_doc *src = yyjson_read(buf, (size_t)SDL_GetIOSize(io), 0);
      yyjson_mut_val *song = yyjson_mut_obj(doc);
      ok = src && yyjson_mut_obj_add_str(doc, song, "title", title) &&
           yyjson_mut_obj_add_val(
               doc, song, "clips",
               yyjson_val_mut_copy(doc, yyjson_doc_get_root(src))) &&
           yyjson_mut_arr_append(a, song);
      yyjson_doc_free(src);
    }
    if (io)
      SDL_CloseIO(io);
  } else if (!snapshot && index >= 0 && index < size && index + move >= 0 &&
             index + move < size) {
    if (title)
      ok = yyjson_mut_obj_put(yyjson_mut_arr_get(a, index),
                              yyjson_mut_str(doc, "title"),
                              yyjson_mut_str(doc, title));
    else {
      yyjson_mut_val *v = yyjson_mut_arr_remove(a, index);
      ok = v && (!move || yyjson_mut_arr_insert(a, v, index + move));
    }
  }
  ok = ok && store_array(doc, s->songs, sizeof s->songs);
  yyjson_mut_doc_free(doc);
  return ok;
}
int section_names(const Session *s, char labels[][65]) {
  yyjson_doc *doc = array_doc(s->sections);
  yyjson_val *a = yyjson_doc_get_root(doc), *v;
  size_t i, n;
  int count = 0;
  yyjson_arr_foreach(a, i, n, v) {
    const char *score = string(v, MAX_TEXT);
    if (!score || i >= SECTIONS)
      break;
    const char *line = strchr(score, '\n');
    if (!strncmp(score, "tempo", 5) && line && line[1])
      score = line + 1;
    SDL_snprintf(labels[count++], 65, "%.*s",
                 (int)SDL_min(64, strcspn(score, "\r\n")), score);
  }
  yyjson_doc_free(doc);
  return count;
}
int section_at(const Session *s, int index, char *dest) {
  yyjson_doc *doc = array_doc(s->sections);
  yyjson_val *a = yyjson_doc_get_root(doc);
  int n = (int)yyjson_arr_size(a);
  if (index >= 0 && index < n) {
    const char *score = string(yyjson_arr_get(a, index), MAX_TEXT);
    if (score)
      strcpy(dest, score);
  }
  yyjson_doc_free(doc);
  return n;
}
bool add_section(Session *s, const char *score) {
  yyjson_mut_doc *doc = editable(s->sections);
  yyjson_mut_val *a = yyjson_mut_doc_get_root(doc);
  bool ok = yyjson_mut_arr_size(a) < SECTIONS &&
            yyjson_mut_arr_add_str(doc, a, score) &&
            store_array(doc, s->sections, sizeof s->sections);
  yyjson_mut_doc_free(doc);
  return ok;
}
