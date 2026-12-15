#include "engine.h"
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

static void SDLCALL mix(void *data, SDL_AudioStream *s, int needed,
                        int total_bytes) {
  (void)data;
  (void)total_bytes;
  int frames = (needed + 7) / 8;
  while (frames > 0) {
    int k = frames > BLOCK ? BLOCK : frames;
    SDL_PutAudioStreamData(s, render(k), k * 8);
    int id = state(0);
    if (id > training_since) {
      if (level >= SWEEP) {
        drill = rehearse(level, session_id);
        if (drill == PASSED)
          observed |= 1 << (level - 1);
      }
      observed |= evidence() & (id == raised ? ~0 : ~1);
      if (id == edited_queue)
        observed |= 4;
    }
    frames -= k;
  }
}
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
  Caption rows[TRACKS];
} Display;
static Display displays[2];
static int playSlots[TRACKS];
static SDL_Surface *panel;
static SDL_Renderer *ink;
static bool hide_code;

static Display *published(int id) {
  for (int i = 0; i < 2; i++)
    if (id && displays[i].id == id)
      return &displays[i];
  return NULL;
}

static void prepare_display(Display *d) {
  d->id = revision;
  d->count = draft.count;
  d->tempo = draft.tempo;
  for (int i = 0; i < d->count; i++) {
    Track *r = &draft.rows[i];
    Caption *c = &d->rows[i];
    c->division = r->division;
    c->length = r->length;
    c->at = r->at;
    c->varied = r->every != 0;
    int n =
        SDL_snprintf(c->line, sizeof c->line, "%s  [", bank[r->preset].name);
    for (int j = 0; j < r->length; j++) {
      Cell *cell = &r->cells[j];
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
  Display *d = hide_code ? NULL : published(id);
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
  if (*error)
    return;
  SDL_LockAudioStream(stream);
  Display *pending = &displays[displays[0].id == state(0)];
  bool starting = !running;
  commit(++revision, starting || restart, 0);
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
  prepare_display(pending);
  // Revisions keep the stream running. Do not reacquire the device lock.
  if (starting)
    SDL_ResumeAudioStreamDevice(stream);
}
static void halt(void) {
  SDL_PauseAudioStreamDevice(stream);
  SDL_LockAudioStream(stream);
  stop();
  running = false;
  SDL_ClearAudioStream(stream);
  SDL_UnlockAudioStream(stream);
  error = parse(text);
}
static char *load_asset(const char *file, bool required) {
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
  if (restart && level >= SWEEP) {
    const char *phrase = lesson(level, 8, 0);
    if (*phrase && strcmp(text, phrase)) {
      if (!*parse(phrase))
        replace(0, (int)strlen(text), phrase);
      else
        error = parse(text);
    }
  } else if (restart) {
    char *first = load_asset("assets/start.musik", false);
    if (first) {
      if (strcmp(text, first))
        replace(0, (int)strlen(text), first);
      SDL_free(first);
    }
  }
}
static void key(SDL_KeyboardEvent ev) {
  status[0] = 0;
  bool ctrl = ev.mod & (SDL_KMOD_CTRL | SDL_KMOD_GUI);
  switch (ev.key) {
  case SDLK_F1:
    hint = (hint + 1) % 4;
    break;
  case SDLK_F3:
    practice(level == 9 ? SWEEP : level == REPEAT_BAR ? 0 : level + 1, false);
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
    if (visible)
      SDL_ShowWindow(stage_window());
    else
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
  case SDLK_ESCAPE:
    SDL_LockAudioStream(stream);
    if (state(1) > training_since)
      observed |= 8;
    cancel();
    SDL_UnlockAudioStream(stream);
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

static void drawdesk(int beat, double local, int id, int queued) {
  color(0x111320);
  SDL_RenderClear(renderer);
  label(15, 14, 0x77edda, "MUSIK  /  ORBIT");
  label(170, 14, 0xfefbff, running ? "F5 Stop" : "F5 Play");
  label(270, 14, 0xc8adff, "Ctrl+Enter Launch    Esc Cancel    F2 Stage");
  char buf[192];
  SDL_snprintf(buf, sizeof buf, "Beat %d    Active %d    Queued %d    Draft %d",
               beat + 1, id, queued, revision + 1);
  label(15, 39, 0xf3c286, buf);
  if (visible)
    label(344, 39, 0x77edda,
          black ? "F6 Restore   F7 Motion   F8 Code"
                : "F6 Blackout  F7 Motion   F8 Code");
  label(
      15, 65, 0xa7adc8,
      level >= SWEEP
          ? "Ctrl+Shift+Enter cues bar 1    Ctrl+Z undo    F4 load practice "
            "score"
          : "SOURCE   |   Click to position caret   Ctrl+Z undo   Ctrl+S save");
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
          *error ? error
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
  if (level) {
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
                             hint   ? hint + 2
                             : done ? 6
                             : feedback >= SAVED_BAR && feedback != PASSED ? 9
                                                                           : 1,
                             feedback));
  } else
    label(15, 376, 0xc7b3ff, status[0] ? status : "Free play    F3 Missions");
  SDL_RenderPresent(renderer);
}
static void click(SDL_MouseButtonEvent e) {
  int x = e.x, y = e.y;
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
  if (ev.type == SDL_EVENT_TEXT_INPUT &&
      ev.text.windowID != SDL_GetWindowID(stage_window()))
    replace(cursor, cursor, ev.text.text);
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
  char *s = argc > 1 && !test ? SDL_LoadFile(argv[1], NULL)
                              : asset("assets/start.musik");
  if (!s || strlen(s) > MAX_TEXT || !setup(b, 48000))
    return 1;
  load_samples();
  if (!lessons(l))
    SDL_Log("Missions unavailable. Free play is enabled.");
  strcpy(text, s);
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
  SDL_StartTextInput(desk);
  SDL_AudioSpec format = {SDL_AUDIO_F32, 2, 48000};
  stream = SDL_OpenAudioDeviceStream(SDL_AUDIO_DEVICE_DEFAULT_PLAYBACK, &format,
                                     mix, NULL);
  if (!stream) {
    SDL_Log("%s", SDL_GetError());
    return 1;
  }
#ifdef UNIT_HOST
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
      else {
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
  SDL_DestroyAudioStream(stream);
  if (ink)
    SDL_DestroyRenderer(ink);
  SDL_DestroySurface(panel);
  SDL_Quit();
  return test && events < 2;
}
