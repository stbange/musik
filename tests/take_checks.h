// Feed a detached SDL stream by hand so the audio clock runs independently
// of UI redraws and we can compare every stereo sample across buffer sizes.
static int perform_beat(float *pcm, int size) {
  int count = 0;
  do {
    int n = size;
    float *out = mix_block(&n);
    if (!out)
      break;
    if (pcm)
      memcpy(pcm + 2 * count, out, n * 2 * sizeof(float));
    count += n;
  } while (frames_left());
  return count;
}
static bool take_checks(void) {
  SDL_AudioStream *device = stream;
  SDL_AudioSpec format = {SDL_AUDIO_F32, 2, TAKE_RATE};
  stream = SDL_CreateAudioStream(&format, &format);
  REQUIRE(stream);
  open_take();
  SDL_RemovePath(checkpoint);
  take.original.count = take.edit.count = take.partial.count = 0;
  protected_save = timeline = false;
  const char *thin = "tempo 137\nhaze [D3 A3] room 30\n# café \"x\" \\";
  const char *rev = "tempo 240\nhaze [F3 A3] room 30";
  const char *wide = "tempo 96\nhaze [D3 A3]\nglass [C5 E5]";
  replace(0, strlen(text), thin);
  practice(10, false);
  press(SDLK_F10, false);
  drawdesk(0, 0, 0, 0);
  press(SDLK_F11, false);
  REQUIRE(!running);
  press(SDLK_F9, false);
  REQUIRE(running && recording && !timeline);
  static float pcm[300000], played[300000];
  int length = perform_beat(pcm, 123);
  poll_transport();
  REQUIRE(!save_failed && take.partial.count == 1 &&
          take.partial.clips[0].span == 1);
  replace(0, strlen(text), wide);
  launch(true);
  press(SDLK_ESCAPE, false);
  length += perform_beat(pcm + 2 * length, 989);
  replace(0, strlen(text), rev);
  launch(false);
  replace(0, strlen(text), "tempo 120\nbell [");
  REQUIRE(*error);
  for (int i = 0; i < 3; i++)
    length += perform_beat(pcm + 2 * length, 1024);
  replace(0, strlen(text), wide);
  launch(true);
  replace(0, strlen(text), "tempo 60\n# private\nbell [D4]");
  for (int i = 0; i < 2; i++)
    length += perform_beat(pcm + 2 * length, 701);
  press(SDLK_F9, false);
  REQUIRE(!recording && timeline && running && !save_failed);
  drawdesk(state(2), state(3), state(0), 0);
  REQUIRE(progress & (1 << 9));
  Clip *c = take.edit.clips;
  REQUIRE(take.edit.count == 3 && !strcmp(clip_text(&take.edit, &c[0]), thin) &&
          !strcmp(clip_text(&take.edit, &c[1]), rev) &&
          !strcmp(clip_text(&take.edit, &c[2]), wide));
  REQUIRE(c[0].span == 2 && c[1].span == 3 && c[2].span == 2);
  REQUIRE(c[0].offset == 0 && c[1].offset == 2 && c[2].offset == 0);
  REQUIRE(!c[0].first && c[0].end == 42044 && c[1].first == 42044 &&
          c[1].end == 78044 && c[2].first == 78044 && c[2].end == length);
  REQUIRE(!shortened(&take));
  practice(11, false);
  press(SDLK_F2, false);
  drawdesk(0, 0, 0, 0);
  REQUIRE(progress & (1 << 10));
  press(SDLK_F2, false);
  practice(12, false);
  press(SDLK_F11, false);
  REQUIRE(replaying && published(plan[1].id) && !published(0));
  launch(false);
  REQUIRE(!state(0) && state(1) == plan[0].id);
  perform_beat(NULL, 512);
  press(SDLK_F5, false);
  REQUIRE(!running && !(progress & (1 << 11)));
  press(SDLK_F11, false);
  press(SDLK_DOWN, false);
  press(SDLK_LEFT, false);
  REQUIRE(shortened(&take) && plan[1].span == 3 && c[1].span == 2);
  drawdesk(0, 0, plan[0].id, 0);
  int pos = 0;
  for (int i = 0; i < 7; i++)
    pos += perform_beat(played + pos * 2, 433);
  REQUIRE(pos == length &&
          !memcmp(played, pcm, (pos - 128) * 2 * sizeof(float)));
  mix(NULL, stream, 512, 0);
  REQUIRE(finished && !strcmp(text, "tempo 60\n# private\nbell [D4]"));
  poll_transport();
  drawdesk(0, 0, 0, 0);
  REQUIRE(!running && (progress & (1 << 11)));
  press(SDLK_E, false);
  REQUIRE(strstr(status, "take.musik.json"));
  char *json = SDL_LoadFile(portable, NULL);
  REQUIRE(json && strstr(json, "\\u0022x\\u0022") &&
          strstr(json, "\"offset\":2,\"span\":2") &&
          strstr(json, "\"firstFrame\":42044") && !strstr(json, "private"));
  SDL_free(json);
  open_take();
  REQUIRE(!protected_save && shortened(&take) &&
          take.original.clips[1].span == 3);
  error = parse(text);
  practice(18, false);
  press(SDLK_F10, false);
  press(SDLK_F11, false);
  REQUIRE(replaying && bridge);
  for (int i = 0; i < 7; i++)
    perform_beat(NULL, 700);
  poll_transport();
  drawdesk(0, 0, 0, 0);
  REQUIRE(progress & (1 << 17));
  press(SDLK_RIGHT, false);
  REQUIRE(!shortened(&take));
  press(SDLK_RIGHT, false);
  REQUIRE(!shortened(&take));
  press(SDLK_LEFT, false);
  press(SDLK_LEFT, false);
  press(SDLK_RIGHT, false);
  press(SDLK_Z, false);
  REQUIRE(shortened(&take));
  press(SDLK_PAGEUP, false);
  REQUIRE(!shortened(&take) && !selected &&
          !strcmp(clip_text(&take.edit, &c[0]), rev));
  press(SDLK_PAGEDOWN, false);
  press(SDLK_F12, false);
  REQUIRE(!selected && c[1].span == 3);
  press(SDLK_UP, false);
  press(SDLK_D, false);
  REQUIRE(selected == 1 && take.edit.count == 4 && !shortened(&take));
  press(SDLK_DELETE, false);
  REQUIRE(take.edit.count == 3);
  click((SDL_MouseButtonEvent){.x = 60, .y = 110});
  press(SDLK_D, false);
  press(SDLK_RETURN, false);
  REQUIRE(!timeline && !strcmp(text, thin));
  practice(16, false);
  replace(0, strlen(text), "tempo 137\nhaze [D3 A3]\nbell [A4] at 1.2");
  press(SDLK_F10, false);
  press(SDLK_U, false);
  REQUIRE(!strcmp(clip_text(&take.edit, &c[1]), text) &&
          !strcmp(clip_text(&take.edit, &c[0]), thin));
  press(SDLK_F11, false);
  REQUIRE(plan[1].placement == 2);
  for (int i = 0; i < 3; i++)
    perform_beat(NULL, 337);
  REQUIRE(!(observed & (1 << 15)));
  perform_beat(NULL, 337);
  drawdesk(0, 0, state(0), 0);
  REQUIRE(progress & (1 << 15));
  press(SDLK_F5, false);
  press(SDLK_F12, false);
  press(SDLK_ESCAPE, false);
  practice(17, true);
  REQUIRE(!*error);
  replace(0, strlen(text), thin);
  press(SDLK_F5, false);
  perform_beat(NULL, 1024);
  replace(0, strlen(text), wide);
  launch(true);
  press(SDLK_ESCAPE, false);
  perform_beat(NULL, 1024);
  REQUIRE(!(observed & (1 << 16)));
  launch(true);
  perform_beat(NULL, 1024);
  drawdesk(0, 0, state(0), 0);
  REQUIRE(progress & (1 << 16));
  // Start a replacement midway through a beat. The first complete beat
  // is the new origin. Checkpoints retain the previous working order.
  int n = 512;
  mix_block(&n);
  press(SDLK_F9, false);
  REQUIRE(replacing && !recording);
  press(SDLK_F9, false);
  REQUIRE(recording);
  perform_beat(NULL, 300);
  REQUIRE(!capture.count);
  // A failed save must leave the previous checkpoint and audio intact.
  perform_beat(NULL, 892);
  poll_transport();
  REQUIRE(!save_failed && take.partial.clips[0].span == 1);
  char path[4096];
  strcpy(path, checkpoint);
  strcat(checkpoint, "/unwritable");
  for (int i = 1; i < 4; i++) {
    perform_beat(NULL, 892);
    poll_transport();
  }
  REQUIRE(save_failed && running && recording);
  static Session disk;
  REQUIRE(load_session(path, &disk) && disk.partial.clips[0].span == 1);
  strcpy(checkpoint, path);
  timeline_key(SDLK_S);
  REQUIRE(!save_failed && load_session(path, &disk) &&
          disk.partial.clips[0].span == 4);
  error = parse(text);
  REQUIRE(take.partial.count == 1 && take.partial.clips[0].span == 4);
  press(SDLK_F10, false);
  drawdesk(0, 0, state(0), 0);
  finish_take(true);
  halt();
  open_take();
  REQUIRE(timeline && take.partial.count == 1 && take.edit.count == 3);
  drawdesk(0, 0, 0, 0);
  press(SDLK_F9, false);
  REQUIRE(!recording);
  press(SDLK_P, false);
  REQUIRE(strstr(status, "interrupted.musik.json"));
  strcat(checkpoint, "/unwritable");
  press(SDLK_R, false);
  press(SDLK_R, false);
  REQUIRE(save_failed && take.edit.count == 3 && take.partial.count == 1);
  strcpy(checkpoint, path);
  press(SDLK_R, false);
  press(SDLK_R, false);
  REQUIRE(!save_failed && take.edit.count == 1 && !take.partial.count);
  replace(0, strlen(text), "tempo 240\nglass [.]");
  REQUIRE(!*error);
  // A failed final write must not promote the new take over the old one.
  toggle_record();
  toggle_record();
  perform_beat(NULL, 512);
  strcat(checkpoint, "/unwritable");
  toggle_record();
  REQUIRE(!recording && running && timeline && save_failed &&
          take.partial.count == 1 && take.edit.clips[0].span == 4 &&
          take.partial.clips[0].span == 1);
  REQUIRE(load_session(path, &disk) && disk.edit.clips[0].span == 4 &&
          !disk.partial.count);
  timeline_key(SDLK_DELETE);
  timeline_key(SDLK_DELETE);
  REQUIRE(save_failed && take.partial.count == 1);
  strcpy(checkpoint, path);
  timeline_key(SDLK_DELETE);
  timeline_key(SDLK_DELETE);
  REQUIRE(!save_failed && !take.partial.count);
  halt();
  error = parse(text);
  press(SDLK_F9, false);
  press(SDLK_F9, false);
  for (int i = 0; i < MAX_CLIPS; i++) {
    if (i)
      launch(true);
    perform_beat(NULL, 1536);
    if (i >= 126 && i <= 128) {
      poll_transport();
      REQUIRE(!save_failed && recording && !saturated &&
              take.partial.count == i + 1 &&
              take.partial.used == strlen(text) + 1);
      REQUIRE(load_session(checkpoint, &disk) && disk.edit.count == 1 &&
              disk.partial.count == i + 1 &&
              disk.partial.clips[i].end == frames);
      error = parse(text);
    }
  }
  launch(false);
  perform_beat(NULL, 512);
  poll_transport();
  REQUIRE(saturated && running && !recording &&
          take.partial.count == MAX_CLIPS);
  REQUIRE(take.edit.count == 1 && !text_limit);
  SDL_PathInfo info;
  REQUIRE(SDL_GetPathInfo(checkpoint, &info) && info.size < 110000);
  REQUIRE(load_session(checkpoint, &disk) && disk.partial.count == MAX_CLIPS &&
          disk.partial.used == strlen(text) + 1);
  REQUIRE(export_session(project_path, &disk.partial, &disk.partial));
  REQUIRE(!import_project(project_path, &disk) && disk.edit.count == MAX_CLIPS);
  SDL_RemovePath(project_path);
  Uint64 prior = frames;
  perform_beat(NULL, 64);
  REQUIRE(frames > prior);
  halt();
  SDL_zero(take);
  open_take();
  REQUIRE(!running && !recording && timeline && !protected_save &&
          take.edit.count == 1 && take.partial.count == MAX_CLIPS);
  press(SDLK_DELETE, false);
  press(SDLK_DELETE, false);
  REQUIRE(!take.partial.count && take.edit.count == 1);
  // One compilation remains alive when all 2,048 rows share a score.
  undo = take.edit;
  take.edit = disk.edit;
  edit_set(SDLK_T);
  REQUIRE(strstr(status, "128 passes"));
  error = parse(text);
  replay();
  REQUIRE(replaying && plan_count == MAX_CLIPS && plan[0].owner);
  for (int i = 1; i < MAX_CLIPS; i++)
    REQUIRE(!plan[i].owner && plan[i].version == plan[0].version);
  SDL_Log("Full timeline: %u bytes text, %u bytes plan and score, %" SDL_PRIu64
          " bytes checkpoint",
          take.edit.used,
          (unsigned)(sizeof plan + sizeof(Version) + take.edit.used),
          info.size);
  halt();
  REQUIRE(plan_count == 0);
  take.edit = undo;
  // Exhaust the byte budget well before the row limit. Repeated text
  // still fits and changing a shared clip cannot invalidate its siblings.
  char padded[MAX_TEXT + 1];
  toggle_record();
  toggle_record();
  for (int i = 0; i < SONG_PASSES; i++) {
    int n =
        SDL_snprintf(padded, sizeof padded, "tempo 240\nglass [.]\n# %d ", i);
    memset(padded + n, ' ', MAX_TEXT - n);
    padded[MAX_TEXT] = 0;
    replace(0, strlen(text), padded);
    REQUIRE(!*error);
    launch(true);
    perform_beat(NULL, 512);
  }
  REQUIRE(capture.used == TAKE_BYTES);
  launch(true);
  perform_beat(NULL, 512);
  REQUIRE(!saturated && capture.count == SONG_PASSES + 1);
  replace(0, strlen(text), thin);
  launch(true);
  perform_beat(NULL, 512);
  poll_transport();
  REQUIRE(text_limit && saturated && !save_failed && running && !recording &&
          take.partial.count == SONG_PASSES + 1);
  REQUIRE(load_session(checkpoint, &disk) && disk.partial.used == TAKE_BYTES);
  // An oversized portable export must not truncate a previous file.
  REQUIRE(export_session(project_path, &disk.edit, &disk.original));
  while (capture.count < MAX_CLIPS) {
    capture.clips[capture.count] = capture.clips[0];
    capture.count++;
  }
  REQUIRE(!export_session(project_path, &capture, &capture));
  REQUIRE(!import_project(project_path, &disk) && disk.edit.count == 1);
  SDL_RemovePath(project_path);
  REQUIRE(load_session(checkpoint, &disk));
  REQUIRE(!repack(&disk.partial, &take.partial, SONG_PASSES, thin) &&
          disk.partial.used == TAKE_BYTES);
  REQUIRE(!strcmp(clip_text(&disk.partial, &disk.partial.clips[SONG_PASSES]),
                  padded));
  REQUIRE(repack(&disk.partial, &take.partial, 0, thin) &&
          disk.partial.used < TAKE_BYTES);
  timeline_key(SDLK_DELETE);
  timeline_key(SDLK_DELETE);
  halt();
  size_t bytes;
  char *snapshot = SDL_LoadFile(checkpoint, &bytes);
  REQUIRE(snapshot && bytes > 20);
  // Reject malformed lengths, impossible bounds and bad clip references.
  REQUIRE(!export_session(rescue, &take.partial, &take.original));
  REQUIRE(SDL_SaveFile(checkpoint, snapshot, 19) &&
          !load_session(checkpoint, &disk));
  size_t edit_origin = 5 + 8 + take.original.used + 49 +
                       strlen(take.original.clips[0].part) + 8 + take.edit.used;
  size_t origin = 13 + take.original.used;
  const size_t damaged[] = {4,           5,           9,           origin - 1,
                            origin,      origin + 12, origin + 32, origin + 40,
                            origin + 44, edit_origin};
  for (size_t i = 0; i < SDL_arraysize(damaged); i++) {
    size_t off = damaged[i];
    REQUIRE(off + 4 < bytes);
    char copy[4];
    memcpy(copy, snapshot + off, 4);
    memset(snapshot + off, 0xff, 4);
    Uint32 checksum = SDL_Swap32LE(SDL_crc32(0, snapshot, bytes - 4));
    memcpy(snapshot + bytes - 4, &checksum, 4);
    REQUIRE(SDL_SaveFile(checkpoint, snapshot, bytes) &&
            !load_session(checkpoint, &disk));
    memcpy(snapshot + off, copy, 4);
  }
  snapshot[bytes - 1] ^= 1;
  REQUIRE(SDL_SaveFile(checkpoint, snapshot, bytes));
  SDL_free(snapshot);
  open_take();
  REQUIRE(protected_save && !take.edit.count);
  press(SDLK_S, false);
  REQUIRE(save_failed);
  drawdesk(0, 0, 0, 0);
  SDL_RemovePath(checkpoint);
  REQUIRE(!load_session(checkpoint, &take));
  protected_save = save_failed = timeline = false;
  SDL_DestroyAudioStream(stream);
  stream = device;
  // Drive the real callback with SDL's dummy output device. A full playback
  // must stop even if the UI never polls during the clip.
  replace(0, strlen(text), "tempo 240\nglass [C5]");
  click((SDL_MouseButtonEvent){.x = 300, .y = 14});
  Uint64 deadline = SDL_GetTicks() + 3000;
  while (!take.partial.count && SDL_GetTicks() < deadline) {
    SDL_Delay(5);
    poll_transport();
  }
  REQUIRE(take.partial.count == 1 && running);
  press(SDLK_F5, false);
  REQUIRE(take.edit.count == 1 && !running && !recording);
  press(SDLK_F11, false);
  deadline = SDL_GetTicks() + 4000;
  while (running && SDL_GetTicks() < deadline) {
    SDL_Delay(10);
    poll_transport();
  }
  REQUIRE(!running && !replaying);
  timeline = false;
  SDL_RemovePath(checkpoint);
  practice(0, false);
  return true;
}
