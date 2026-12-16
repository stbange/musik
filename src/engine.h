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
enum { CUTOFF, PAN, LEVEL, ROOM, LANES };
enum { PASS_RULE = LANES, PITCH_RULE, RULES };
enum { LINE = 1, EASE, SINE, TRIANGLE };
enum { REVERSE = 1, ROTATE, SHUFFLE, SKIP };
typedef struct {
  int from, to, beats, shape;
} Lane;
typedef struct {
  Lane lanes[LANES];
  int ruleStart[RULES], ruleEnd[RULES];
  int motionStart, motionEnd, every, transform, choices, picks[8];
  Sound sound;
  int soundStart, soundEnd;
  int preset, length, division, gain, chance, start, end, name, close;
  int transpose, at; // at is zero-based in beats, -1 loops.
  // Linked layers point at the definition for voice and cell edits.
  int link, fade, target;
  Cell cells[STEPS];
} Track;
typedef struct {
  int tempo, tempoPos, count, seed, seedPos;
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
// Row keys 16 and 17 delimit the automation and variation suffix.
// Cell key 16 takes an absolute layer step and returns the source slot
// plus 64 * (chosen shift + 12), or -1 for a skipped pass.
// Cell keys 0 and 1 return source offsets. Keys 2 through 5 return
// transposed MIDI pitches in written chord order, or -1 for a missing tone.
API int field(int row, int cell, int key);
// A revision keeps phase, a section seeks and a song also fades the old mix.
enum { REVISION = 0, SECTION = 1, SONG = 2 };
API void commit(int id, int restart, int offset);
// Queue an already validated immutable snapshot without touching the editor.
void commit_score(const Score *score, int id, int restart, int offset);
API void cancel(void);
API int frames_left(void);
API void stop(void);
API float *render(int n);
// state(6) gives the rows attacked in the last render. state(7) keeps
// the trigger indication until each row reaches its next cell.
// state(8 + row) returns the playing source cell after transformations.
API int state(int key);
API double phase(void);
API double pulse(void);
API char *input(void);
int gate_steps(const Track *t, int slot);
int attack_slot(int row);
int attack_shift(int row);
API int meeting_ticks(void);
API int evidence(void);

// Latest note of the active revision producing signal in this block.
int heard_step(int row, int *slot, int *shift);
enum { SWEEP = 13, TURN, REPEAT_BAR };
enum {
  WAITING,
  LISTENING,
  SAVED_BAR,
  DIFFERENT_BAR,
  NEED_VARIATION,
  NEED_RESTART,
  PASSED,
  NEED_RULE,
  MISSED_SWEEP
};
API int rehearse(int goal, int session);
