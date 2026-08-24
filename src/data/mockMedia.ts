import type { MediaItem } from '../domain/media'

// Public CC0/sample clips; the old gtv-videos-bucket URLs now return 403.
const sampleVideos = {
  bigBuckBunny:
    'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4',
  bunnyShort: 'https://www.w3schools.com/html/mov_bbb.mp4',
  flower:
    'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
  friday:
    'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/friday.mp4',
}

export const mockMediaItems: MediaItem[] = [
  {
    id: 'media-010-0010-layout-v003',
    entityId: 'version-010-0010-layout-v003',
    kind: 'video',
    url: sampleVideos.bigBuckBunny,
    posterUrl: 'https://picsum.photos/seed/aurora-layout-v003/640/360',
    label: 'SH010_0010 layout_v003 playblast',
    createdAt: '2026-05-15T14:30:00Z',
  },
  {
    id: 'media-010-0010-anim-v006',
    entityId: 'version-010-0010-anim-v006',
    kind: 'video',
    url: sampleVideos.bunnyShort,
    posterUrl: 'https://picsum.photos/seed/aurora-anim-v006/640/360',
    label: 'SH010_0010 anim_v006 playblast',
    createdAt: '2026-05-18T10:05:00Z',
  },
  {
    id: 'media-010-0020-layout-v002',
    entityId: 'version-010-0020-layout-v002',
    kind: 'image',
    url: 'https://picsum.photos/seed/aurora-layout-v002/640/360',
    label: 'SH010_0020 layout_v002 still',
    createdAt: '2026-05-21T16:45:00Z',
  },
  {
    id: 'media-010-0020-lighting-v001',
    entityId: 'version-010-0020-lighting-v001',
    kind: 'video',
    url: sampleVideos.flower,
    posterUrl: 'https://picsum.photos/seed/aurora-lighting-v001/640/360',
    label: 'SH010_0020 lighting_v001 render',
    createdAt: '2026-05-24T09:20:00Z',
  },
  {
    id: 'media-010-0030-fx-v001',
    entityId: 'version-010-0030-fx-v001',
    kind: 'image',
    url: 'https://picsum.photos/seed/aurora-fx-v001/640/360',
    label: 'SH010_0030 fx_v001 sim preview',
    createdAt: '2026-05-26T18:10:00Z',
  },
  {
    id: 'media-020-0010-comp-v004',
    entityId: 'version-020-0010-comp-v004',
    kind: 'video',
    url: sampleVideos.friday,
    posterUrl: 'https://picsum.photos/seed/aurora-comp-v004/640/360',
    label: 'SH020_0010 comp_v004 review quicktime',
    createdAt: '2026-05-27T11:55:00Z',
  },
]
