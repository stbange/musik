#pragma once
#include <stdbool.h>
#include <stdint.h>
#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#define API EMSCRIPTEN_KEEPALIVE
#else
#define API
#endif
enum { TRACKS = 12, STEPS = 64, PRESETS = 160, MAX_TEXT = 16384, BLOCK = 2048 };
typedef struct {
  char name[24];
  float attack, decay, tone, ratio, spread, send, gain;
  int kind, sample;
} Preset;
typedef struct {
  int from, to, note[4], count;
} Cell;
typedef struct {
  int wave, attack, decay, sustain, release;
  int cutoff, resonance, pan, time, feedback, mix, room;
  bool high, fixedPan, mute, solo;
} Sound;
typedef struct {
  Sound sound;
  int soundStart, soundEnd;
  int preset, length, division, gain, chance, start, end, name, close;
  int transpose, at; // at is zero-based in beats, -1 loops.
  // Linked layers point at the definition for voice and cell edits.
  int link, fade, target;
  Cell cells[STEPS];
} Track;
typedef struct {
  int tempo, tempoPos, count, seed;
  Track rows[TRACKS];
} Score;
extern Preset bank[PRESETS];
extern Score draft, active;
extern int total;
API int setup(const char *text, int hz);
API int sample_add(const char *entry, const unsigned char *wav, int size);
API const char *parse(const char *source);
// field(-1, -1, 3) counts definitions, field(-1, i, 3) locates name i.
// Row keys 11 through 13 are the one-based definition index (0 for a
// literal), volume ramp duration in beats and destination volume.
// Row keys 14 and 15 delimit sound modifiers, excluding comments.
// Cell keys 0 and 1 return source offsets. Keys 2 through 5 return
// transposed MIDI pitches in written chord order, or -1 for a missing tone.
API int field(int row, int cell, int key);
// A revision keeps phase, a section seeks and a song also fades the old mix.
enum { REVISION = 0, SECTION = 1, SONG = 2 };
API void commit(int id, int restart, int offset);
API void cancel(void);
API int frames_left(void);
API void stop(void);
API float *render(int n);
// state(6) gives the rows attacked in the last render. state(7) keeps
// the trigger indication until each row reaches its next cell.
API int state(int key);
API double phase(void);
API double pulse(void);
API char *input(void);
int attack_slot(int row);
API int meeting_ticks(void);
API int evidence(void);
