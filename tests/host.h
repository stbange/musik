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
static bool host_checks(void) {
  bool quit = false;
  SDL_Event e = {0};
  e.type = SDL_EVENT_WINDOW_CLOSE_REQUESTED;
  e.window.windowID = SDL_GetWindowID(desk);
  event(e, &quit);
  REQUIRE(quit);
  quit = false;
  press(SDLK_F2, false);
  REQUIRE(visible);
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
  for (int i = 0; i < 9; i++)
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
  click((SDL_MouseButtonEvent){.x = 210, .y = 255});
  press(SDLK_RETURN, true);
  for (int block = 0; block < 38; block++)
    mix(NULL, stream, BLOCK * 8, 0);
  REQUIRE(observed & 1);
  SDL_UnlockAudioStream(stream);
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
  return true;
}
