static void type_text(const char *s) {
  bool quit = false;
  SDL_Event ev = {0};
  ev.type = SDL_EVENT_TEXT_INPUT;
  ev.text.text = s;
  event(ev, &quit);
}
static void combo(SDL_Keycode k, SDL_Keymod mod) {
  key((SDL_KeyboardEvent){.key = k, .mod = mod});
}
static void show_studio(void) {
  drawdesk(state(2), state(3), state(0), state(1));
}
static bool library_checks(void) {
  const char *before = "tempo 93 seed 179\nglass [D4 . . A4]\n# café";
  replace(0, strlen(text), before);
  SDL_RemovePath(favorites);
  click((SDL_MouseButtonEvent){.x = 401, .y = 39});
  REQUIRE(page == LIBRARY && library.count == 1117 && library.found == 1117);
  int counts[TYPES] = {0};
  for (int i = 0; i < library.count; i++)
    counts[library.items[i].type]++;
  REQUIRE(counts[1] == 146 && counts[2] == 296 && counts[3] == 72 &&
          counts[4] == 576 && counts[5] == 27);
  show_studio();
  press(SDLK_TAB, false);
  press(SDLK_TAB, false);
  type_text("ambient SUNdialé");
  show_studio();
  REQUIRE(!library.found);
  press(SDLK_BACKSPACE, false);
  for (int i = 0; i < 3; i++)
    press(SDLK_RIGHT, false);
  REQUIRE(library.found == 1 && strstr(current_item()->name, "Dawn Sundial"));
  press(SDLK_F, true);
  press(SDLK_B, true);
  build_catalog(&library, favorites);
  error = parse(text);
  REQUIRE(library.found == 1 && current_item()->favorite &&
          !strcmp(text, before));
  show_studio();
  press(SDLK_P, true);
  REQUIRE(preview && replaying);
  static float pcm[100000];
  REQUIRE(perform_beat(pcm, 123) == 36000);
  bool heard = false;
  for (int i = 0; i < 72000; i++)
    if (pcm[i] != 0)
      heard = true;
  REQUIRE(heard);
  for (int i = 0; i < 4; i++)
    perform_beat(NULL, 2048);
  poll_transport();
  REQUIRE(!preview && !running && !strcmp(text, before));
  press(SDLK_P, true);
  combo(SDLK_RETURN, SDL_KMOD_SHIFT);
  REQUIRE(!page && !running && !strncmp(text, before, strlen(before)) &&
          strstr(text, "step 1/2") && draft.tempo == 93);
  press(SDLK_Z, true);
  REQUIRE(!strcmp(text, before));
  press(SDLK_F5, false);
  perform_beat(NULL, 512);
  press(SDLK_L, true);
  press(SDLK_P, true);
  REQUIRE(running && !preview && strstr(status, "Stop"));
  press(SDLK_F, true);
  REQUIRE(!library.found);
  press(SDLK_B, true);
  press(SDLK_LEFT, false);
  while (*library.search)
    press(SDLK_BACKSPACE, false);
  for (int i = 0; i < 3; i++)
    press(SDLK_TAB, false);
  REQUIRE(library.found == 27);
  press(SDLK_PAGEDOWN, false);
  REQUIRE(choice == 8);
  press(SDLK_PAGEUP, false);
  press(SDLK_DOWN, false);
  click((SDL_MouseButtonEvent){.x = 50, .y = 151});
  REQUIRE(choice == 2);
  show_studio();
  int id = state(0);
  press(SDLK_RETURN, false);
  REQUIRE(!page && running && state(0) == id && !state(1) && draft.count >= 2);
  halt();
  replace(0, strlen(text), "tempo 80\n[");
  press(SDLK_L, true);
  combo(SDLK_RETURN, SDL_KMOD_SHIFT);
  REQUIRE(page == LIBRARY && *error);
  press(SDLK_ESCAPE, false);
  SDL_RemovePath(favorites);
  return true;
}
static void drop(const char *path) {
  SDL_Event e = {0};
  e.type = SDL_EVENT_DROP_FILE;
  e.drop.data = path;
  e.drop.windowID = SDL_GetWindowID(desk);
  bool quit = false;
  event(e, &quit);
}
static bool project_checks(void) {
  char path[4096];
  SDL_snprintf(path, sizeof path, "%sassets/dusk.musik.json",
               SDL_GetBasePath());
  const char *files[] = {path, NULL};
  file_chosen(NULL, files, 0);
  SDL_Event e;
  REQUIRE(SDL_PeepEvents(&e, 1, SDL_GETEVENT, file_event, file_event) == 1);
  bool quit = false;
  event(e, &quit);
  REQUIRE(incoming && incoming->edit.count == 4 &&
          incoming->edit.clips[1].passes == 2);
  show_studio();
  click((SDL_MouseButtonEvent){.x = 180, .y = 14});
  press(SDLK_ESCAPE, false);
  REQUIRE(!page && !incoming && !running && *error);
  drop(path);
  char backup[4096];
  strcpy(backup, checkpoint);
  checkpoint[0] = 0;
  press(SDLK_RETURN, false);
  REQUIRE(incoming && *error);
  strcpy(checkpoint, backup);
  press(SDLK_RETURN, false);
  REQUIRE(!incoming && !*error && take.edit.count == 4 && section_count >= 2);
  open_take();
  REQUIRE(!protected_save && take.edit.clips[1].passes == 2 &&
          !take.original.recorded);
  combo(SDLK_S, SDL_KMOD_CTRL | SDL_KMOD_SHIFT);
  char *json = SDL_LoadFile(project_path, NULL);
  REQUIRE(json && strstr(json, " bloom for 6 bars * 2") &&
          !strstr(json, "original"));
  SDL_free(json);
  press(SDLK_F10, false);
  press(SDLK_RIGHT, false);
  REQUIRE(take.edit.clips[1].passes == 2);
  press(SDLK_DOWN, false);
  press(SDLK_PAGEDOWN, false);
  REQUIRE(!take.edit.clips[1].passes && !take.edit.clips[2].passes);
  press(SDLK_Z, false);
  REQUIRE(take.edit.clips[1].passes == 2);
  press(SDLK_F10, false);
  SDL_snprintf(path, sizeof path, "%sassets/moonrise.musik.json",
               SDL_GetBasePath());
  drop(path);
  press(SDLK_RETURN, false);
  REQUIRE(take.original.recorded && take.original.count == 3 &&
          take.original.clips[2].end == 720000);
  press(SDLK_F11, false);
  drop(path);
  REQUIRE(!incoming && replaying);
  for (int i = 0; i < 20; i++)
    perform_beat(NULL, 1536);
  REQUIRE(frames == 720000);
  halt();
  drop("/missing/musik-project.json");
  REQUIRE(!incoming);
  const char *bad[] = {
      "{\"format\":1,\"score\":\"\"}",
      "{\"format\":1,\"score\":\"\",\"sections\":[],\"take\":[{\"text\":"
      "\"tempo 90\\nbell [C4]\",\"offset\":0,\"span\":2}],\"original\":true}",
      "{\"format\":1,\"score\":\"\",\"sections\":[],\"take\":[{\"text\":"
      "\"tempo 90\\nbell "
      "[C4]\",\"offset\":0,\"span\":2,\"beat\":1,\"firstFrame\":100,"
      "\"endFrame\":50,\"sampleRate\":44100}],\"original\":true}",
      "{\"format\":1,\"score\":\"\",\"sections\":[],\"take\":[{\"text\":"
      "\"tempo 90\\nbell "
      "[C4]\",\"offset\":0,\"span\":2,\"beat\":1},{\"text\":\"tempo 90\\nbell "
      "[E4]\",\"offset\":0,\"span\":2,\"beat\":4}],\"original\":true}",
      "{",
      "{\"format\":2}",
      "{\"format\":1,\"score\":\"x\\u0000y\"}",
      "{\"format\":1,\"score\":\"\",\"sections\":[\"bad\"]}",
      "{\"format\":1,\"score\":\"\",\"sections\":[],\"take\":[{}]}",
      "{\"format\":1,\"score\":\"\",\"sections\":[],\"setlist\":[{\"title\":\" "
      "\",\"clips\":[{}]}]}",
      "{\"format\":1,\"score\":\"\",\"sections\":[],\"extra\":[[[[[[[[[[{}]]]]]"
      "]]]]]}",
      "{\"format\":1,\"score\":\"\",\"sections\":[],\"take\":[],\"original\":"
      "true}"};
  for (int i = 0; i < (int)SDL_arraysize(bad); i++) {
    REQUIRE(SDL_SaveFile(project_path, bad[i], strlen(bad[i])));
    drop(project_path);
    REQUIRE(!incoming && take.edit.count == 3 && !*error);
  }
  // A song has its own smaller preparation limit. The same phrase is
  // legal in the timeline and can be reopened after expansion.
  const char *long_set =
      "[{\"title\":\"Long\",\"clips\":[{\"text\":\"tempo 90\\nbell "
      "[C4]\",\"offset\":0,\"span\":1,\"part\":\" a for 1 beats * 129\"}]}]";
  REQUIRE(inspect_set(long_set, songs, -1, &selection) == 1 &&
          strstr(songs[0].issue, "128 passes"));
  const char *long_order =
      "{\"format\":1,\"score\":\"\",\"sections\":[],\"take\":[{\"text\":"
      "\"tempo 90\\nbell [C4]\",\"offset\":0,\"span\":1,\"part\":\" a for 1 "
      "beats * 256\"}]}";
  REQUIRE(SDL_SaveFile(project_path, long_order, strlen(long_order)));
  drop(project_path);
  REQUIRE(incoming && incoming->edit.count == 256 &&
          incoming->edit.used == strlen("tempo 90\nbell [C4]") + 1);
  press(SDLK_ESCAPE, false);
  REQUIRE(!incoming && take.edit.count == 3);
  const char *terms[] = {"no",
                         " abc",
                         " a fromX",
                         " a from 1for 1 beats",
                         " a of 1 beats",
                         " a for1 beats",
                         " !1 for 1 beats",
                         " a from 1 for 1 bars",
                         " a for -1 beats",
                         " a for 1 ticks",
                         " a for 1 beats * 257",
                         " a for 1 beats * 9999999999999",
                         " a for 1 beats * 128",
                         " a for 1 beats"};
  for (int i = 0; i < (int)SDL_arraysize(terms); i++) {
    char buf[1024];
    int len = SDL_snprintf(
        buf, sizeof buf,
        "{\"format\":1,\"score\":\"\",\"sections\":[],\"take\":[{\"offset\":0,"
        "\"span\":1,\"text\":\"tempo 90\\nbell "
        "[C4]\",\"part\":\"%s\"},{\"offset\":0,\"span\":1,\"text\":\"tempo "
        "90\\nbell [D4]\",\"part\":\" a for 1 beats\"}]}",
        terms[i]);
    REQUIRE(SDL_SaveFile(project_path, buf, len));
    drop(project_path);
    REQUIRE(!incoming && take.edit.count == 3);
  }
  const char *example =
      "{\"format\":1,\"score\":\"tempo 80\\n[\",\"sections\":[\"tempo "
      "120\\nbell [D4]\"],"
      "\"take\":[{\"text\":\"tempo 120\\nbell "
      "[D4]\",\"offset\":2,\"span\":4,\"part\":\" !eve from 3 for 1 bars * "
      "2\"}],"
      "\"original\":[{\"text\":\"tempo 120\\nbell "
      "[D4]\",\"offset\":2,\"span\":4,\"beat\":4,\"firstFrame\":88200,"
      "\"endFrame\":176400,\"sampleRate\":44100}],"
      "\"setlist\":[{\"title\":\"First\",\"clips\":[{\"offset\":0,\"span\":1,"
      "\"text\":\"tempo 120\\nbell "
      "[D4]\"},{\"offset\":0,\"span\":1,\"text\":\"tempo 120\\nhaze [A3]\"}]},"
      "{\"title\":\"Unavailable\",\"clips\":[{\"offset\":0,\"span\":1,\"text\":"
      "\"tempo 120\\nunknown [D4]\"}]},"
      "{\"title\":\"Finale\",\"clips\":[{\"offset\":0,\"span\":1,\"text\":"
      "\"tempo 96\\nglass [D4]\"}]}]}";
  REQUIRE(SDL_SaveFile(project_path, example, strlen(example)));
  drop(project_path);
  press(SDLK_RETURN, false);
  REQUIRE(*error && take.edit.count == 2 && take.edit.clips[0].entry &&
          take.original.clips[0].rate == 44100);
  open_take();
  REQUIRE(!protected_save && song_count == 3 && !songs[1].count &&
          songs[0].count == 2);
  error = parse(text);
  press(SDLK_K, true);
  press(SDLK_E, false);
  json = SDL_LoadFile(project_path, NULL);
  REQUIRE(json && strstr(json, "44100") &&
          strstr(json, "!eve from 3 for 1 bars * 2"));
  SDL_free(json);
  return true;
}

