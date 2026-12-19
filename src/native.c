#include "catalog.h"
#include "project.h"
#include <SDL3/SDL.h>
#include <SDL3/SDL_main.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

extern int stage(const char *, const char *);
extern SDL_Window *stage_window(void);
extern void draw(int, int, double, double, double, double, double);
extern void dark_stage(void);
extern void set_panel(SDL_Surface *, int);
extern int lessons(const char *);
extern const char *lesson(int, int, int);

static SDL_AudioStream *stream;
static SDL_Window *desk;
static SDL_Renderer *renderer;
static char text[MAX_TEXT + 1], previous[MAX_TEXT + 1], status[128];
static int inspector = -1;
static int cursor, last_cursor, revision;
static bool running, visible, black, still;
static const char *error;
static int level = 1, hint, progress;
static bool retry;
// Written under the SDL stream lock. Only the UI thread runs Lua.
static int observed, training_since, edited_queue, raised, session_id = 1,
                                                           drill;

// At most one live and one pending revision exist. Keep only musical
// tokens for the projector, so a draft, file path or comment can't appear.
typedef struct {
  int length, division, at;
  bool varied;
  int start[STEPS], width[STEPS];
  char line[STEPS * 16 + 256]; // four pitches per cell, voice and modifiers
} Caption;
typedef struct {
  int id, count, tempo;
  Uint32 key;
  Caption rows[TRACKS];
  char source[MAX_TEXT + 1];
} Display;
static Display displays[2];
typedef struct {
  Display display;
  Score score;
  int mode, offset, span, placement;
} Cue;
// One immutable compilation per distinct source in the frozen timeline.
// Slots keep separate ids and timing even when they share the same notes.
typedef struct {
  Score score;
  char source[];
} Version;
typedef struct {
  Version *version;
  int id, mode, offset, span, placement;
  bool owner;
} ReplayClip;
static ReplayClip plan[MAX_CLIPS];
static Display replay_caption;
static void build_display(Display *, const char *, const Score *, int);
// The UI prepares the spare bank while the mixer owns the live and queued
// songs. Only pointer swaps and precompiled cues cross a beat boundary.
typedef struct {
  Cue cues[SONG_PASSES];
  char title[193];
  int count, resume_at;
} SongPlan;
static SongPlan banks[3], *live_song, *pending_song;
static int song_clip, song_beat;
static bool preview;
static char project_path[4096], favorites[4096];
static Session take;
static Take capture, undo;
static bool timeline, can_undo, replacing, protected_save, save_failed;
static SDL_Keycode discard;
static int selected;
static char checkpoint[4096], portable[4096], rescue[4096];
// The audio callback owns these counters under SDL's stream lock.
static bool recording, saturated, replaying, finished, text_limit;
static int plan_count, playing_clip, clip_beat, last_version, layers, reset_id;
static Uint64 frames;
static bool bridge;
static void finish_take(bool interrupted);
static void poll_transport(void);
static void replay(void);
static void toggle_record(void);
static void timeline_key(SDL_Keycode code);
static void draw_timeline(int id);
static int playSlots[TRACKS];
static SDL_Surface *panel;
static SDL_Renderer *ink;
static bool hide_code;

static Display *published(int id) {
  if (replaying && plan_count) {
    int index = id - plan[0].id;
    if (index >= 0 && index < plan_count) {
      const Version *v = plan[index].version;
      if (replay_caption.id != id)
        build_display(&replay_caption, v->source, &v->score, id);
      return &replay_caption;
    }
    return NULL;
  }
  if (live_song) {
    int index = id - live_song->cues[0].display.id;
    if (index >= 0 && index < live_song->count)
      return &live_song->cues[index].display;
  }
  for (int i = 0; i < 2; i++)
    if (id && displays[i].id == id)
      return &displays[i];
  return NULL;
}

static void build_display(Display *d, const char *text, const Score *score,
                          int id) {
  strcpy(d->source, text);
  d->key = SDL_crc32(0, text, strlen(text) + 1);
  d->id = id;
  d->count = score->count;
  d->tempo = score->tempo;
  for (int i = 0; i < d->count; i++) {
    const Track *r = &score->rows[i];
    Caption *c = &d->rows[i];
    c->division = r->division;
    c->length = r->length;
    c->at = r->at;
    c->varied = r->every != 0;
    int n =
        SDL_snprintf(c->line, sizeof c->line, "%s  [", bank[r->preset].name);
    for (int j = 0; j < r->length; j++) {
      const Cell *cell = &r->cells[j];
      if (j)
        c->line[n++] = ' ';
      c->start[j] = n;
      c->width[j] = cell->to - cell->from;
      memcpy(c->line + n, text + cell->from, c->width[j]);
      n += c->width[j];
    }
    c->line[n++] = ']';
    c->line[n] = 0;
    if (r->division != 1)
      n += SDL_snprintf(c->line + n, sizeof c->line - n, " step 1/%d",
                        r->division);
    if (r->gain != 100 || r->fade)
      n += SDL_snprintf(c->line + n, sizeof c->line - n, " vol %d", r->gain);
    if (r->fade)
      n += SDL_snprintf(c->line + n, sizeof c->line - n, " to %d over %d",
                        r->target, r->fade);
    if (r->chance != 100)
      n += SDL_snprintf(c->line + n, sizeof c->line - n, " chance %d",
                        r->chance);
    if (r->transpose)
      n += SDL_snprintf(c->line + n, sizeof c->line - n, " transpose %d",
                        r->transpose);
    if (r->at >= 0)
      n += SDL_snprintf(c->line + n, sizeof c->line - n, " at %d.%d",
                        r->at / 4 + 1, r->at % 4 + 1);
    int last = r->motionEnd > r->motionStart ? r->motionEnd : r->soundEnd;
    if (last > r->soundStart)
      SDL_snprintf(c->line + n, sizeof c->line - n, " %.*s",
                   last - r->soundStart, text + r->soundStart);
  }
}

static void captions(int w, int h, int id, int beat, double pos, int triggers) {
  static int previous_id, previous_tick, previous_mask, previous_w, previous_h;
  SDL_LockAudioStream(stream);
  Display *d = hide_code ? NULL : published(id);
  SDL_UnlockAudioStream(stream);
  if (!d) {
    if (previous_id)
      set_panel(NULL, 0);
    previous_id = 0;
    return;
  }
  // The grid changes at most twelve times a beat. Avoid drawing and
  // uploading a fresh texture for every frame of the landscape.
  int tick = (int)(pos * 12);
  if (previous_id == id && previous_tick == tick && previous_mask == triggers &&
      previous_w == w && previous_h == h)
    return;
  previous_id = id;
  previous_tick = tick;
  previous_mask = triggers;
  previous_w = w;
  previous_h = h;
  if (!panel) {
    panel = SDL_CreateSurface(640, (TRACKS + 1) * 16, SDL_PIXELFORMAT_RGBA32);
    if (panel)
      ink = SDL_CreateSoftwareRenderer(panel);
  }
  if (!ink)
    return;
  int scale = SDL_max(1, SDL_min(w / 500, h / 240));
  int chars = SDL_clamp((w / scale - 40) / 8, 1, 76);
  SDL_SetRenderDrawColor(ink, 0, 0, 0, 0);
  SDL_RenderClear(ink);
  int top = (TRACKS - d->count) * 16;
  SDL_SetRenderDrawColor(ink, 114, 238, 211, 255);
  SDL_RenderDebugTextFormat(ink, 8, top + 3, "%02d.%d  /  %d BPM", beat / 4 + 1,
                            beat % 4 + 1, d->tempo);
  for (int i = 0; i < d->count; i++) {
    Caption *c = &d->rows[i];
    int slot = c->at < 0     ? (int)(pos * c->division) % c->length
               : pos < c->at ? -1
                             : (int)((pos - c->at) * c->division);
    if (c->varied)
      slot = playSlots[i];
    bool active = slot >= 0 && slot < c->length;
    int shift =
        active ? SDL_max(0, c->start[slot] + c->width[slot] - chars) : 0;
    int y = top + (i + 1) * 16;
    SDL_FRect bg = {0, y, 16 + 8 * SDL_min(chars, (int)strlen(c->line) - shift),
                    14};
    SDL_SetRenderDrawColor(ink, 13, 14, 31, 255);
    SDL_RenderFillRect(ink, &bg);
    if (active) {
      SDL_FRect mark = {8 + (c->start[slot] - shift) * 8, y, c->width[slot] * 8,
                        14};
      SDL_SetRenderDrawColor(ink, 34, 99, 108, 255);
      SDL_RenderFillRect(ink, &mark);
      if (triggers & (1 << i)) {
        mark.y += 12;
        mark.h = 2;
        SDL_SetRenderDrawColor(ink, 255, 181, 139, 255);
        SDL_RenderFillRect(ink, &mark);
      }
    }
    SDL_SetRenderDrawColor(ink, active ? 255 : 172, active ? 255 : 180, 255,
                           255);
    SDL_RenderDebugTextFormat(ink, 8, y + 3, "%.*s", chars, c->line + shift);
  }
  SDL_RenderPresent(ink);
  set_panel(panel, scale);
}

