#pragma once
#include "engine.h"
#include <SDL3/SDL.h>

enum { MAX_CLIPS = 128, MAX_BEATS = 100000, TAKE_RATE = 48000 };
typedef struct {
  Uint32 origin, beat, offset, span;
  Uint64 first, end;
  Uint32 rate, passes;
  bool entry, revision;
  char part[256];
  char source[MAX_TEXT + 1];
} Clip;
typedef struct {
  int count;
  bool recorded;
  Clip clips[MAX_CLIPS];
} Take;

typedef struct {
  Take original, edit, partial;
  char score[MAX_TEXT + 1], sections[1048577], songs[524289];
} Session;

bool save_session(const char *path, const Session *session);
bool load_session(const char *path, Session *session);
bool export_session(const char *path, const Take *edit, const Take *original);
bool shortened(const Session *session);

bool export_project(const char *path, const Session *s, const char *score);
bool json_take(SDL_IOStream *out, const Take *take, bool original);
