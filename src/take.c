#include "take.h"
#include <string.h>

// The native checkpoint is length-prefixed. Never persist pointers, padding
// or parsed Score structs. The portable export uses the web project format.
static bool put_string(SDL_IOStream *out, const char *s) {
  size_t len = strlen(s);
  return SDL_WriteU32LE(out, (Uint32)len) && SDL_WriteIO(out, s, len) == len;
}
static bool get_string(SDL_IOStream *in, char *s, size_t capacity) {
  Uint32 len;
  if (!SDL_ReadU32LE(in, &len) || len >= capacity ||
      SDL_ReadIO(in, s, len) != len || memchr(s, 0, len))
    return false;
  s[len] = 0;
  return true;
}
static bool write_take(SDL_IOStream *out, const Take *take) {
  if (!SDL_WriteU32LE(out, take->count))
    return false;
  for (int i = 0; i < take->count; i++) {
    const Clip *c = &take->clips[i];
    size_t len = strlen(c->source);
    if (!SDL_WriteU32LE(out, c->origin) || !SDL_WriteU32LE(out, c->beat) ||
        !SDL_WriteU32LE(out, c->offset) || !SDL_WriteU32LE(out, c->span) ||
        !SDL_WriteU64LE(out, c->first) || !SDL_WriteU64LE(out, c->end) ||
        !SDL_WriteU32LE(out, (Uint32)len) ||
        SDL_WriteIO(out, c->source, len) != len ||
        !SDL_WriteU32LE(out, c->rate) || !SDL_WriteU32LE(out, c->passes) ||
        !SDL_WriteU8(out, c->entry | (c->revision << 1)) ||
        !put_string(out, c->part))
      return false;
  }
  return true;
}
static bool read_take(SDL_IOStream *in, Take *take, int originals, bool legacy,
                      bool recorded) {
  Uint32 n;
  if (!SDL_ReadU32LE(in, &n) || n > MAX_CLIPS)
    return false;
  take->count = (int)n;
  take->recorded = recorded;
  for (int i = 0; i < take->count; i++) {
    Clip *c = &take->clips[i];
    Uint32 len;
    if (!SDL_ReadU32LE(in, &c->origin) || !SDL_ReadU32LE(in, &c->beat) ||
        !SDL_ReadU32LE(in, &c->offset) || !SDL_ReadU32LE(in, &c->span) ||
        !SDL_ReadU64LE(in, &c->first) || !SDL_ReadU64LE(in, &c->end) ||
        !SDL_ReadU32LE(in, &len) || len > MAX_TEXT || !len ||
        SDL_ReadIO(in, c->source, len) != len || memchr(c->source, 0, len))
      return false;
    c->source[len] = 0;
    c->rate = TAKE_RATE;
    c->passes = 0;
    c->part[0] = 0;
    Uint8 entry = 0;
    if (!legacy &&
        (!SDL_ReadU32LE(in, &c->rate) || !SDL_ReadU32LE(in, &c->passes) ||
         c->passes > n - i || !SDL_ReadU8(in, &entry) ||
         !get_string(in, c->part, sizeof c->part)))
      return false;
    c->entry = entry & 1;
    c->revision = entry & 2;
    if (!c->span || c->span > MAX_BEATS || c->offset > 10000000 ||
        c->beat > INT32_MAX ||
        (c->rate &&
         (c->rate < 8000 || c->rate > 192000 || c->first >= c->end)) ||
        c->end > 9007199254740991ULL || *parse(c->source))
      return false;
    if (originals >= 0) {
      if (c->origin >= (Uint32)originals)
        return false;
    } else if (c->origin != (Uint32)i || (i && recorded &&
                                          ((c->rate && c->first != c[-1].end) ||
                                           c->beat != c[-1].beat + c[-1].span)))
      return false;
  }
  return true;
}
static void *data(SDL_IOStream *io) {
  return SDL_GetPointerProperty(SDL_GetIOProperties(io),
                                SDL_PROP_IOSTREAM_DYNAMIC_MEMORY_POINTER, NULL);
}
static bool publish(SDL_IOStream *io, const char *path) {
  char tmp[4096];
  int len = SDL_snprintf(tmp, sizeof tmp, "%s.tmp", path);
  return len > 0 && len < (int)sizeof tmp &&
         SDL_SaveFile(tmp, data(io), (size_t)SDL_GetIOSize(io)) &&
         SDL_RenamePath(tmp, path);
}
bool save_session(const char *path, const Session *s) {
  SDL_IOStream *out = SDL_IOFromDynamicMem();
  if (!out)
    return false;
  bool ok = SDL_WriteU32LE(out, 2) && SDL_WriteU8(out, s->original.recorded) &&
            write_take(out, &s->original) && write_take(out, &s->edit) &&
            write_take(out, &s->partial) && put_string(out, s->score) &&
            put_string(out, s->sections) && put_string(out, s->songs) &&
            SDL_WriteU32LE(
                out, SDL_crc32(0, data(out), (size_t)SDL_GetIOSize(out))) &&
            publish(out, path);
  SDL_CloseIO(out);
  return ok;
}
// Called before parsing the initial draft. A failed read never becomes a
// partially loaded project, and the caller protects the unreadable file.
bool load_session(const char *path, Session *s) {
  SDL_IOStream *file = SDL_IOFromFile(path, "rb");
  if (!file)
    return false;
  Sint64 len = SDL_GetIOSize(file);
  void *buf = len >= 20 && len <= (Sint64)sizeof(Session) + 4096
                  ? SDL_malloc((size_t)len)
                  : NULL;
  SDL_IOStream *in = buf && SDL_ReadIO(file, buf, (size_t)len) == (size_t)len
                         ? SDL_IOFromConstMem(buf, (size_t)len)
                         : NULL;
  SDL_CloseIO(file);
  s->score[0] = s->sections[0] = s->songs[0] = 0;
  Uint8 recorded = 1;
  Uint32 version, sum;
  bool ok = in && SDL_ReadU32LE(in, &version) &&
            ((version == 2 && SDL_ReadU8(in, &recorded)) || version == 1) &&
            read_take(in, &s->original, -1, version == 1, recorded) &&
            read_take(in, &s->edit, s->original.count, version == 1, false) &&
            read_take(in, &s->partial, -1, version == 1, true) &&
            (version == 1 || (get_string(in, s->score, sizeof s->score) &&
                              get_string(in, s->sections, sizeof s->sections) &&
                              get_string(in, s->songs, sizeof s->songs))) &&
            SDL_ReadU32LE(in, &sum) && SDL_TellIO(in) == len &&
            sum == SDL_crc32(0, buf, (size_t)len - 4);
  if (in)
    SDL_CloseIO(in);
  SDL_free(buf);
  if (!ok)
    SDL_memset(s, 0, sizeof *s);
  return ok;
}
static bool quoted(SDL_IOStream *out, const char *str) {
  if (!SDL_WriteU8(out, '"'))
    return false;
  for (const unsigned char *p = (const unsigned char *)str; *p; p++) {
    if (*p < 32 || *p == '"' || *p == '\\') {
      if (SDL_IOprintf(out, "\\u%04x", (unsigned)*p) != 6)
        return false;
    } else if (!SDL_WriteU8(out, *p))
      return false;
  }
  return SDL_WriteU8(out, '"');
}
bool json_take(SDL_IOStream *out, const Take *take, bool original) {
  if (!SDL_WriteU8(out, '['))
    return false;
  for (int i = 0; i < take->count; i++) {
    const Clip *c = &take->clips[i];
    if (!SDL_IOprintf(out, "%s{\"offset\":%u,\"span\":%u,\"text\":",
                      i ? "," : "", c->offset, c->span) ||
        !quoted(out, c->source))
      return false;
    if (c->revision && !SDL_IOprintf(out, ",\"revision\":true"))
      return false;
    if (c->entry && !SDL_IOprintf(out, ",\"entry\":true"))
      return false;
    if (c->part[0] &&
        (!SDL_IOprintf(out, ",\"part\":") || !quoted(out, c->part)))
      return false;
    if (original && !SDL_IOprintf(out, ",\"beat\":%u", c->beat))
      return false;
    if (original && c->rate &&
        !SDL_IOprintf(out,
                      ",\"firstFrame\":%" SDL_PRIu64
                      ",\"endFrame\":%" SDL_PRIu64 ",\"sampleRate\":%d",
                      c->first, c->end, (int)c->rate))
      return false;
    if (c->passes)
      i += c->passes - 1;
    if (!SDL_WriteU8(out, '}'))
      return false;
  }
  return SDL_WriteU8(out, ']');
}
static bool write_project(const char *path, const Take *edit,
                          const Take *original, const char *score,
                          const char *sections, const char *songs) {
  SDL_IOStream *out = SDL_IOFromDynamicMem();
  if (!out)
    return false;
  bool ok = SDL_IOprintf(
                out, "{\"format\":1,\"sections\":%s,\"setlist\":%s,\"score\":",
                *sections ? sections : "[]", *songs ? songs : "[]") &&
            quoted(out, score) && SDL_IOprintf(out, ",\"take\":") &&
            json_take(out, edit, false) &&
            (!original->recorded || !original->count ||
             (SDL_IOprintf(out, ",\"original\":") &&
              json_take(out, original, true))) &&
            SDL_WriteU8(out, '}') && SDL_GetIOSize(out) <= 8000000 &&
            publish(out, path);
  SDL_CloseIO(out);
  return ok;
}
bool export_session(const char *path, const Take *edit, const Take *original) {
  return edit->count &&
         write_project(path, edit, original, edit->clips[0].source, "", "");
}
bool export_project(const char *path, const Session *s, const char *score) {
  return write_project(path, &s->edit, &s->original, score, s->sections,
                       s->songs);
}
bool shortened(const Session *s) {
  if (s->edit.count != s->original.count)
    return false;
  bool trim = false;
  for (int i = 0; i < s->edit.count; i++) {
    const Clip *a = &s->edit.clips[i], *b = &s->original.clips[i];
    if (a->origin != b->origin || a->offset != b->offset ||
        strcmp(a->source, b->source) || a->span > b->span)
      return false;
    if (a->span < b->span) {
      if (!i || i == s->edit.count - 1)
        return false;
      trim = true;
    }
  }
  return trim;
}
