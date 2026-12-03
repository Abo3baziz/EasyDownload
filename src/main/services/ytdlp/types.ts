export interface YtDlpFormat {
  format_id?: string
  format_note?: string
  format?: string
  ext?: string
  height?: number | null
  width?: number | null
  fps?: number | null
  vcodec?: string | null
  acodec?: string | null
  filesize?: number | null
  filesize_approx?: number | null
  tbr?: number
  abr?: number
  vbr?: number
  url?: string | null
  protocol?: string
}

export interface YtDlpMedia {
  id: string
  title: string
  thumbnail?: string | null
  thumbnails?: Array<{ url?: string | null }> | null
  duration?: number | null
  uploader?: string | null
  channel?: string | null
  webpage_url?: string | null
  webpage_url_domain?: string | null
  extractor?: string | null
  extractor_key?: string | null
  formats?: Array<YtDlpFormat | null>
  _type?: string
  entries?: Array<YtDlpPlaylistEntry | null>
  playlist_id?: string | null
  playlist_title?: string | null
}

export interface YtDlpPlaylistEntry {
  id?: string | null
  title?: string | null
  url?: string | null
  duration?: number | null
  thumbnails?: Array<{ url?: string | null }> | null
}
