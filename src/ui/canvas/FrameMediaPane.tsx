import { Show, createSignal } from 'solid-js'
import type { MediaItem } from '../../domain/media'

export function FrameMediaPane(props: { media: MediaItem | null }) {
  const [isPlaying, setIsPlaying] = createSignal(false)
  let videoElement: HTMLVideoElement | undefined

  function togglePlayback(): void {
    if (videoElement === undefined) {
      return
    }

    if (videoElement.paused) {
      void videoElement.play()
    } else {
      videoElement.pause()
    }
  }

  return (
    <div class="production-frame__media">
      <Show
        when={props.media}
        fallback={
          <div class="production-frame__media-empty">
            <span>No media</span>
          </div>
        }
      >
        {(media) => (
          <>
            <div class="production-frame__media-box">
              <Show
                when={media().kind === 'video'}
                fallback={
                  <img
                    src={media().url}
                    alt={media().label}
                    loading="lazy"
                    draggable={false}
                  />
                }
              >
                <video
                  ref={videoElement}
                  src={media().url}
                  poster={media().posterUrl}
                  preload="none"
                  playsinline
                  muted
                  loop
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                />
                <button
                  type="button"
                  class="production-frame__media-toggle"
                  aria-label={isPlaying() ? 'Pause video' : 'Play video'}
                  title={isPlaying() ? 'Pause video' : 'Play video'}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation()
                    togglePlayback()
                  }}
                >
                  {isPlaying() ? '❚❚' : '▶'}
                </button>
              </Show>
            </div>
            <p class="production-frame__media-caption">{media().label}</p>
          </>
        )}
      </Show>
    </div>
  )
}