static void launch(bool restart) {
  if (replaying) {
    strcpy(status, "F5 stops replay before a live launch.");
    return;
  }
  if (*error)
    return;
  SDL_LockAudioStream(stream);
  Display *pending = &displays[displays[0].id == state(0)];
  bool starting = !running;
  pending_song = NULL;
  commit(++revision, starting || restart, 0);
  reset_id = restart ? revision : 0;
  build_display(pending, text, &draft, revision);
  if (!running) {
    training_since = revision;
    session_id++;
    drill = 0;
  } else {
    for (int i = 0; i < active.count; i++) {
      Track *r = &active.rows[i];
      if (retry ||
          (!strcmp(bank[r->preset].name, "glass") && r->length >= 3 &&
           r->cells[2].count > 0 && r->cells[2].note[0] + r->transpose == 74))
        raised = revision;
    }
  }
  running = true;
  SDL_UnlockAudioStream(stream);
  // Revisions keep the stream running. Do not reacquire the device lock.
  if (starting)
    SDL_ResumeAudioStreamDevice(stream);
}
static void release_plan(void) {
  for (int i = 0; i < plan_count; i++)
    if (plan[i].owner)
      SDL_free(plan[i].version);
  plan_count = 0;
}
static bool compile_clip(ReplayClip *q, const char *source) {
  if (*parse(source))
    return false;
  size_t len = strlen(source) + 1;
  q->version = SDL_malloc(sizeof(Version) + len);
  if (!q->version)
    return false;
  q->owner = true;
  q->version->score = draft;
  memcpy(q->version->source, source, len);
  return true;
}
static void halt(void) {
  if (recording)
    finish_take(false);
  SDL_PauseAudioStreamDevice(stream);
  SDL_LockAudioStream(stream);
  stop();
  running = replaying = finished = preview = false;
  live_song = pending_song = NULL;
  layers = last_version = 0;
  frames = 0;
  SDL_ClearAudioStream(stream);
  SDL_UnlockAudioStream(stream);
  release_plan();
  error = parse(text);
}
static void schedule_clip(int index, int beat) {
  playing_clip = index;
  clip_beat = beat;
  ReplayClip *c = &plan[index];
  commit_score(&c->version->score, c->id, c->mode, c->offset);
}

static void record_beat(int id, Uint64 first, Uint64 end) {
  Clip *last = capture.count ? &capture.clips[capture.count - 1] : NULL;
  if (!last || last_version != id) {
    if (capture.count == MAX_CLIPS || state(3) > 10000000) {
      saturated = true;
      return;
    }
    last = &capture.clips[capture.count];
    SDL_zero(*last);
    Display *d = published(id);
    if (!store_prepared(&capture, last, d->source, d->key)) {
      text_limit = saturated = true;
      return;
    }
    last->rate = TAKE_RATE;
    last->entry = live_song && live_song->cues[song_clip].mode == SONG;
    last->origin = capture.count++;
    last->revision = !last->entry && capture.count > 1 && state(3) > 0;
    last->beat = state(2);
    last->offset = state(3);
    last->first = first;
    last->span = 0;
  }
  if (last->span == MAX_BEATS) {
    saturated = true;
    return;
  }
  last->span++;
  last->end = end;
}

static int layer_count(int mask) {
  int n = 0;
  for (; mask; mask &= mask - 1)
    n++;
  return n;
}
// Render to (but never past) the next beat. At a boundary the next sample
// belongs to the new beat, including when a tempo change leaves a remainder.
static float *mix_block(int *length) {
  int left = frames_left();
  bool boundary = left == 0;
  if (boundary && !replaying) {
    int next_beat = state(0) ? state(2) + 1 : 0;
    if (state(1)) {
      live_song = pending_song;
      pending_song = NULL;
      song_clip = 0;
      song_beat = next_beat;
    } else if (live_song && song_clip + 1 < live_song->count &&
               next_beat - song_beat == live_song->cues[song_clip].span) {
      Cue *c = &live_song->cues[++song_clip];
      song_beat = next_beat;
      commit_score(&c->score, c->display.id, c->mode, c->offset);
    }
  }
  if (replaying && boundary && state(0) &&
      state(2) + 1 - clip_beat == plan[playing_clip].span) {
    if (playing_clip + 1 == plan_count) {
      finished = true;
      return NULL;
    }
    schedule_clip(playing_clip + 1, state(2) + 1);
  }
  if (left && left < *length)
    *length = left;
  float *samples = render(*length);
  int id = state(0), attacks = state(6);
  if (boundary && id) {
    if (recording && !saturated)
      record_beat(id, frames, frames + *length + frames_left());
    if (!replaying && level == 17 && id > training_since && id == reset_id &&
        last_version && id != last_version && layers &&
        layer_count(attacks) > layer_count(layers))
      observed |= 1 << 16;
    layers = 0;
    last_version = id;
  }
  frames += *length;
  layers |= attacks;
  if (replaying) {
    ReplayClip *c = &plan[playing_clip];
    if (!preview && level == 16 && id > training_since &&
        (attacks & c->placement))
      observed |= 1 << 15;
    if (playing_clip == plan_count - 1 && state(2) - clip_beat == c->span - 1) {
      int remaining = frames_left();
      for (int i = 0; i < *length && remaining + i < 128; i++) {
        float gain = (remaining + i + 1) / 128.f;
        int j = 2 * (*length - i - 1);
        samples[j] *= gain;
        samples[j + 1] *= gain;
      }
    }
  } else if (!live_song && id > training_since) {
    if (level >= SWEEP && level <= REPEAT_BAR) {
      drill = rehearse(level, session_id);
      if (drill == PASSED)
        observed |= 1 << (level - 1);
    }
    observed |= evidence() & (id == raised ? ~0 : ~1);
    if (id == edited_queue)
      observed |= 4;
  }
  return samples;
}
static void SDLCALL mix(void *data, SDL_AudioStream *s, int needed,
                        int total_bytes) {
  (void)data;
  (void)total_bytes;
  int remain = (needed + 7) / 8;
  while (remain > 0 && !finished) {
    int n = SDL_min(remain, BLOCK);
    float *out = mix_block(&n);
    if (!out)
      break;
    SDL_PutAudioStreamData(s, out, n * 8);
    remain -= n;
  }
}

static bool checkpoint_take(SaveMode mode) {
  strcpy(take.score, text);
  if (!*take.sections)
    strcpy(take.sections, "[]");
  save_failed = protected_save || !checkpoint[0] ||
                !save_session(checkpoint, &take, mode);
  return !save_failed;
}
static void save_take(void) { checkpoint_take(KEEP_BOTH); }
static void open_take(void) {
#ifdef UNIT_HOST
  char *dir = SDL_GetPrefPath("Musik", "OrbitTests");
#else
  char *dir = SDL_GetPrefPath("Musik", "Orbit");
#endif
  if (!dir)
    return;
  SDL_snprintf(checkpoint, sizeof checkpoint, "%stimeline.mtk", dir);
  SDL_snprintf(portable, sizeof portable, "%stake.musik.json", dir);
  SDL_snprintf(rescue, sizeof rescue, "%sinterrupted.musik.json", dir);
  SDL_snprintf(project_path, sizeof project_path, "%sproject.musik.json", dir);
  SDL_snprintf(favorites, sizeof favorites, "%sfavorites.txt", dir);
  SDL_free(dir);
  SDL_PathInfo info;
  protected_save =
      SDL_GetPathInfo(checkpoint, &info) && !load_session(checkpoint, &take);
  timeline = take.partial.count || protected_save;
}
// The mixer appends immutable strings and only extends the last clip.
// Snapshot the tail under the lock, then copy sealed rows and bytes outside
// it. Only the UI can start the next capture and recycle this storage.
static bool snapshot_take(bool close) {
  Take *partial = &take.partial;
  int old = partial->count;
  SDL_LockAudioStream(stream);
  int n = capture.count;
  Uint32 used = capture.used;
  bool full = saturated;
  bool due =
      n && (close || full || old != n ||
            capture.clips[n - 1].span / 4 != partial->clips[n - 1].span / 4);
  if (due)
    partial->clips[n - 1] = capture.clips[n - 1];
  if (close || full)
    recording = false;
  SDL_UnlockAudioStream(stream);
  if (due) {
    int first = old ? old - 1 : 0;
    if (n - 1 > first)
      memcpy(partial->clips + first, capture.clips + first,
             (n - 1 - first) * sizeof(Clip));
    memcpy(partial->sources + partial->used, capture.sources + partial->used,
           used - partial->used);
    partial->used = used;
    partial->count = n;
    partial->recorded = true;
  }
  if (full) {
    timeline = true;
    strcpy(status,
           text_limit
               ? "Score storage full. P exports recovery. Music continues."
               : "Take limit reached. P exports recovery. Music continues.");
  }
  return due;
}
static void accept_take(void) {
  take.original = take.partial;
  take.edit = take.original;
  take.partial.count = take.partial.used = 0;
  can_undo = false;
  selected = 0;
  timeline = true;
}
static void finish_take(bool interrupted) {
  if (!snapshot_take(true)) {
    strcpy(status, "No beat captured. Timeline unchanged.");
    return;
  }
  if (!interrupted && !saturated) {
    if (!checkpoint_take(ACCEPT_CAPTURE)) {
      timeline = true;
      strcpy(status, "Take in memory. P exports recovery. S retries save.");
      return;
    }
    accept_take();
    SDL_LockAudioStream(stream);
    if (level == 10 && take.edit.count > 1)
      observed |= 1 << 9;
    SDL_UnlockAudioStream(stream);
    strcpy(status, "Take complete. F11 to replay.");
    return;
  }
  save_take();
}
static void toggle_record(void) {
  if (recording) {
    finish_take(false);
    return;
  }
  if (replaying || take.partial.count || (!running && *error)) {
    strcpy(status, "Stop replay, review recovery or fix Source first.");
    return;
  }
  if (take.edit.count && !replacing) {
    replacing = true;
    strcpy(status, "F9 again to replace timeline on completion. Esc cancels.");
    return;
  }
  replacing = false;
  timeline = false;
  SDL_LockAudioStream(stream);
  capture.count = capture.used = 0;
  take.partial.used = 0;
  saturated = text_limit = false;
  recording = true;
  SDL_UnlockAudioStream(stream);
  if (!running)
    launch(false);
}
static void poll_transport(void) {
  if (recording && snapshot_take(false))
    save_take();
  if (!replaying)
    return;
  SDL_LockAudioStream(stream);
  bool done = finished && !SDL_GetAudioStreamQueued(stream);
  SDL_UnlockAudioStream(stream);
  if (done) {
    if (!preview && plan[0].id > training_since) {
      if (level == 12)
        observed |= 1 << 11;
      if (level == 18 && bridge)
        observed |= 1 << 17;
    }
    strcpy(status, preview ? "Preview complete." : "Replay complete.");
    halt();
  }
}
static int placed_layers(int index) {
  Clip *c = &take.edit.clips[index];
  Clip *base = &take.original.clips[c->origin];
  bool sibling = false;
  for (int j = 0; j < take.edit.count; j++) {
    Clip *p = &take.edit.clips[j];
    if (j == index || p->origin != c->origin)
      continue;
    if (p->span != c->span || p->offset != c->offset ||
        strcmp(clip_text(&take.edit, p), clip_text(&take.original, base)))
      return 0;
    sibling = true;
  }
  if (!sibling || *parse(clip_text(&take.original, base)))
    return 0;
  Score *s = &plan[index].version->score;
  int mask = 0;
  for (int i = 0; i < s->count; i++) {
    int at = s->rows[i].at;
    if (at < (int)c->offset || at >= (int)(c->offset + c->span))
      continue;
    bool existed = false;
    for (int k = 0; k < draft.count; k++)
      if (draft.rows[k].at == at)
        existed = true;
    if (!existed)
      mask |= 1 << i;
  }
  return mask;
}
static void replay(void) {
  if (recording || !take.edit.count) {
    strcpy(status, "Finish a take before replay.");
    return;
  }
  if (running)
    halt();
  bridge = shortened(&take);
  for (int i = 0; i < take.edit.count; i++) {
    Clip *c = &take.edit.clips[i];
    ReplayClip *q = &plan[i];
    q->owner = false;
    int j = 0;
    while (j < i && take.edit.clips[j].source != c->source)
      j++;
    if (j < i)
      q->version = plan[j].version;
    else if (!compile_clip(q, clip_text(&take.edit, c))) {
      release_plan();
      error = parse(text);
      strcpy(status,
             "Cannot prepare replay. Check scores and available memory.");
      return;
    }
    plan_count++;
    q->id = ++revision;
    q->offset = c->offset;
    q->span = c->span;
    q->mode = c->entry                                      ? SONG
              : i && c->offset == c[-1].offset + c[-1].span ? REVISION
                                                            : SECTION;
    q->placement = level == 16 ? placed_layers(i) : 0;
  }
  error = parse(text);
  SDL_LockAudioStream(stream);
  schedule_clip(0, 0);
  running = replaying = true;
  SDL_UnlockAudioStream(stream);
  SDL_ResumeAudioStreamDevice(stream);
}

