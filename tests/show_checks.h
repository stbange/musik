// The same set as tests/performance.cjs --hour --set. Exercise the native
// host in accelerated time, without waiting for a real output device.
enum { SHOW_FRAMES = TAKE_RATE * 3600, SHOW_CLIPS = 202 };
static bool show_audio(bool playback, Uint64 *digest) {
  Uint64 hash = 14695981039346656037ULL;
  int beats = 0;
  const int tempos[] = {72, 96, 84};
  for (int segment = 0; segment <= 100; segment++) {
    int bpm = tempos[segment % 3];
    int length = (segment == 100 ? 100 : 35) * bpm / 60;
    if (!playback) {
      cue_song(segment % 3);
      if (!segment)
        toggle_record();
      REQUIRE(recording && pending_song);
      if (segment == 1)
        replace(0, (int)strlen(text), "tempo 80\n# private\nbell [");
    }
    for (int beat = 0; beat < length; beat++) {
      int clip = 2 * segment + (beat >= 8);
      Uint64 first = frames;
      do {
        int n = playback ? 997 : BLOCK;
        if (!playback && !segment && beat == 7 && frames_left() > 32)
          n = SDL_min(n, frames_left() - 32);
        if (!playback && !segment && beat == 7 && frames_left() == 32) {
          cue_song(1);
          press(SDLK_ESCAPE, false);
          REQUIRE(!state(1));
        }
        float *samples = mix_block(&n);
        REQUIRE(samples);
        // Replay has a deliberate 128-frame stop ramp.
        int common =
            SDL_min((int)frames, SHOW_FRAMES - 128) - (int)(frames - n);
        for (int j = 0; j < 2 * common; j++) {
          Uint32 word;
          memcpy(&word, samples + j, sizeof word);
          hash = (hash ^ word) * 1099511628211ULL;
        }
      } while (frames_left());
      REQUIRE(state(2) == beats++ && state(3) == (beat < 8 ? beat : beat - 8) &&
              state(5) == bpm);
      if (playback)
        REQUIRE(playing_clip == clip);
      else {
        poll_transport();
        REQUIRE(!save_failed && recording && capture.count == clip + 1);
        Clip *c = &capture.clips[clip];
        REQUIRE(c->end == frames && c->entry == (beat < 8) && !c->offset);
        if (!beat || beat == 8)
          REQUIRE(c->first == first && c->beat == (Uint32)(beats - 1));
        if (clip == 128 && !beat) {
          static Session disk;
          REQUIRE(load_session(checkpoint, &disk) &&
                  disk.partial.count == 129 &&
                  disk.partial.clips[128].end == frames);
          error = parse(text);
        }
      }
    }
    REQUIRE(frames ==
            (Uint64)(segment == 100 ? 3600 : (segment + 1) * 35) * TAKE_RATE);
  }
  REQUIRE(frames == SHOW_FRAMES);
  *digest = hash;
  return true;
}
static bool show_checks(const char *file, bool imported) {
  SDL_AudioStream *device = stream;
  SDL_AudioSpec format = {SDL_AUDIO_F32, 2, TAKE_RATE};
  stream = SDL_CreateAudioStream(&format, &format);
  REQUIRE(stream);
  open_take();
  practice(0, false);
  Uint64 live = 0, replayed = 0;
  if (!imported) {
    SDL_zero(take);
    char *night = asset("assets/night-set.json");
    REQUIRE(change_set(&take, 0, 0, NULL, NULL, night));
    SDL_free(night);
    refresh_set();
    REQUIRE(song_count == 3);
    REQUIRE(show_audio(false, &live));
    halt();
    REQUIRE(!save_failed && !recording && take.original.count == SHOW_CLIPS);
    SDL_zero(take);
    open_take();
    REQUIRE(!protected_save && take.edit.count == SHOW_CLIPS);
    REQUIRE(export_project(file, &take, take.score));
  }
  SDL_zero(take);
  REQUIRE(!import_project(file, &take));
  REQUIRE(take.original.count == SHOW_CLIPS && take.edit.count == SHOW_CLIPS);
  for (int i = 0; i < SHOW_CLIPS; i++) {
    Clip *c = &take.original.clips[i];
    REQUIRE(c->entry == (i % 2 == 0) && c->rate == TAKE_RATE);
    REQUIRE(!strcmp(clip_text(&take.original, c),
                    clip_text(&take.edit, &take.edit.clips[i])));
    if (!imported) {
      Clip *heard = &capture.clips[i];
      REQUIRE(heard->first == c->first && heard->end == c->end &&
              heard->beat == c->beat && heard->offset == c->offset &&
              heard->span == c->span);
    }
  }
  replay();
  int compiled = 0;
  for (int i = 0; i < plan_count; i++)
    compiled += plan[i].owner;
  REQUIRE(replaying && compiled == 6);
  REQUIRE(show_audio(true, &replayed));
  REQUIRE(!live || live == replayed);
  SDL_Log("Night set: %d frames, %d starts, %u source bytes, %d scores, %u "
          "bytes plan and scores, PCM "
          "%" SDL_PRIu64,
          SHOW_FRAMES, SHOW_CLIPS, take.edit.used, compiled,
          (unsigned)(sizeof plan + compiled * sizeof(Version) + take.edit.used),
          replayed);
  halt();
  SDL_DestroyAudioStream(stream);
  stream = device;
  return true;
}
