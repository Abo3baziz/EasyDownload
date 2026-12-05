import { z } from 'zod'
import { DEFAULT_SETTINGS } from '../constants/defaults'
import { proxySettingsError } from '../utils/proxy'
import { isValidMediaUrl } from '../utils/url'

export const urlSchema = z
  .string()
  .url()
  .refine((value) => isValidMediaUrl(value), {
    message: 'Only http and https URLs are supported.'
  })

export const inspectUrlSchema = z
  .object({
    url: urlSchema
  })
  .strict()

export const downloadOptionsSchema = z
  .object({
    url: urlSchema,
    formatId: z.string().min(1),
    directory: z.string().min(1)
  })
  .strict()

export const idSchema = z
  .object({
    id: z.string().min(1)
  })
  .strict()

export const pathSchema = z
  .object({
    path: z.string().min(1)
  })
  .strict()

export const themePreferenceSchema = z.enum(['system', 'light', 'dark'])
export const languagePreferenceSchema = z.enum(['system', 'en', 'ar'])
export const directionPreferenceSchema = z.enum(['system', 'ltr', 'rtl'])

export const proxySettingsSchema = z
  .object({
    enabled: z.boolean(),
    url: z.string().trim().max(2048),
    username: z.string().trim().max(256),
    password: z.string().max(256)
  })
  .strict()
  .superRefine((proxy, ctx) => {
    const message = proxySettingsError(proxy)
    if (message) {
      ctx.addIssue({ code: 'custom', path: ['url'], message })
    }
  })

export const settingsPreferencesSchema = z
  .object({
    notificationsEnabled: z.boolean(),
    concurrencyLimit: z
      .number()
      .int()
      .min(DEFAULT_SETTINGS.minConcurrencyLimit)
      .max(DEFAULT_SETTINGS.maxConcurrencyLimit),
    theme: themePreferenceSchema,
    language: languagePreferenceSchema,
    direction: directionPreferenceSchema,
    proxy: proxySettingsSchema
  })
  .strict()

export const videoCodecSchema = z.enum(['copy', 'h264', 'hevc'])

export const audioCodecSchema = z.enum(['copy', 'mp3', 'aac', 'opus', 'flac', 'vorbis'])

export const conversionStartSchema = z
  .object({
    type: z.enum(['convert', 'extractAudio']),
    input: z.string().min(1),
    videoCodec: videoCodecSchema.optional(),
    audioCodec: audioCodecSchema.optional(),
    title: z.string().optional(),
    thumbnail: z.string().optional(),
    duration: z.number().optional()
  })
  .strict()

export const playlistFormatSchema = z.enum(['best', '1080', '720', '480', '360', 'audio'])

export const playlistDownloadSchema = z
  .object({
    url: urlSchema,
    preset: playlistFormatSchema,
    directory: z.string().min(1)
  })
  .strict()

export type InspectUrlPayload = z.infer<typeof inspectUrlSchema>
export type DownloadOptionsPayload = z.infer<typeof downloadOptionsSchema>
export type IdPayload = z.infer<typeof idSchema>
export type PathPayload = z.infer<typeof pathSchema>
export type ConversionStartPayload = z.infer<typeof conversionStartSchema>
export type PlaylistDownloadPayload = z.infer<typeof playlistDownloadSchema>