char *load_asset(const char *file, bool required) {
  char path[4096];
  SDL_snprintf(path, sizeof path, "%s%s", SDL_GetBasePath(), file);
  char *s = SDL_LoadFile(path, NULL);
  if (!s && required) {
    SDL_Log("Missing %s", path);
    exit(1);
  }
  return s;
}
static void load_samples(void) {
  char *manifest = load_asset("assets/samples.txt", false);
  if (!manifest)
    return;
  char *save = NULL;
  int count = 0;
  for (char *entry = SDL_strtok_r(manifest, "\r\n", &save); entry && count < 8;
       entry = SDL_strtok_r(NULL, "\r\n", &save), count++) {
    size_t n = strspn(entry, "abcdefghijklmnopqrstuvwxyz0123456789_");
    if (!n || n > 23 || entry[n] != ' ')
      continue;
    char path[4096];
    SDL_snprintf(path, sizeof path, "%sassets/%.*s.wav", SDL_GetBasePath(),
                 (int)n, entry);
    SDL_IOStream *file = SDL_IOFromFile(path, "rb");
    Sint64 length = file ? SDL_GetIOSize(file) : 0;
    if (length < 48 || length > 64044 ||
        SDL_ReadIO(file, input(), (size_t)length) != (size_t)length ||
        !sample_add(entry, (unsigned char *)input(), (int)length))
      SDL_Log("Skipped unavailable or invalid sample %s", path);
    if (file)
      SDL_CloseIO(file);
  }
  SDL_free(manifest);
}
static char *asset(const char *file) { return load_asset(file, true); }
static void replace(int from, int to, const char *s) {
  int n = (int)strlen(s);
  if (strlen(text) + n - (to - from) > MAX_TEXT)
    return;
  if (running) {
    SDL_LockAudioStream(stream);
    if (state(1))
      edited_queue = state(1);
    SDL_UnlockAudioStream(stream);
  }
  strcpy(previous, text);
  last_cursor = cursor;
  memmove(text + from + n, text + to, strlen(text + to) + 1);
  memcpy(text + from, s, n);
  cursor = from + n;
  error = parse(text);
}
static int boundary(int i, int dir) {
  int n = (int)strlen(text);
  do {
    i += dir;
  } while (i > 0 && i < n && (text[i] & 0xc0) == 0x80);
  return i < 0 ? 0 : i > n ? n : i;
}
static void practice(int number, bool restart) {
  SDL_LockAudioStream(stream);
  level = number;
  session_id++;
  drill = 0;
  hint = 0;
  retry = restart;
  observed = 0;
  training_since = revision;
  SDL_UnlockAudioStream(stream);
  if (restart && ((level >= SWEEP && level <= REPEAT_BAR) || level == 17)) {
    const char *phrase = lesson(level, 8, 0);
    if (*phrase && strcmp(text, phrase)) {
      if (!*parse(phrase))
        replace(0, (int)strlen(text), phrase);
      else
        error = parse(text);
    }
  } else if (restart && level <= 9) {
    char *first = load_asset("assets/start.musik", false);
    if (first) {
      if (strcmp(text, first))
        replace(0, (int)strlen(text), first);
      SDL_free(first);
    }
  }
}
// An imported repeat occupies one row per pass. Detach just the group
// being changed so other references retain their spelling and bar units.
static void detach_group(Take *t, int position) {
  for (int i = 0; i <= position; i++) {
    Clip *c = &t->clips[i];
    if (i + (int)c->passes > position) {
      c->part[0] = 0;
      c->passes = 0;
      return;
    }
  }
}
static void timeline_key(SDL_Keycode code) {
  Take *t = &take.edit;
  if (code == SDLK_ESCAPE) {
    timeline = false;
    return;
  }
  if (code == SDLK_E || code == SDLK_P) {
    bool partial = code == SDLK_P;
    const char *path = partial ? rescue : portable;
    bool ok =
        path[0] && export_session(path, partial ? &take.partial : &take.edit,
                                  partial ? &take.partial : &take.original);
    SDL_snprintf(status, sizeof status, "%s",
                 ok ? path
                    : "Export failed. Check folder, take and 8 MB limit.");
    return;
  }
  if (code == SDLK_S) {
    save_take();
    if (!save_failed)
      strcpy(status, "Timeline saved.");
    return;
  }
  if (recording)
    return;
  if (take.partial.count) {
    if (code == SDLK_R) {
      if (!discard) {
        discard = code;
        strcpy(status,
               "R again replaces the timeline with the recovered take.");
        return;
      }
      discard = 0;
      if (checkpoint_take(ACCEPT_CAPTURE))
        accept_take();
    } else if (code == SDLK_DELETE) {
      if (!discard) {
        discard = code;
        strcpy(status, "Delete again to discard the recovered take.");
        return;
      }
      discard = 0;
      if (checkpoint_take(DISCARD_CAPTURE))
        take.partial.count = take.partial.used = 0;
    }
    return;
  }
  if (!t->count)
    return;
  Clip *c = &t->clips[selected];
  if (code == SDLK_UP || code == SDLK_DOWN) {
    selected =
        SDL_clamp(selected + (code == SDLK_UP ? -1 : 1), 0, t->count - 1);
    return;
  }
  if (code == SDLK_RETURN) {
    replace(0, (int)strlen(text), clip_text(t, c));
    inspector = -1;
    timeline = false;
    return;
  }
  if (code == SDLK_Z && can_undo) {
    *t = undo;
    selected = SDL_min(selected, t->count - 1);
    can_undo = false;
  } else {
    if (code == SDLK_U && *error) {
      strcpy(status, "Fix the private draft before using it.");
      return;
    }
    int swap = code == SDLK_PAGEUP ? -1 : code == SDLK_PAGEDOWN ? 1 : 0;
    if ((swap && (selected + swap < 0 || selected + swap >= t->count)) ||
        (code == SDLK_LEFT && c->span == 1) ||
        (code == SDLK_RIGHT && c->span == MAX_BEATS) ||
        (code == SDLK_D && t->count == MAX_CLIPS) ||
        (code == SDLK_DELETE && t->count == 1))
      return;
    if (!swap && code != SDLK_LEFT && code != SDLK_RIGHT && code != SDLK_D &&
        code != SDLK_DELETE && code != SDLK_U && code != SDLK_F12)
      return;
    undo = *t;
    can_undo = true;
    detach_group(t, selected);
    if (swap) {
      detach_group(t, selected + swap);
      Clip moved = *c;
      *c = c[swap];
      c[swap] = moved;
      selected += swap;
    } else if (code == SDLK_F12) {
      *t = take.original;
      selected = 0;
    } else if (code == SDLK_D) {
      memmove(c + 1, c, (t->count - selected) * sizeof *c);
      selected++;
      t->count++;
    } else if (code == SDLK_DELETE) {
      memmove(c, c + 1, (t->count - selected - 1) * sizeof *c);
      t->count--;
      selected = SDL_min(selected, t->count - 1);
      repack(t, &undo, -1, NULL);
    } else if (code == SDLK_U) {
      if (!repack(t, &undo, selected, text)) {
        strcpy(status, "Score storage full. Timeline unchanged.");
        can_undo = false;
        return;
      }
    } else if (code == SDLK_LEFT)
      c->span--;
    else
      c->span++;
  }
  save_take();
}

enum { SOURCE, LIBRARY, SETS, SAVED, IMPORT };
static int page, choice, song_count, section_count, next_song;
static Catalog library;
static Song songs[SONGS];
static Take selection;
static Session *incoming;
static char rename_to[49], section_text[MAX_TEXT + 1];
static bool renaming;
static char section_labels[SECTIONS][65];
static int incoming_songs, incoming_sections;

