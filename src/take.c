#include "take.h"
#include <string.h>

// The native checkpoint is length-prefixed. Never persist pointers, padding
// or parsed Score structs. The portable export uses the web project format.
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
        SDL_WriteIO(out, c->source, len) != len)
      return false;
  }
  return true;
}
static bool read_take(SDL_IOStream *in, Take *take, int originals) {
  Uint32 n;
  if (!SDL_ReadU32LE(in, &n) || n > MAX_CLIPS)
    return false;
  take->count = (int)n;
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
    if (!c->span || c->span > MAX_BEATS || c->offset > 10000000 ||
        c->beat > INT32_MAX || c->first >= c->end ||
        c->end > 9007199254740991ULL || *parse(c->source))
      return false;
    if (originals >= 0) {
      if (c->origin >= (Uint32)originals)
        return false;
    } else if (c->origin != (Uint32)i ||
               (i &&
                (c->first != c[-1].end || c->beat != c[-1].beat + c[-1].span)))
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
  bool ok = SDL_WriteU32LE(out, 1) && write_take(out, &s->original) &&
            write_take(out, &s->edit) && write_take(out, &s->partial) &&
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
  void *buf = len >= 20 && len <= 3 * MAX_CLIPS * (MAX_TEXT + 36) + 20
                  ? SDL_malloc((size_t)len)
                  : NULL;
  SDL_IOStream *in = buf && SDL_ReadIO(file, buf, (size_t)len) == (size_t)len
                         ? SDL_IOFromConstMem(buf, (size_t)len)
                         : NULL;
  SDL_CloseIO(file);
  Uint32 version, sum;
  bool ok = in && SDL_ReadU32LE(in, &version) && version == 1 &&
            read_take(in, &s->original, -1) &&
            read_take(in, &s->edit, s->original.count) &&
            read_take(in, &s->partial, -1) && SDL_ReadU32LE(in, &sum) &&
            SDL_TellIO(in) == len && sum == SDL_crc32(0, buf, (size_t)len - 4);
  if (in)
    SDL_CloseIO(in);
  SDL_free(buf);
  if (!ok)
    s->original.count = s->edit.count = s->partial.count = 0;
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
static bool json_take(SDL_IOStream *out, const Take *take, bool original) {
  if (!SDL_WriteU8(out, '['))
    return false;
  for (int i = 0; i < take->count; i++) {
    const Clip *c = &take->clips[i];
    if (!SDL_IOprintf(out, "%s{\"offset\":%u,\"span\":%u,\"text\":",
                      i ? "," : "", c->offset, c->span) ||
        !quoted(out, c->source))
      return false;
    if (original &&
        !SDL_IOprintf(out,
                      ",\"beat\":%u,\"firstFrame\":%" SDL_PRIu64
                      ",\"endFrame\":%" SDL_PRIu64 ",\"sampleRate\":%d",
                      c->beat, c->first, c->end, TAKE_RATE))
      return false;
    if (!SDL_WriteU8(out, '}'))
      return false;
  }
  return SDL_WriteU8(out, ']');
}
bool export_session(const char *path, const Take *edit, const Take *original) {
  if (!edit->count)
    return false;
  SDL_IOStream *out = SDL_IOFromDynamicMem();
  if (!out)
    return false;
  bool ok = SDL_IOprintf(out, "{\"format\":1,\"sections\":[],\"score\":") &&
            quoted(out, edit->clips[0].source) &&
            SDL_IOprintf(out, ",\"take\":") && json_take(out, edit, false) &&
            SDL_IOprintf(out, ",\"original\":") &&
            json_take(out, original, true) && SDL_WriteU8(out, '}') &&
            SDL_GetIOSize(out) <= 8000000 && publish(out, path);
  SDL_CloseIO(out);
  return ok;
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