static bool set_checks(void) {
  REQUIRE(page == SETS && choice == 0);
  show_studio();
  press(SDLK_A, false);
  REQUIRE(song_count == 3);
  press(SDLK_RETURN, false);
  REQUIRE(running && pending_song && *error);
  perform_beat(NULL, 1000);
  REQUIRE(live_song && song_clip == 0 && published(state(0)) && !pending_song);
  press(SDLK_F9, false);
  press(SDLK_F9, false);
  REQUIRE(recording);
  press(SDLK_K, true);
  press(SDLK_DOWN, false);
  press(SDLK_UP, false);
  REQUIRE(choice == 1);
  press(SDLK_RETURN, false);
  REQUIRE(!state(1) && strstr(status, "voice unknown"));
  combo(SDLK_N, SDL_KMOD_ALT);
  REQUIRE(state(1) && pending_song && !strcmp(pending_song->title, "Finale"));
  show_studio();
  press(SDLK_ESCAPE, false);
  REQUIRE(!state(1) && !pending_song && next_song == 1);
  perform_beat(NULL, 117);
  REQUIRE(capture.count == 1 && song_clip == 1 &&
          strstr(clip_text(&capture, &capture.clips[0]), "haze"));
  perform_beat(NULL, 987);
  REQUIRE(capture.clips[0].span == 2);
  press(SDLK_RETURN, false);
  press(SDLK_PAGEUP, false);
  press(SDLK_DELETE, false);
  REQUIRE(song_count == 2 && pending_song &&
          !strcmp(pending_song->title, "Finale"));
  REQUIRE(perform_beat(NULL, 2048) == 30000);
  REQUIRE(capture.count == 2 && capture.clips[1].entry &&
          strstr(clip_text(&capture, &capture.clips[1]), "glass"));
  press(SDLK_F9, false);
  REQUIRE(!recording && timeline && take.edit.count == 2 &&
          take.edit.clips[1].entry);
  press(SDLK_F5, false);
  press(SDLK_F11, false);
  for (int i = 0; i < 3; i++)
    perform_beat(NULL, 2000);
  REQUIRE(frames == 78000 && playing_clip == 1 && plan[1].mode == SONG);
  halt();
  press(SDLK_K, true);
  press(SDLK_N, false);
  press(SDLK_G, false);
  REQUIRE(song_count == 8);
  press(SDLK_T, false);
  REQUIRE(song_count == 9 && songs[8].count == 2);
  press(SDLK_R, true);
  show_studio();
  press(SDLK_RETURN, false);
  type_text("Vega!");
  press(SDLK_BACKSPACE, false);
  press(SDLK_RETURN, false);
  REQUIRE(!renaming && !strcmp(songs[8].title, "Vega"));
  press(SDLK_PAGEUP, false);
  press(SDLK_PAGEDOWN, false);
  press(SDLK_TAB, false);
  REQUIRE(page == SAVED && section_count == 1);
  show_studio();
  press(SDLK_A, false);
  REQUIRE(section_count == 1);
  combo(SDLK_RETURN, SDL_KMOD_SHIFT);
  REQUIRE(!page && !*error && strstr(text, "bell"));
  press(SDLK_K, true);
  press(SDLK_A, false);
  REQUIRE(song_count == 10 && songs[9].beats == 16);
  press(SDLK_TAB, false);
  press(SDLK_A, false);
  REQUIRE(section_count == 2);
  press(SDLK_RETURN, false);
  perform_beat(NULL, 800);
  REQUIRE(live_song && state(0));
  combo(SDLK_1, SDL_KMOD_ALT);
  REQUIRE(pending_song);
  press(SDLK_ESCAPE, false);
  REQUIRE(!pending_song);
  press(SDLK_F10, false);
  combo(SDLK_1, SDL_KMOD_ALT);
  REQUIRE(timeline && pending_song);
  press(SDLK_ESCAPE, false);
  REQUIRE(timeline && !pending_song);
  press(SDLK_K, true);
  choose(9);
  press(SDLK_RETURN, false);
  combo(SDLK_N, SDL_KMOD_ALT);
  REQUIRE(strstr(status, "End"));
  press(SDLK_ESCAPE, false);
  press(SDLK_ESCAPE, false);
  launch(true);
  perform_beat(NULL, 100);
  REQUIRE(!live_song && !*error);
  halt();
  open_take();
  refresh_set();
  REQUIRE(!protected_save && song_count == 10 && section_count == 2 &&
          take.original.clips[1].entry);
  REQUIRE(!strcmp(songs[8].title, "Vega") && !strcmp(take.score, text));
  SDL_RemovePath(checkpoint);
  return true;
}
// A checkpoint produced by the previous desktop version has no book or
// phrase metadata, and frame positions are always at 48 kHz.
static bool legacy_checkpoint(int version) {
  unsigned char data[256] = {0};
  SDL_IOStream *io = SDL_IOFromMem(data, sizeof data);
  const char *score = "tempo 120\nbell [D4]";
  REQUIRE(io && SDL_WriteU32LE(io, version));
  if (version == 2)
    REQUIRE(SDL_WriteU8(io, 1));
  for (int i = 0; i < 2; i++) {
    REQUIRE(SDL_WriteU32LE(io, 1) && SDL_WriteU32LE(io, 0) &&
            SDL_WriteU32LE(io, 0) && SDL_WriteU32LE(io, 0) &&
            SDL_WriteU32LE(io, 1));
    REQUIRE(SDL_WriteU64LE(io, 0) && SDL_WriteU64LE(io, 24000) &&
            SDL_WriteU32LE(io, (Uint32)strlen(score)) &&
            SDL_WriteIO(io, score, strlen(score)) == strlen(score));
    if (version == 2)
      REQUIRE(SDL_WriteU32LE(io, 48000) && SDL_WriteU32LE(io, 0) &&
              SDL_WriteU8(io, 1) && SDL_WriteU32LE(io, 0));
  }
  REQUIRE(SDL_WriteU32LE(io, 0));
  if (version == 2)
    REQUIRE(SDL_WriteU32LE(io, 0) && SDL_WriteU32LE(io, 0) &&
            SDL_WriteU32LE(io, 0));
  REQUIRE(SDL_WriteU32LE(io, SDL_crc32(0, data, (size_t)SDL_TellIO(io))));
  REQUIRE(SDL_SaveFile(checkpoint, data, (size_t)SDL_TellIO(io)));
  SDL_CloseIO(io);
  open_take();
  REQUIRE(!protected_save && take.edit.count == 1 && take.original.recorded &&
          take.original.clips[0].rate == 48000);
  REQUIRE(take.edit.clips[0].entry == (version == 2));
  REQUIRE(!*take.sections &&
          !strcmp(clip_text(&take.edit, &take.edit.clips[0]), score));
  SDL_RemovePath(checkpoint);
  return true;
}
static bool studio_checks(void) {
  SDL_AudioStream *device = stream;
  SDL_AudioSpec format = {SDL_AUDIO_F32, 2, TAKE_RATE};
  stream = SDL_CreateAudioStream(&format, &format);
  REQUIRE(stream);
  REQUIRE(legacy_checkpoint(1) && legacy_checkpoint(2));
  REQUIRE(library_checks());
  REQUIRE(project_checks());
  REQUIRE(set_checks());
  SDL_DestroyAudioStream(stream);
  stream = device;
  return true;
}