static void refresh_set(void) {
  song_count = inspect_set(take.songs, songs, -1, &selection);
  section_count = section_names(&take, section_labels);
  error = parse(text);
}
static int rows(void) {
  return page == LIBRARY ? library.found
         : page == SETS  ? song_count
                         : section_count;
}
static void choose(int index) {
  choice = SDL_clamp(index, 0, SDL_max(0, rows() - 1));
  if (page == SAVED && section_count)
    section_at(&take, choice, section_text);
}
static void browse(int view) {
  if (preview)
    halt();
  timeline = renaming = false;
  page = view;
  if (page == LIBRARY && !library.count) {
    build_catalog(&library, favorites);
    error = parse(text);
  }
  choose(page == SETS ? next_song : 0);
}
static void export_all(void) {
  bool ok = *project_path && export_project(project_path, &take, text);
  SDL_strlcpy(status,
              ok ? project_path : "Cannot write project (8 MB maximum).",
              sizeof status);
}
static void propose(const char *file) {
  if (running || take.partial.count || protected_save || incoming) {
    strcpy(status, "Stop and resolve any recovery before importing.");
    return;
  }
  incoming = SDL_calloc(1, sizeof *incoming);
  const char *why =
      incoming ? import_project(file, incoming) : "Not enough memory";
  if (why) {
    SDL_strlcpy(status, why, sizeof status);
    error = parse(text);
    SDL_free(incoming);
    incoming = NULL;
    return;
  }
  incoming_songs = inspect_set(incoming->songs, songs, -1, &selection);
  incoming_sections = section_at(incoming, -1, NULL);
  refresh_set();
  browse(IMPORT);
  status[0] = 0;
}
static void confirm_import(bool accept) {
  if (accept) {
    if (!*checkpoint || !save_session(checkpoint, incoming, KEEP_BOTH)) {
      strcpy(status, "Save failed. Current project unchanged. Enter retries.");
      return;
    }
    take = *incoming;
    strcpy(text, take.score);
    strcpy(previous, text);
    cursor = last_cursor = (int)strlen(text);
    inspector = -1;
    selected = next_song = 0;
    can_undo = save_failed = false;
    refresh_set();
    strcpy(status,
           "Project opened. F10 Timeline   Ctrl+K Set list   Ctrl+L Library");
  }
  SDL_free(incoming);
  incoming = NULL;
  browse(SOURCE);
}
// SDL may run the file dialog callback on another thread.
static Uint32 file_event;
static void SDLCALL file_chosen(void *data, const char *const *files,
                                int filter) {
  (void)data;
  (void)filter;
  if (files && *files) {
    SDL_Event e = {0};
    e.type = file_event;
    e.user.data1 = SDL_strdup(*files);
    if (!SDL_PushEvent(&e))
      SDL_free(e.user.data1);
  }
}
static Item *current_item(void) {
  return library.found ? &library.items[library.results[choice]] : NULL;
}
static void audition(const Item *item) {
  if (preview)
    halt();
  if (running) {
    strcpy(status, "Preview uses the main output. Stop playback first.");
    return;
  }
  ReplayClip *q = plan;
  if (!compile_clip(q, item->source)) {
    error = parse(text);
    strcpy(status, "Cannot prepare preview.");
    return;
  }
  q->id = ++revision;
  q->mode = SECTION;
  q->span = 4;
  q->placement = q->offset = 0;
  error = parse(text);
  SDL_LockAudioStream(stream);
  plan_count = 1;
  schedule_clip(0, 0);
  running = replaying = preview = true;
  SDL_UnlockAudioStream(stream);
  SDL_ResumeAudioStreamDevice(stream);
  strcpy(status, "Previewing four beats on main output. F5 stops.");
}
static void use_item(const Item *item, bool layer) {
  char buf[MAX_TEXT + 1];
  if (layer) {
    parse(item->source);
    const char *line = strchr(item->source + draft.tempoPos, '\n');
    int n = SDL_snprintf(buf, sizeof buf, "%s%s%s", text,
                         *text && text[strlen(text) - 1] != '\n' ? "\n" : "",
                         line ? line + 1 : "");
    if (n < 0 || n > MAX_TEXT || *parse(buf)) {
      error = parse(text);
      strcpy(status, "Cannot layer here. Check draft, length and track count.");
      return;
    }
  }
  browse(SOURCE);
  replace(0, (int)strlen(text), layer ? buf : item->source);
  inspector = -1;
  strcpy(status, "Private draft. Ctrl+Enter launches. Ctrl+Z undoes.");
}
static void filter_library(void) {
  search_catalog(&library);
  choose(0);
}
static void type_into(char *dest, const char *input) {
  if (input)
    SDL_utf8strlcpy(dest + strlen(dest), input, 49 - strlen(dest));
  else {
    size_t i = strlen(dest);
    if (i) {
      do {
        i--;
      } while (i && (dest[i] & 0xc0) == 0x80);
      dest[i] = 0;
    }
  }
  if (dest == library.search)
    filter_library();
}
static void library_key(SDL_Keycode k, bool ctrl, bool shift) {
  Item *item = current_item();
  if (k == SDLK_TAB) {
    library.type = (library.type + (shift ? TYPES - 1 : 1)) % TYPES;
    if (library.type == 5)
      library.beats = 0;
  } else if (ctrl && k == SDLK_BACKSPACE) {
    library.search[0] = 0;
    library.beats = library.type = 0;
    library.starred = false;
  } else if (library.type != 5 && (k == SDLK_LEFT || k == SDLK_RIGHT))
    library.beats = (library.beats + (k == SDLK_LEFT ? 64 : 1)) % 65;
  else if (k == SDLK_BACKSPACE)
    type_into(library.search, NULL);
  else if (ctrl && k == SDLK_B)
    library.starred = !library.starred;
  else if (ctrl && k == SDLK_F && item) {
    if (!star_item(&library, item, favorites))
      strcpy(status, "Cannot save favorites.");
    choose(choice);
    return;
  } else if (ctrl && k == SDLK_P && item) {
    audition(item);
    return;
  } else if (k == SDLK_RETURN && item) {
    use_item(item, shift);
    return;
  } else
    return;
  filter_library();
}
static void single_clip(const char *source, int span) {
  selection.count = selection.used = 0;
  Clip *c = selection.clips;
  SDL_zero(*c);
  c->span = span;
  if (store_source(&selection, c, source))
    selection.count = 1;
}
// Parsing, allocating and constructing projector text all happen before
// taking the stream lock. A manual cue replaces only the pending launch.
static void queue_selection(const char *title, bool song) {
  SDL_LockAudioStream(stream);
  SongPlan *prepared = banks;
  while (prepared == live_song || prepared == pending_song)
    prepared++;
  SDL_UnlockAudioStream(stream);
  prepared->count = selection.count;
  SDL_strlcpy(prepared->title, title, sizeof prepared->title);
  for (int i = 0; i < selection.count; i++) {
    Clip *c = &selection.clips[i];
    Cue *q = &prepared->cues[i];
    const char *source = clip_text(&selection, c);
    if (*parse(source)) {
      error = parse(text);
      strcpy(status, "Cannot prepare this score.");
      return;
    }
    revision++;
    build_display(&q->display, source, &draft, revision);
    q->score = draft;
    q->offset = c->offset;
    q->span = c->span;
    q->mode = c->entry || (!i && song)                      ? SONG
              : i && c->offset == c[-1].offset + c[-1].span ? REVISION
                                                            : SECTION;
  }
  error = parse(text);
  bool starting = !running;
  SDL_LockAudioStream(stream);
  prepared->resume_at = pending_song ? pending_song->resume_at : next_song;
  pending_song = prepared;
  Cue *first = prepared->cues;
  commit_score(&first->score, first->display.id, first->mode, first->offset);
  running = true;
  SDL_UnlockAudioStream(stream);
  if (starting)
    SDL_ResumeAudioStreamDevice(stream);
  SDL_snprintf(status, sizeof status, "Cued %.48s    Esc cancels", title);
}
static void cue_song(int index) {
  if (replaying || index >= song_count) {
    strcpy(status, "Stop replay or add a song first.");
    return;
  }
  if (!inspect_set(take.songs, songs, index, &selection))
    return;
  error = parse(text);
  if (songs[index].issue[0]) {
    SDL_strlcpy(status, songs[index].issue, sizeof status);
    return;
  }
  queue_selection(songs[index].title, true);
  next_song = index + 1;
  if (page == SETS)
    choose(index);
}
static void advance_song(void) {
  for (int i = next_song; i < song_count; i++)
    if (!songs[i].issue[0]) {
      cue_song(i);
      return;
    }
  strcpy(status, "End of ready songs. Ctrl+K to choose.");
}
static void cue_section(int index) {
  char buf[MAX_TEXT + 1];
  if (replaying || index >= section_count)
    return;
  section_at(&take, index, buf);
  single_clip(buf, 4);
  char title[32];
  SDL_snprintf(title, sizeof title, "Section %d", index + 1);
  queue_selection(title, false);
}
static void edit_set(SDL_Keycode k) {
  int move = k == SDLK_PAGEUP ? -1 : k == SDLK_PAGEDOWN ? 1 : 0;
  const char *title = NULL;
  const Take *snapshot = NULL;
  char *pack = NULL;
  if (renaming) {
    const char *p = rename_to;
    while (SDL_isspace((unsigned char)*p))
      p++;
    if (!*p) {
      strcpy(status, "Type a title first.");
      return;
    }
    title = p;
    renaming = false;
  } else if (k == SDLK_N || k == SDLK_G) {
    pack = load_asset(
        k == SDLK_N ? "assets/night-set.json" : "assets/lagoon.json", false);
    if (!pack) {
      strcpy(status, "Missing example set.");
      return;
    }
  } else if (k == SDLK_A || k == SDLK_T) {
    if (k == SDLK_A) {
      if (*error) {
        strcpy(status, "Fix Source first.");
        return;
      }
      single_clip(text, 16);
      title = "Draft";
      snapshot = &selection;
    } else {
      if (take.edit.count > SONG_PASSES) {
        strcpy(
            status,
            "A set song holds up to 128 passes. Export the full take instead.");
        return;
      }
      title = "Timeline";
      snapshot = &take.edit;
    }
  } else if (!move && k != SDLK_DELETE)
    return;
  int target = pack || snapshot ? song_count : choice + move;
  bool ok = change_set(&take, choice, move, title, snapshot, pack);
  SDL_free(pack);
  if (!ok) {
    strcpy(status, "No change. Check selection, 24 songs and 512 KiB limit.");
    return;
  }
  refresh_set();
  choose(target);
  next_song = choice;
  save_take();
}
static bool studio_key(SDL_KeyboardEvent ev, bool ctrl) {
  SDL_Keycode k = ev.key;
  bool shift = ev.mod & SDL_KMOD_SHIFT;
  if (page == IMPORT) {
    if (k == SDLK_F2 || k == SDLK_F6 || k == SDLK_F7 || k == SDLK_F8)
      return false;
    if (!ev.repeat && (k == SDLK_RETURN || k == SDLK_ESCAPE))
      confirm_import(k == SDLK_RETURN);
    return true;
  }
  if (renaming) {
    if (k == SDLK_F2 || k == SDLK_F5 || k == SDLK_F6 || k == SDLK_F7 ||
        k == SDLK_F8)
      return false;
    if (k == SDLK_ESCAPE)
      renaming = false;
    if (k == SDLK_BACKSPACE)
      type_into(rename_to, NULL);
    if (k == SDLK_RETURN && !ev.repeat)
      edit_set(k);
    return true;
  }
  if (ev.repeat && (ctrl || (ev.mod & SDL_KMOD_ALT)))
    return true;
  if (ctrl && k == SDLK_O) {
    static const SDL_DialogFileFilter filter = {"Musik project", "json"};
    SDL_ShowOpenFileDialog(file_chosen, NULL, desk, &filter, 1, NULL, false);
    return true;
  }
  if (ctrl && shift && k == SDLK_S) {
    export_all();
    return true;
  }
  if (ctrl && (k == SDLK_L || k == SDLK_K)) {
    int view = k == SDLK_L ? LIBRARY : SETS;
    browse(page == view ? SOURCE : view);
    return true;
  }
  if (ev.mod & SDL_KMOD_ALT) {
    if (k == SDLK_N)
      advance_song();
    else if (k >= SDLK_1 && k <= SDLK_9)
      cue_section(k - SDLK_1);
    else
      return false;
    return true;
  }
  if (k == SDLK_ESCAPE && running && !replaying) {
    SDL_LockAudioStream(stream);
    bool withdraw = state(0) && state(1);
    if (withdraw) {
      if (state(1) > training_since)
        observed |= 8;
      if (pending_song)
        next_song = pending_song->resume_at;
      pending_song = NULL;
      cancel();
    }
    SDL_UnlockAudioStream(stream);
    if (withdraw) {
      strcpy(status, "Cancelled queued launch.");
      return true;
    }
  }
  if (!page)
    return false;
  if (k >= SDLK_F1 && k <= SDLK_F12) {
    if (k == SDLK_F10 || k == SDLK_F9 || k == SDLK_F11 || k == SDLK_F4)
      browse(SOURCE);
    return false;
  }
  if (k == SDLK_ESCAPE) {
    browse(SOURCE);
  } else if (k == SDLK_UP || k == SDLK_DOWN)
    choose(choice + (k == SDLK_UP ? -1 : 1));
  else if (page == LIBRARY && (k == SDLK_PAGEUP || k == SDLK_PAGEDOWN))
    choose(choice + (k == SDLK_PAGEUP ? -8 : 8));
  else if (page == LIBRARY)
    library_key(k, ctrl, shift);
  else if (ev.repeat)
    return true;
  else if (k == SDLK_TAB)
    browse(page == SAVED ? SETS : SAVED);
  else if (k == SDLK_E)
    export_all();
  else if (page == SAVED) {
    if (k == SDLK_A) {
      if (!*error && add_section(&take, text)) {
        refresh_set();
        choose(section_count - 1);
        save_take();
      } else
        strcpy(status, "Check score and section limits.");
    } else if (k == SDLK_RETURN && section_count) {
      if (shift) {
        replace(0, (int)strlen(text), section_text);
        inspector = -1;
        browse(SOURCE);
      } else
        cue_section(choice);
    }
  } else if (k == SDLK_RETURN)
    cue_song(choice);
  else if (ctrl && k == SDLK_R && song_count) {
    renaming = true;
    rename_to[0] = 0;
  } else
    edit_set(k);
  return true;
}

