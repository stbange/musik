// Exercise the native editor with SDL's isolated offscreen and dummy drivers.
#define REQUIRE(x)                                                             \
  do {                                                                         \
    if (!(x)) {                                                                \
      SDL_Log("host test failed %s", #x);                                      \
      return false;                                                            \
    }                                                                          \
  } while (0)
static void press(SDL_Keycode code, bool ctrl) {
  SDL_Event ev = {0};
  ev.type = SDL_EVENT_KEY_DOWN;
  ev.key.key = code;
  ev.key.mod = ctrl ? SDL_KMOD_CTRL : 0;
  bool quit = false;
  event(ev, &quit);
}
#include "show_checks.h"
#include "take_checks.h"
#include "studio_checks.h"
static bool host_checks(void) {
  REQUIRE(total == 146 && bank[140].sample == 1 && bank[141].sample == 2 &&
          bank[145].sample == 6);
  char *ensemble = asset("assets/lagoon.musik");
  REQUIRE(ensemble && !*parse(ensemble) && !*parse(text));
  SDL_free(ensemble);
  bool quit = false;
  SDL_Event e = {0};
  e.type = SDL_EVENT_WINDOW_CLOSE_REQUESTED;
  e.window.windowID = SDL_GetWindowID(desk);
  event(e, &quit);
  REQUIRE(quit);
  quit = false;
  press(SDLK_F2, false);
  REQUIRE(visible);
  press(SDLK_F6, false);
  REQUIRE(black);
  press(SDLK_F2, false);
  press(SDLK_F2, false);
  REQUIRE(black && visible);
  dark_stage();
  drawdesk(0, 0, 0, 0);
  press(SDLK_F6, false);
  press(SDLK_F7, false);
  REQUIRE(!black && still);
  press(SDLK_F7, false);
  SDL_Event stagekey = {0};
  stagekey.type = SDL_EVENT_KEY_DOWN;
  stagekey.key.windowID = SDL_GetWindowID(stage_window());
  stagekey.key.key = SDLK_F5;
  event(stagekey, &quit);
  REQUIRE(!running && !still);
  e.window.windowID = SDL_GetWindowID(stage_window());
  event(e, &quit);
  REQUIRE(!quit && !visible);
  press(SDLK_F2, false);
  press(SDLK_F2, false);
  REQUIRE(!visible);
  e.type = SDL_EVENT_QUIT;
  event(e, &quit);
  REQUIRE(quit);
  char initial[MAX_TEXT + 1];
  strcpy(initial, text);
  press(SDLK_F1, false);
  REQUIRE(hint == 1);
  drawdesk(0, 0, 0, 0);
  for (int i = 0; i < 18; i++)
    press(SDLK_F3, false);
  REQUIRE(!level && !hint);
  drawdesk(0, 0, 0, 0);
  press(SDLK_F3, false);
  REQUIRE(level == 1);
  replace(0, 0, "# preserve me\n");
  press(SDLK_F4, false);
  REQUIRE(retry && !strcmp(initial, text));
  press(SDLK_F4, false); // A repeated key must not discard the undo buffer.
  press(SDLK_Z, true);
  REQUIRE(strstr(text, "preserve me"));
  press(SDLK_Z, true);
  e.type = SDL_EVENT_TEXT_INPUT;
  e.text.windowID = SDL_GetWindowID(desk);
  e.text.text = "!";
  event(e, &quit);
  REQUIRE(*error);
  press(SDLK_F5, false);
  REQUIRE(!running);
  press(SDLK_BACKSPACE, false);
  REQUIRE(!*error && !strcmp(initial, text));
  press(SDLK_RETURN, false);
  press(SDLK_LEFT, false);
  press(SDLK_DELETE, false);
  REQUIRE(!strcmp(text, initial));
  press(SDLK_RIGHT, false);
  REQUIRE(cursor == (int)strlen(initial));
  e.type = SDL_EVENT_MOUSE_BUTTON_DOWN;
  e.button.windowID = SDL_GetWindowID(desk);
  e.button.x = 45;
  e.button.y = 202;
  event(e, &quit);
  click((SDL_MouseButtonEvent){.x = 40, .y = 100});
  press(SDLK_HOME, false);
  REQUIRE(!strncmp(text + cursor, "tempo", 5));
  press(SDLK_END, false);
  REQUIRE(text[cursor] == '\n');
  click((SDL_MouseButtonEvent){.x = 210, .y = 255});
  REQUIRE(strstr(text, "A4 . E5"));
  press(SDLK_Z, true);
  REQUIRE(!strcmp(initial, text));
  click((SDL_MouseButtonEvent){.x = 210, .y = 255, .button = SDL_BUTTON_RIGHT});
  REQUIRE(strstr(text, "A4 . ."));
  press(SDLK_Z, true);
  press(SDLK_S, true);
  REQUIRE(*status);
  press(SDLK_C, true);
  press(SDLK_V, true);
  press(SDLK_Z, true);
  REQUIRE(!strcmp(initial, text));
  replace(0, 0, "# UTF-8 Ł\n\n\n\n\n\n\n\n\n");
  drawdesk(0, 0, 0, 0);
  press(SDLK_Z, true);
  memset(input(), 'z', MAX_TEXT + 1);
  input()[MAX_TEXT + 1] = 0;
  replace(0, 0, input());
  REQUIRE(!strcmp(initial, text));
  replace(0, strlen(text),
          "tempo 100\nbell [A4] at 2.3\nglass [A4] transpose -5");
  REQUIRE(!*error);
  drawdesk(0, 0, 0, 0);
  drawdesk(6, 6, 0, 0);
  press(SDLK_Z, true);
  REQUIRE(!strcmp(initial, text));
  press(SDLK_A, false);
  press(SDLK_F5, false);
  REQUIRE(running);
  // Feed the callback deterministically under the recursive stream lock.
  SDL_LockAudioStream(stream);
  mix(NULL, stream, 8, 0);
  Display *before = published(state(0));
  REQUIRE(before && !strstr(before->rows[0].line, "#"));
  REQUIRE(!strcmp(before->rows[1].line, "glass  [A4 . D5]"));
  click((SDL_MouseButtonEvent){.x = 210, .y = 255});
  press(SDLK_RETURN, true);
  REQUIRE(published(state(0)) == before);
  REQUIRE(!strstr(before->rows[1].line, "E5"));
  for (int block = 0; block < 38; block++)
    mix(NULL, stream, BLOCK * 8, 0);
  REQUIRE(observed & 1);
  REQUIRE(strstr(published(state(0))->rows[1].line, "E5"));
  int current = state(0);
  SDL_UnlockAudioStream(stream);
  captions(1080, 600, current, 2, 2, 2);
  REQUIRE(ink && panel);
  draw(1080, 600, 0, 2, 4, 3, .4);
  press(SDLK_F8, false);
  REQUIRE(hide_code);
  captions(1080, 600, current, 2, 2, 0);
  press(SDLK_F8, false);
  drawdesk(2, 2, revision, 0);
  REQUIRE(progress == 1 && !retry);
  press(SDLK_F3, false);
  press(SDLK_F3, false);
  SDL_LockAudioStream(stream);
  press(SDLK_RETURN, true);
  replace(0, 0, "# next\n");
  for (int block = 0; block < 19; block++)
    mix(NULL, stream, BLOCK * 8, 0);
  REQUIRE(observed & 4);
  SDL_UnlockAudioStream(stream);
  drawdesk(3, 3, revision, 0);
  press(SDLK_F3, false);
  SDL_LockAudioStream(stream);
  press(SDLK_RETURN, true);
  press(SDLK_ESCAPE, false);
  REQUIRE(observed & 8);
  SDL_UnlockAudioStream(stream);
  press(SDLK_F5, false);
  REQUIRE(!running);
  REQUIRE(!published(0));
  replace(0, strlen(text),
          "tempo 90\nbell [C#4+D4 .] step 1/2 vol 85 chance 80 transpose -2 at "
          "2.3 # secret");
  REQUIRE(!*error);
  build_display(&displays[0], text, &draft, revision);
  REQUIRE(!strcmp(
      displays[0].rows[0].line,
      "bell  [C#4+D4 .] step 1/2 vol 85 chance 80 transpose -2 at 2.3"));
  captions(360, 640, revision, 1, 1, 0);
  captions(360, 640, revision, 6, 6, 1);
  Uint8 red, green, blue, alpha;
  REQUIRE(SDL_ReadSurfacePixel(panel, 8 + 8 * displays[0].rows[0].start[0],
                               TRACKS * 16 + 12, &red, &green, &blue, &alpha));
  REQUIRE(red == 255 && green == 181 && blue == 139 && alpha == 255);
  replace(0, strlen(text),
          "tempo 80\npattern drift = glass [D5] vol 100 to 10 over "
          "4\ndrift\ndrift transpose 7 low 900 20 room 60 every 2 reverse pick "
          "0 0 7 12 # private");
  REQUIRE(!*error);
  drawdesk(0, 0, revision, 0);
  click((SDL_MouseButtonEvent){.x = 138, .y = 259});
  REQUIRE(strstr(text, "glass [E5]") && !*error);
  build_display(&displays[0], text, &draft, revision);
  REQUIRE(!strcmp(displays[0].rows[1].line,
                  "glass  [E5] vol 100 to 10 over 4 transpose 7 low 900 20 "
                  "room 60 every 2 reverse pick 0 0 7 12"));
  // Edit a linked use without disturbing its comments or definition.
  click((SDL_MouseButtonEvent){.x = 40, .y = 259});
  REQUIRE(inspector == 1);
  drawdesk(0, 0, revision, 0);
  adjust_motion(120, 235, 1);
  adjust_motion(240, 235, 1);
  adjust_motion(370, 235, -1);
  adjust_motion(510, 235, -1);
  adjust_motion(120, 235, 1);
  adjust_motion(120, 311, 1);
  adjust_motion(240, 311, 1);
  adjust_motion(380, 311, 1);
  adjust_motion(380, 311, 1);
  adjust_motion(120, 330, 1);
  REQUIRE(!*error && draft.seed == 3 &&
          strstr(text, "every 3 rotate pick 0 3 7 10 move cutoff 420 3100 7 "
                       "ease # private"));
  press(SDLK_END, false);
  REQUIRE(column_skip() > 0);
  drawdesk(0, 0, revision, 0);
  adjust_motion(120, 235, -1);
  adjust_motion(120, 235, -1);
  adjust_motion(120, 311, -1);
  adjust_motion(120, 311, -1);
  adjust_motion(120, 330, 1);
  REQUIRE(!*error && strstr(text, "room 60 # private"));
  adjust_motion(120, 311, -1);
  adjust_motion(120, 330, -1);
  REQUIRE(!*error &&
          strstr(text, "room 60 every 2 skip pick 0 3 7 10 # private"));
  click((SDL_MouseButtonEvent){.x = 35, .y = 215});
  REQUIRE(inspector == -1);
  press(SDLK_END, false);
  int offset = column_skip();
  click((SDL_MouseButtonEvent){.x = 20, .y = 130});
  REQUIRE(offset > 0 &&
          cursor == (int)(strstr(text, "drift transpose") - text) + offset + 1);
  replace(0, strlen(text), "tempo 80\nglass [D5] at 2.1");
  click((SDL_MouseButtonEvent){.x = 40, .y = 235});
  adjust_motion(120, 311, 1);
  adjust_motion(120, 254, 1);
  drawdesk(0, 0, revision, 0);
  REQUIRE(!*error && strstr(text, "at 2.1 move pan -75 75 8 line"));
  adjust_motion(40, 215, 1);
  // New missions follow the original nine without remapping saved flags.
  practice(12, false);
  press(SDLK_F3, false);
  REQUIRE(level == SWEEP);
  press(SDLK_F4, false);
  REQUIRE(strstr(text, "wave saw") && !*error);
  press(SDLK_Z, true);
  REQUIRE(strstr(text, "move pan"));
  press(SDLK_F3, false);
  press(SDLK_F3, false);
  REQUIRE(level == REPEAT_BAR);
  press(SDLK_F4, false);
  REQUIRE(strstr(text, "seed 29") && !*error);
  replace(strlen(text), strlen(text), " pick 0 0 7 12");
  drawdesk(0, 0, revision, 0);
  press(SDLK_F5, false);
  SDL_LockAudioStream(stream);
  mix(NULL, stream, 128 * 8, 0);
  for (int round = 0; round < 2; round++) {
    key((SDL_KeyboardEvent){.key = SDLK_RETURN,
                            .mod = SDL_KMOD_CTRL | SDL_KMOD_SHIFT});
    for (int k = 0; k < 90; k++)
      mix(NULL, stream, BLOCK * 8, 0);
    REQUIRE(drill == (round ? PASSED : SAVED_BAR));
    drawdesk(state(2), state(3), revision, 0);
    REQUIRE(!!(progress & (1 << 14)) == round);
  }
  SDL_UnlockAudioStream(stream);
  press(SDLK_F5, false);
  for (int i = 0; i < 4; i++)
    press(SDLK_F3, false);
  REQUIRE(!level);
  REQUIRE(take_checks());
  REQUIRE(studio_checks());
  replace(0, strlen(text), initial);
  REQUIRE(!*error);
  return true;
}
