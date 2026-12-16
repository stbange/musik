#pragma once
#include "engine.h"
#include <SDL3/SDL.h>

enum { MAX_CLIPS = 128, MAX_BEATS = 100000, TAKE_RATE = 48000 };
typedef struct {
  Uint32 origin, beat, offset, span;
  Uint64 first, end;
  char source[MAX_TEXT + 1];
} Clip;
typedef struct {
  int count;
  Clip clips[MAX_CLIPS];
} Take;

typedef struct {
  Take original, edit, partial;
} Session;

bool save_session(const char *path, const Session *session);
bool load_session(const char *path, Session *session);
bool export_session(const char *path, const Take *edit, const Take *original);
bool shortened(const Session *session);