static void key(SDL_KeyboardEvent ev) {
  status[0] = 0;
  bool ctrl = ev.mod & (SDL_KMOD_CTRL | SDL_KMOD_GUI);
  if ((ev.key == SDLK_F9 || ev.key == SDLK_F11 || ev.key == SDLK_F5) &&
      ev.repeat)
    return;
  if (ev.key != SDLK_F9)
    replacing = false;
  if (ev.key != discard)
    discard = 0;
  if (studio_key(ev, ctrl))
    return;
  if (timeline && !(ev.key >= SDLK_F1 && ev.key <= SDLK_F12)) {
    if (!ev.repeat || ev.key == SDLK_LEFT || ev.key == SDLK_RIGHT ||
        ev.key == SDLK_UP || ev.key == SDLK_DOWN)
      timeline_key(ev.key);
    return;
  }
  switch (ev.key) {
  case SDLK_F9:
    toggle_record();
    break;
  case SDLK_F10:
    if (!ev.repeat)
      timeline = !timeline;
    break;
  case SDLK_F11:
    replay();
    break;
  case SDLK_F12:
    if (timeline && !ev.repeat)
      timeline_key(ev.key);
    break;
  case SDLK_F1:
    hint = (hint + 1) % 4;
    break;
  case SDLK_F3:
    practice(level == 18 ? 0 : level + 1, false);
    break;
  case SDLK_F4:
    if (level)
      practice(level, true);
    break;
  case SDLK_F6:
    if (visible && !ev.repeat)
      black = !black;
    break;
  case SDLK_F8:
    if (!ev.repeat)
      hide_code = !hide_code;
    break;
  case SDLK_F7:
    if (!ev.repeat)
      still = !still;
    break;
  case SDLK_F2:
    if (ev.repeat)
      break;
    visible = !visible;
    if (visible) {
      SDL_ShowWindow(stage_window());
      if (level == 11) {
        SDL_LockAudioStream(stream);
        observed |= 1 << 10;
        SDL_UnlockAudioStream(stream);
      }
    } else
      SDL_HideWindow(stage_window());
    break;
  case SDLK_F5:
    if (running)
      halt();
    else
      launch(false);
    break;
  case SDLK_RETURN:
    if (ctrl)
      launch((ev.mod & SDL_KMOD_SHIFT) != 0);
    else
      replace(cursor, cursor, "\n");
    break;
  case SDLK_LEFT:
    cursor = boundary(cursor, -1);
    break;
  case SDLK_RIGHT:
    cursor = boundary(cursor, 1);
    break;
  case SDLK_HOME:
    while (cursor && text[cursor - 1] != '\n')
      cursor--;
    break;
  case SDLK_END:
    while (text[cursor] && text[cursor] != '\n')
      cursor++;
    break;
  case SDLK_DELETE:
    replace(cursor, boundary(cursor, 1), "");
    break;
  case SDLK_BACKSPACE:
    replace(boundary(cursor, -1), cursor, "");
    break;
  case SDLK_Z:
    if (ctrl) {
      char tmp[MAX_TEXT + 1];
      strcpy(tmp, text);
      int pos = cursor;
      strcpy(text, previous);
      cursor = last_cursor;
      strcpy(previous, tmp);
      last_cursor = pos;
      error = parse(text);
    }
    break;
  case SDLK_C:
    if (ctrl)
      SDL_SetClipboardText(text);
    break;
  case SDLK_V:
    if (ctrl) {
      char *s = SDL_GetClipboardText();
      if (s) {
        replace(cursor, cursor, s);
        SDL_free(s);
      }
    }
    break;
  case SDLK_S:
    if (ctrl) {
      char *dir = SDL_GetPrefPath("Musik", "Orbit");
      char path[4096];
      SDL_snprintf(path, sizeof path, "%sloop.musik", dir ? dir : "");
      char temp[4096];
      SDL_snprintf(temp, sizeof temp, "%s.tmp", path);
      bool ok = dir && SDL_SaveFile(temp, text, strlen(text)) &&
                SDL_RenamePath(temp, path);
      SDL_free(dir);
      SDL_snprintf(status, sizeof status, "%s", ok ? path : "Failed to save");
    }
    break;
  default:
    break;
  }
}
static void color(int c) {
  SDL_SetRenderDrawColor(renderer, c >> 16, (c >> 8) & 255, c & 255, 255);
}
static void label(int x, int y, int c, const char *s) {
  color(c);
  SDL_RenderDebugText(renderer, x, y, s);
}
// Long sound and motion suffixes stay reachable on the current line.
static int column_skip(void) {
  int n = 0;
  for (int i = cursor; i > 0 && text[i - 1] != '\n'; i--)
    if ((text[i - 1] & 0xc0) != 0x80)
      n++;
  return SDL_max(0, n - 72);
}
// The inspector edits one token of a validated rule at a time. Text input
// still accepts arbitrary intervals and custom pitch lists.
static const char *targets[] = {"cutoff", "pan", "level", "room"};
static const char *shapes[] = {"Off", "line", "ease", "sine", "triangle"};
static const char *transforms[] = {"Off", "reverse", "rotate", "shuffle",
                                   "skip"};
static const char *choices[] = {"", "0 12 -12", "0 0 7 12", "0 3 7 10"};
static const Lane defaults[] = {
    {320, 3200, 8, 0}, {-75, 75, 8, 0}, {25, 100, 4, 0}, {10, 75, 16, 0}};
