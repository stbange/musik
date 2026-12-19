#pragma once
#include "engine.h"
#include <SDL3/SDL.h>

// A set can span many songs. Retain at least the previous 128 full-length
// scores even when every one is unique.
enum {
  SONG_PASSES = 128,
  MAX_CLIPS = 2048,
  TAKE_BYTES = SONG_PASSES * (MAX_TEXT + 1),
  MAX_BEATS = 100000,
  TAKE_RATE = 48000
};
typedef struct {
  Uint32 origin, beat, offset, span;
  Uint64 first, end;
  Uint32 rate, passes;
  bool entry, revision;
  char part[256];
  Uint32 source, key; // Offset into the owning take and a lookup hint.
} Clip;
typedef struct {
  int count;
  bool recorded;
  Uint32 used;
  Clip clips[MAX_CLIPS];
  char sources[TAKE_BYTES];
} Take;

typedef struct {
  Take original, edit, partial;
  char score[MAX_TEXT + 1], sections[1048577], songs[524289];
} Session;

static inline const char *clip_text(const Take *t, const Clip *c) {
  return t->sources + c->source;
}
bool store_prepared(Take *t, Clip *c, const char *source, Uint32 key);
bool store_source(Take *t, Clip *c, const char *source);
// Rebuild after a replacement or deletion. The undo copy owns the old bytes.
bool repack(Take *t, const Take *before, int index, const char *replacement);
typedef enum { KEEP_BOTH, ACCEPT_CAPTURE, DISCARD_CAPTURE } SaveMode;
bool save_session(const char *path, const Session *session, SaveMode mode);
bool load_session(const char *path, Session *session);
bool export_session(const char *path, const Take *edit, const Take *original);
bool shortened(const Session *session);

bool export_project(const char *path, const Session *s, const char *score);
bool json_take(SDL_IOStream *out, const Take *take, bool original);