static void control(int x, int y, int width, const char *name, int value) {
  SDL_FRect rect = {(float)x, (float)y - 4, (float)width - 4, 17};
  color(0x25283e);
  SDL_RenderFillRect(renderer, &rect);
  char caption[80];
  if (value != INT32_MIN)
    SDL_snprintf(caption, sizeof caption, "%s %d", name, value);
  label(x + 5, y, 0x78edce, value == INT32_MIN ? name : caption);
}
static void draw_motion(void) {
  Track *t = &draft.rows[inspector];
  label(15, 215, 0xffcb84, "< Grid");
  label(107, 215, 0xa7adc8,
        "AUTOMATION   |   Click +   Right click -   Type exact values");
  for (int i = 0; i < LANES; i++) {
    int y = 235 + 19 * i;
    Lane m = t->lanes[i];
    label(15, y, 0xacc7fa, targets[i]);
    control(110, y, 118, shapes[m.shape], INT32_MIN);
    if (!m.shape)
      continue;
    control(228, y, 128, "From", m.from);
    control(356, y, 128, "To", m.to);
    control(484, y, 128, "Beats", m.beats);
  }
  label(15, 311, 0xacc7fa, "Pass");
  if (t->at < 0) {
    control(110, 311, 118, transforms[t->transform], INT32_MIN);
    if (t->every)
      control(228, 311, 128, "Every", t->every);
  } else
    label(115, 311, 0xa7adc8, "Placed once");
  control(356, 311, 256, "Score seed", draft.seed);
  label(15, 330, 0xacc7fa, "Pitch");
  char buf[64] = "As written";
  int n = 0;
  for (int i = 0; i < t->choices; i++)
    n += SDL_snprintf(buf + n, sizeof buf - n, "%d ", t->picks[i]);
  control(110, 330, 502, buf, INT32_MIN);
}
static void adjust_motion(int x, int y, int dir) {
  if (y < 231) {
    inspector = -1;
    return;
  }
  if (x < 110 || x >= 612 || y >= 345)
    return;
  Track *t = &draft.rows[inspector];
  int row = (y - 231) / 19;
  int col = x < 228 ? 0 : 1 + (x - 228) / 128;
  char buf[90] = "";
  if (row == PASS_RULE && col >= 2) {
    int start = draft.seedPos ? draft.seedPos : draft.tempoPos;
    int end = start + strspn(text + start, "0123456789");
    SDL_snprintf(buf, sizeof buf, "%s%d", draft.seedPos ? "" : " seed ",
                 SDL_clamp(draft.seed + dir, 1, 999999));
    replace(draft.seedPos ? start : end, end, buf);
    return;
  }
  int start = t->ruleStart[row], end = t->ruleEnd[row], token = 0;
  if (row == PITCH_RULE) {
    int k = 0;
    if (start) {
      int first = start + 4;
      first += strspn(text + first, " \t");
      for (int i = 1; i < 4; i++)
        if ((int)strlen(choices[i]) == end - first &&
            !strncmp(choices[i], text + first, end - first))
          k = i;
    }
    k = (k + 4 + dir) % 4;
    if (k)
      SDL_snprintf(buf, sizeof buf, "%spick %s", start ? "" : " ", choices[k]);
  } else if (row == PASS_RULE) {
    if (t->at >= 0)
      return;
    if (!t->every)
      SDL_snprintf(buf, sizeof buf, " every 2 %s", transforms[dir > 0 ? 1 : 4]);
    else if (col) {
      token = 1;
      SDL_snprintf(buf, sizeof buf, "%d", SDL_clamp(t->every + dir, 1, 64));
    } else {
      int mode = (t->transform + 5 + dir) % 5;
      if (mode) {
        token = 2;
        SDL_strlcpy(buf, transforms[mode], sizeof buf);
      }
    }
  } else {
    Lane m = t->lanes[row];
    if (!m.shape) {
      if (col)
        return;
      m = defaults[row];
      SDL_snprintf(buf, sizeof buf, " move %s %d %d %d %s", targets[row],
                   m.from, m.to, m.beats, shapes[dir > 0 ? 1 : 4]);
    } else if (!col) {
      int shape = (m.shape + 5 + dir) % 5;
      if (shape) {
        token = 5;
        SDL_strlcpy(buf, shapes[shape], sizeof buf);
      }
    } else {
      token = col + 1;
      int delta = row == CUTOFF ? 100 : 5,
          min = row == CUTOFF ? 20
                : row == PAN  ? -100
                              : 0,
          max = row == CUTOFF ? 20000 : 100;
      int value = col == 3 ? SDL_clamp(m.beats + dir, 1, 4096)
                           : SDL_clamp((col == 1 ? m.from : m.to) + dir * delta,
                                       min, max);
      SDL_snprintf(buf, sizeof buf, "%d", value);
    }
  }
  if (!start) {
    end = t->motionEnd;
    while (end > 0 && strchr(" \t", text[end - 1]))
      end--;
    start = end;
  } else if (token) {
    for (int i = 0; i < token; i++) {
      start += strcspn(text + start, " \t");
      start += strspn(text + start, " \t");
    }
    end = start + strcspn(text + start, " \t\r\n#");
  } else if (!*buf)
    start--;
  replace(start, end, buf);
}

static int first_row(void) { return SDL_max(0, selected - 5); }
static void draw_timeline(int id) {
  Take *t = &take.edit;
  char buf[128];
  Uint32 beats = 0;
  for (int i = 0; i < t->count; i++)
    beats += t->clips[i].span;
  SDL_snprintf(buf, sizeof buf,
               "TIMELINE   %d clips / %u beats    F11 Replay   Esc Source",
               t->count, beats);
  label(15, 64, 0x77edda, buf);
  if (!t->count)
    label(15, 124, 0xb1b5d1,
          "Record with F9. Launch a change and press F9 again.");
  int start = 0;
  for (int i = 0; i < t->count; i++) {
    Clip *c = &t->clips[i];
    int x = 15 + (int)(590LL * start / beats);
    int width = 15 + (int)(590LL * (start + c->span) / beats) - x;
    bool heard = replaying && i < plan_count && id == plan[i].id &&
                 c->span == (Uint32)plan[i].span &&
                 c->offset == (Uint32)plan[i].offset &&
                 !strcmp(clip_text(t, c), plan[i].version->source);
    SDL_FRect block = {(float)x, 84, (float)SDL_max(1, width - 2), 14};
    color(heard           ? 0x78edce
          : i == selected ? 0xf9bd86
          : i % 2         ? 0x7d70ad
                          : 0x51497b);
    SDL_RenderFillRect(renderer, &block);
    int line = i - first_row();
    if (line >= 0 && line < 8) {
      int y = 110 + 20 * line;
      if (i == selected) {
        SDL_FRect area = {12, (float)y - 4, 596, 17};
        color(0x302b48);
        SDL_RenderFillRect(renderer, &area);
      }
      const char *source = clip_text(t, c);
      const char *row = strchr(source, '\n');
      row = row ? row + 1 : source;
      SDL_snprintf(buf, sizeof buf,
                   "%c%3d  beat %-8d %6u beats  from %-8u  %.*s",
                   heard ? '>' : ' ', i + 1, start + 1, c->span, c->offset + 1,
                   (int)SDL_min(24, strcspn(row, "\n\r#")), row);
      label(15, y, heard ? 0x78edce : i == selected ? 0xffcb84 : 0xd9d8f6, buf);
    }
    start += c->span;
  }
  if (take.partial.count && !recording) {
    SDL_snprintf(
        buf, sizeof buf,
        "RECOVERED   %d clips    R Open    Delete Discard    E Export current",
        take.partial.count);
    label(15, 284, 0xffcb84, buf);
    label(15, 303, 0xcac9ed, "P Export recovered take    S Retry save");
  } else if (recording) {
    label(15, 284, 0xffcb84,
          "Recording... F9 ends take. P Export checkpoint. Esc Source.");
  } else {
    label(15, 278, 0xcac9ed,
          "Up/Down Select    Left/Right Beats    PgUp/PgDn Move    D Repeat");
    label(15, 295, 0xcac9ed,
          "Enter Open source    U Use draft    Del Remove    Z Undo");
    label(15, 312, 0xcac9ed,
          "F12 Restore original    E Export browser project    S Retry save");
  }
  if (replaying)
    label(15, 333, 0x77edda,
          "Playing a snapshot. F5 stops. F11 restarts with your edits.");
}

static int top_row(void) { return SDL_max(0, choice - 5); }
static void draw_browser(void) {
  const int mint = 0x77edda, amber = 0xffcb84, dim = 0xa7adc8, white = 0xe6e5ff;
  char buf[192];
  if (page == IMPORT) {
    label(18, 96, mint, "OPEN PROJECT  /  FORMAT 1");
    SDL_snprintf(buf, sizeof buf,
                 "%d timeline passes     %d sections     %d songs",
                 incoming->edit.count, incoming_sections, incoming_songs);
    label(18, 130, white, buf);
    label(18, 169, amber,
          "Replace your draft, sections, timeline and set list?");
    label(18, 191, dim, "The current local checkpoint will be replaced.");
    label(18, 250, mint, "Enter Open project      Esc Keep current project");
    return;
  }
  if (page == LIBRARY) {
    SDL_snprintf(buf, sizeof buf, "LIBRARY    Search  %-48s %4d",
                 library.search, library.found);
    label(15, 66, mint, buf);
    char length[20] = "Any length";
    if (library.beats)
      SDL_snprintf(length, sizeof length, "%d beats", library.beats);
    SDL_snprintf(buf, sizeof buf,
                 "Tab %-7s  < > %-10s   Ctrl+B %-9s    Ctrl+F Star",
                 categories[library.type], length,
                 library.starred ? "Favorites" : "Show all");
    label(15, 86, dim, buf);
  } else {
    SDL_snprintf(buf, sizeof buf,
                 "%s  %d    Tab %s    Enter Cue    Esc Cancel / Back",
                 page == SETS ? "SET LIST" : "SECTIONS", rows(),
                 page == SETS ? "Sections" : "Set list");
    label(15, 66, mint, buf);
    SDL_LockAudioStream(stream);
    SDL_snprintf(buf, sizeof buf, "Live  %-26.26s     Queued  %.26s",
                 live_song ? live_song->title : "-",
                 pending_song ? pending_song->title : "-");
    SDL_UnlockAudioStream(stream);
    label(15, 86, amber, buf);
  }
  if (!rows())
    label(15, 144, dim,
          page == LIBRARY ? "No matches. Check search, length and favorites."
          : page == SETS  ? "Press N for Night or G for Lagoon."
                          : "A saves the draft as a section.");
  for (int row = 0; row < 8 && top_row() + row < rows(); row++) {
    int i = top_row() + row, y = 110 + 20 * row;
    if (i == choice) {
      SDL_FRect r = {12, (float)y - 5, 596, 18};
      color(0x302b48);
      SDL_RenderFillRect(renderer, &r);
    }
    int tint = i == choice ? amber : white;
    if (page == LIBRARY) {
      Item *it = &library.items[library.results[i]];
      SDL_snprintf(buf, sizeof buf, "%c %-6s  %-25.25s",
                   it->favorite ? '*' : ' ', categories[it->type], it->name);
      label(15, y, tint, buf);
      for (int j = 0; j < it->steps; j++) {
        int dx = SDL_min(10, 184 / it->steps);
        SDL_FRect r = {(float)(311 + j * dx), (float)y, (float)(dx - 1), 8};
        color(it->hits & (UINT64_C(1) << j) ? mint : 0x454161);
        SDL_RenderFillRect(renderer, &r);
      }
      if (it->type == 5)
        SDL_snprintf(buf, sizeof buf, "%d BPM", it->tempo);
      else
        SDL_snprintf(buf, sizeof buf, "%.3g beats",
                     (double)it->steps / it->division);
      label(505, y, tint, buf);
    } else if (page == SETS) {
      Song *s = &songs[i];
      SDL_snprintf(buf, sizeof buf, "%02d   %-30.30s  %3d BPM   %8d beats   %s",
                   i + 1, s->title, s->tempo, s->beats,
                   s->count ? "READY" : "CHECK");
      label(15, y, s->count ? tint : 0xff9088, buf);
    } else {
      SDL_snprintf(buf, sizeof buf, "%02d   %s", i + 1, section_labels[i]);
      label(15, y, tint, buf);
    }
  }
  if (page == LIBRARY) {
    Item *it = current_item();
    if (it) {
      label(15, 275, mint, it->style);
      const char *notes = strchr(it->source, '[');
      if (notes) {
        SDL_snprintf(buf, sizeof buf, "%.*s",
                     (int)SDL_min(72, strcspn(notes, "\r\n")), notes);
        label(15, 291, white, buf);
      }
    }
    label(15, 311, amber,
          "Enter Replace   Shift+Enter Layer   Ctrl+P Preview   Esc Close");
    label(15, 330, dim,
          "Musik contributors / CC BY 4.0      Preview plays on main output");
  } else if (page == SETS) {
    if (renaming) {
      SDL_snprintf(buf, sizeof buf, "Title  %s_    Enter Save", rename_to);
      label(15, 285, amber, buf);
      return;
    }
    if (song_count)
      label(15, 274, 0xff9088, songs[choice].issue);
    label(15, 294, white,
          "A Add draft   T Add timeline    N Night set   G Lagoon set");
    label(15, 313, dim,
          "PgUp/PgDn Move   Ctrl+R Rename   Delete Remove   Alt+N Next");
    label(15, 332, mint,
          "Drop .musik.json or Ctrl+O Open    E Export full project");
  } else {
    label(15, 283, amber,
          "A Save draft    Shift+Enter Edit    Alt+1 to 9 Cue section");
    label(15, 311, dim, "E Export full project     Tab Set list");
  }
}

static void drawdesk(int beat, double local, int id, int queued) {
  color(0x111320);
  SDL_RenderClear(renderer);
  label(15, 14, 0x77edda, "MUSIK  /  ORBIT");
  label(170, 14, 0xfefbff, running ? "F5 Stop" : "F5 Play");
  label(270, 14, recording ? 0xff827b : 0xc8adff,
        recording   ? "F9 End take"
        : replaying ? "F11 Restart"
                    : "F9 Record");
  label(369, 14, 0xc8adff, timeline ? "F10 Source" : "F10 Timeline");
  if (!recording && !replaying)
    label(474, 14, 0xc8adff, "F11 Take");
  label(545, 14, 0xc8adff, "F2 Stage");
  char buf[192];
  SDL_snprintf(buf, sizeof buf, "Beat %d   Live %d   Queued %d", beat + 1, id,
               queued);
  if (recording) {
    SDL_LockAudioStream(stream);
    int left = MAX_CLIPS - capture.count;
    Uint32 kib = (TAKE_BYTES - capture.used) / 1024;
    SDL_UnlockAudioStream(stream);
    SDL_snprintf(buf, sizeof buf, "Beat %d   Left %d clips / %u KiB", beat + 1,
                 left, kib);
  }
  label(15, 39, 0xf3c286, buf);
  if (visible)
    label(344, 39, 0x77edda,
          black ? "F6 Restore   F7 Motion   F8 Code"
                : "F6 Blackout  F7 Motion   F8 Code");
  else
    label(365, 39, 0x77edda, "Ctrl+L Library   Ctrl+K Sets");
  if (page)
    draw_browser();
  else if (timeline)
    draw_timeline(id);
  else {
    label(
        15, 65, 0xa7adc8,
        level >= SWEEP && level <= REPEAT_BAR
            ? "Ctrl+Shift+Enter cues bar 1    Ctrl+Z undo    F4 load practice "
              "score"
            : "SOURCE   Ctrl+Enter Launch   Esc Cancel   Ctrl+Z Undo   Ctrl+S "
              "Save");
    int x = 15, y = 85, lines = 0;
    for (int i = 0; i < cursor; i++)
      if (text[i] == '\n')
        lines++;
    int first = lines > 7 ? lines - 7 : 0;
    int selected = 85 + 15 * (lines - first), skip = column_skip();
    for (int i = 0;; i++) {
      if (first) {
        if (text[i] == '\n')
          first--;
        continue;
      }
      if (y > 202)
        break;
      if (cursor == i) {
        SDL_FRect r = {(float)x, (float)y, 1, 10};
        color(0xffbf93);
        SDL_RenderFillRect(renderer, &r);
      }
      if (!text[i])
        break;
      if (text[i] == '\n') {
        x = 15;
        y += 15;
      } else if ((text[i] & 0xc0) != 0x80) {
        if (y == selected && skip > 0) {
          skip--;
          continue;
        }
        char ch[2] = {text[i], 0};
        if (x < 614)
          label(x, y, 0xe9ebff, ch);
        x += 8;
      }
    }
    if (*error || inspector >= draft.count)
      inspector = -1;
    if (inspector >= 0)
      draw_motion();
    else {
      label(15, 215, *error ? 0xff826e : 0x78edce,
            *error
                ? error
                : "PATTERNS   |   Name: automation     Cell: pitch     Right "
                  "click: rest");
      if (!*error)
        for (int i = 0; i < draft.count && i < 6; i++) {
          Track *t = &draft.rows[i];
          y = 236 + 22 * i;
          if (t->link) {
            int pos = field(-1, t->link - 1, 3);
            int width = (int)strcspn(text + pos, " \t=");
            SDL_snprintf(buf, sizeof buf, "@%.*s", SDL_min(13, width),
                         text + pos);
          } else if (t->at >= 0)
            SDL_snprintf(buf, sizeof buf, "%.6s @%d.%d", bank[t->preset].name,
                         1 + t->at / 4, 1 + t->at % 4);
          else if (t->transpose)
            SDL_snprintf(buf, sizeof buf, "%.9s %+d", bank[t->preset].name,
                         t->transpose);
          else
            SDL_snprintf(buf, sizeof buf, "%.14s", bank[t->preset].name);
          label(15, y, 0xacc7fa, buf);
          int slot = t->at < 0       ? (int)(local * t->division) % t->length
                     : local < t->at ? -1
                                     : (int)((local - t->at) * t->division);
          if (t->every)
            slot = playSlots[i];
          for (int j = 0; j < t->length && j < 13; j++) {
            x = 133 + j * 37;
            SDL_FRect r = {(float)x, (float)y - 5, 34, 18};
            color(running && slot == j ? 0x516886 : 0x25283e);
            SDL_RenderFillRect(renderer, &r);
            Cell *c = &t->cells[j];
            SDL_snprintf(buf, sizeof buf, "%.*s", SDL_min(4, c->to - c->from),
                         text + c->from);
            label(x + 3, y, i % 2 ? 0xffbd96 : 0x78edce, buf);
          }
        }
    }
  }
  if (protected_save || save_failed)
    label(15, 49, 0xff827b,
          protected_save ? "Checkpoint unreadable. Protected from overwrite."
          : take.partial.count
              ? "Save failed. P exports recovery, E previous, S retries."
              : "Autosave failed. Timeline: E Export or S Retry.");
  if (level && !page) {
    int flag = 1 << (level - 1);
    SDL_LockAudioStream(stream);
    if (observed & flag) {
      progress |= flag;
      retry = false;
      hint = 0;
    }
    observed = 0;
    int feedback = drill;
    SDL_UnlockAudioStream(stream);
    bool done = !retry && *lesson(level, 2, progress);
    SDL_snprintf(buf, sizeof buf,
                 "%02d  %s   %s   F1 Hint   F3 Next   F4 Retry", level,
                 lesson(level, 0, 0), done ? "Complete" : "");
    label(15, 358, 0xffcb84, buf);
    label(15, 376, 0xc7b3ff,
          status[0] ? status
                    : lesson(level,
                             hint   ? hint + 22
                             : done ? 6
                             : feedback >= SAVED_BAR && feedback != PASSED ? 9
                                                                           : 21,
                             feedback));
  } else
    label(15, 376, 0xc7b3ff, status[0] ? status : "Free play    F3 Missions");
  SDL_RenderPresent(renderer);
}
static void click(SDL_MouseButtonEvent e) {
  int x = e.x, y = e.y;
  if (incoming)
    return;
  if (!visible && y >= 32 && y < 53 && x >= 365) {
    browse(x < 490 ? LIBRARY : SETS);
    return;
  }
  if (y >= 7 && y < 30) {
    if (x >= 170 && x < 250)
      key((SDL_KeyboardEvent){.key = SDLK_F5});
    if (x >= 270 && x < 367)
      key((SDL_KeyboardEvent){.key = replaying ? SDLK_F11 : SDLK_F9});
    if (x >= 367 && x < 478)
      key((SDL_KeyboardEvent){.key = SDLK_F10});
    if (x >= 478 && x < 544 && !recording && !replaying)
      key((SDL_KeyboardEvent){.key = SDLK_F11});
    if (x >= 544)
      key((SDL_KeyboardEvent){.key = SDLK_F2});
    return;
  }
  if (page) {
    if (y >= 105 && y < 265 && !renaming)
      choose(top_row() + (y - 105) / 20);
    return;
  }
  if (timeline) {
    int i = first_row() + (y - 106) / 20;
    if (y >= 106 && y < 266 && i < take.edit.count)
      selected = i;
    return;
  }
  if (y >= 80 && y < 205) {
    inspector = -1;
    int line = 0;
    for (int i = 0; i < cursor; i++)
      if (text[i] == '\n')
        line++;
    int goal = SDL_max(0, line - 7) + (y - 80) / 15;
    int skip = goal == line ? column_skip() : 0;
    cursor = 0;
    while (goal && text[cursor])
      if (text[cursor++] == '\n')
        goal--;
    for (int i = 0;
         i < skip + (x - 12) / 8 && text[cursor] && text[cursor] != '\n'; i++)
      cursor = boundary(cursor, 1);
  }
  if (!*error && inspector >= 0 && inspector < draft.count && y >= 210) {
    adjust_motion(x, y, e.button == SDL_BUTTON_RIGHT ? -1 : 1);
    return;
  }
  if (*error || y < 231)
    return;
  int i = (y - 231) / 22, j = (x - 133) / 37;
  if (i >= draft.count || i >= 6)
    return;
  if (x < 133) {
    inspector = i;
    return;
  }
  if (j >= draft.rows[i].length || j >= 13)
    return;
  Cell c = draft.rows[i].cells[j];
  const char *notes[] = {".",  "D3", "F3", "A3", "C4", "E4",
                         "G4", "A4", "D5", "E5", "G5"};
  int at = 0;
  for (int k = 0; k < 11; k++)
    if (strlen(notes[k]) == (size_t)(c.to - c.from) &&
        !strncmp(text + c.from, notes[k], c.to - c.from))
      at = k;
  replace(c.from, c.to,
          e.button == SDL_BUTTON_RIGHT ? "." : notes[(at + 1) % 11]);
}
static void event(SDL_Event ev, bool *quit) {

  if (ev.type == SDL_EVENT_QUIT)
    *quit = true;
  if (ev.type == SDL_EVENT_WINDOW_CLOSE_REQUESTED) {
    if (ev.window.windowID == SDL_GetWindowID(desk))
      *quit = true;
    else {
      SDL_HideWindow(stage_window());
      visible = false;
    }
  }
  if (ev.type == SDL_EVENT_KEY_DOWN) {
    bool projector = ev.key.windowID == SDL_GetWindowID(stage_window());
    if (!projector || ev.key.key == SDLK_F2 || ev.key.key == SDLK_F6 ||
        ev.key.key == SDLK_F7 || ev.key.key == SDLK_F8)
      key(ev.key);
  }
  if (ev.type == file_event && ev.user.data1) {
    propose(ev.user.data1);
    SDL_free(ev.user.data1);
  }
  if (ev.type == SDL_EVENT_DROP_FILE &&
      ev.drop.windowID == SDL_GetWindowID(desk) && ev.drop.data)
    propose(ev.drop.data);
  if (ev.type == SDL_EVENT_TEXT_INPUT && !timeline &&
      ev.text.windowID != SDL_GetWindowID(stage_window())) {
    if (page == LIBRARY)
      type_into(library.search, ev.text.text);
    else if (renaming)
      type_into(rename_to, ev.text.text);
    else if (!page)
      replace(cursor, cursor, ev.text.text);
  }
  if (ev.type == SDL_EVENT_MOUSE_WHEEL && page && page != IMPORT && !renaming &&
      ev.wheel.windowID == SDL_GetWindowID(desk)) {
    choose(choice - (int)ev.wheel.y);
  }
  if (ev.type == SDL_EVENT_MOUSE_BUTTON_DOWN &&
      ev.button.windowID == SDL_GetWindowID(desk)) {
    SDL_ConvertEventToRenderCoordinates(renderer, &ev);
    click(ev.button);
  }
}
#ifdef UNIT_HOST
#include "../tests/host.h"
#endif
int main(int argc, char **argv) {
  bool test = argc > 1 && !strcmp(argv[1], "--smoke");
#ifdef UNIT_HOST
  bool show = argc == 3 && (!strcmp(argv[1], "--full-set") ||
                            !strcmp(argv[1], "--replay-set"));
  if (show || (argc == 4 && !strcmp(argv[1], "--roundtrip")))
    test = true;
#endif
  char *v = asset("assets/sky.vert"), *f = asset("assets/sky.frag");
  if (!stage(v, f)) {
    SDL_Log("%s", SDL_GetError());
    return 1;
  }
  SDL_free(v);
  SDL_free(f);
  SDL_HideWindow(stage_window());
  char *b = asset("assets/voices.txt"),
       *l = load_asset("scripts/mission.lua", false);
  size_t path_len = argc > 1 ? strlen(argv[1]) : 0;
  bool json = path_len >= 5 && !SDL_strcasecmp(argv[1] + path_len - 5, ".json");
  char *s = argc > 1 && !test && !json ? SDL_LoadFile(argv[1], NULL)
                                       : asset("assets/start.musik");
  if (!s || strlen(s) > MAX_TEXT || !setup(b, 48000))
    return 1;
  load_samples();
  if (!lessons(l))
    SDL_Log("Missions unavailable. Free play is enabled.");
  if (!test)
    open_take();
  strcpy(text, *take.sections && (argc == 1 || json) ? take.score : s);
  refresh_set();
  if (json)
    propose(argv[1]);
  strcpy(previous, text);
  SDL_free(b);
  SDL_free(s);
  SDL_free(l);
  error = parse(text);
  cursor = (int)strlen(text);
  if (!SDL_InitSubSystem(SDL_INIT_AUDIO) ||
      !SDL_CreateWindowAndRenderer("Musik Studio", 1240, 800,
                                   SDL_WINDOW_RESIZABLE, &desk, &renderer))
    return 1;
  SDL_SetRenderLogicalPresentation(renderer, 620, 400,
                                   SDL_LOGICAL_PRESENTATION_LETTERBOX);
  file_event = SDL_RegisterEvents(1);
  SDL_StartTextInput(desk);
  SDL_AudioSpec format = {SDL_AUDIO_F32, 2, TAKE_RATE};
  stream = SDL_OpenAudioDeviceStream(SDL_AUDIO_DEVICE_DEFAULT_PLAYBACK, &format,
                                     mix, NULL);
  if (!stream) {
    SDL_Log("%s", SDL_GetError());
    return 1;
  }
#ifdef UNIT_HOST
  if (argc == 4 && !strcmp(argv[1], "--roundtrip")) {
    open_take();
    propose(argv[2]);
    if (!incoming) {
      SDL_Log("%s", status);
      return 3;
    }
    confirm_import(true);
    if (incoming || !export_project(argv[3], &take, text))
      return 4;
    SDL_DestroyAudioStream(stream);
    SDL_Quit();
    return 0;
  }
  if (show) {
    bool ok = show_checks(argv[2], !strcmp(argv[1], "--replay-set"));
    SDL_DestroyAudioStream(stream);
    SDL_Quit();
    return ok ? 0 : 5;
  }
  if (!host_checks())
    return 2;
#endif
  bool quit = false;
  Uint64 start = SDL_GetTicks();
  if (test) {
    launch(false);
    visible = true;
  }
  int events = 0;
  while (!quit) {
    poll_transport();
    SDL_Event ev;
    while (SDL_PollEvent(&ev)) {
      event(ev, &quit);
    }
    SDL_LockAudioStream(stream);
    int beat = state(2), id = state(0), queue = state(1);
    events = state(4);
    int triggers = state(7);
    for (int i = 0; i < TRACKS; i++)
      playSlots[i] = state(8 + i);
    double pos = state(3) + phase(), energy = pulse();
    double period[2] = {4, 3};
    for (int i = 0, k = 0; id && i < active.count && k < 2; i++) {
      Track *row = &active.rows[i];
      if (row->at < 0)
        period[k++] = (double)row->length / row->division;
    }
    SDL_UnlockAudioStream(stream);
    if (visible) {
      int w, h;
      SDL_GetWindowSizeInPixels(stage_window(), &w, &h);
      if (black)
        dark_stage();
      else if (preview) {
        captions(w, h, 0, 0, 0, 0);
        draw(w, h, still ? 0 : SDL_GetTicks() * .001, 0, 4, 3, 0);
      } else {
        captions(w, h, id, beat, pos, triggers);
        draw(w, h, still ? 0 : SDL_GetTicks() * .001, still ? (int)pos : pos,
             period[0], period[1], still ? 0 : energy);
      }
    }
    drawdesk(beat, pos, id, queue);
    if (test && SDL_GetTicks() - start > 1200)
      quit = true;
    SDL_Delay(16);
  }
  if (recording)
    finish_take(true);
  SDL_free(incoming);
  SDL_DestroyAudioStream(stream);
  release_plan();
  if (ink)
    SDL_DestroyRenderer(ink);
  SDL_DestroySurface(panel);
  SDL_Quit();
  return test && events < 2;
}
