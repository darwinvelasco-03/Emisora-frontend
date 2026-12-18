/**
 * Validación del contrato, compartida entre front y backend.
 *
 * La allowlist del editor no es una lista de "campos permitidos" escrita a mano
 * en cada lado: es la forma de estos esquemas. Zod elimina por defecto las
 * claves desconocidas, de modo que un `PUT /stations/:slug` con `ownerId` o
 * `streamUrl` simplemente las descarta, igual que hacía el mock.
 */
import { z } from 'zod'
import { FONT_KEYS, type FontKey, type SectionType } from '../types/radio'
import { SECTION_TYPES } from '../seed-data'

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/
const SAFE_URL = /^(https?:\/\/|data:image\/|\/)/i

const fontKeySchema = z.enum(FONT_KEYS as [FontKey, ...FontKey[]], {
  message: 'No es una tipografía disponible.',
})

const hexColorSchema = z
  .string()
  .trim()
  .regex(HEX_COLOR, 'Debe ser un color hexadecimal #rrggbb.')
  .transform((value) => value.toLowerCase())

const imageUrlSchema = z
  .string()
  .trim()
  .refine((value) => value === '' || SAFE_URL.test(value), {
    message: 'Debe comenzar con http(s)://, data:image/ o /.',
  })
  .transform((value) => (value === '' ? null : value))
  .nullable()

/** Cuerpo de POST /auth/login. */
export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Debes indicar correo.').email('El correo no es válido.'),
  password: z.string().min(1, 'Debes indicar contraseña.'),
})
export type LoginInput = z.infer<typeof loginSchema>

/**
 * Parche del tema. Todos los campos son opcionales: el servidor fusiona con
 * el tema persistido. Las claves desconocidas se eliminan (allowlist).
 */
export const themeConfigPatchSchema = z.object({
  primary: hexColorSchema.optional(),
  secondary: hexColorSchema.optional(),
  accent: hexColorSchema.optional(),
  background: hexColorSchema.optional(),
  surface: hexColorSchema.optional(),
  text: hexColorSchema.optional(),
  muted: hexColorSchema.optional(),
  headingFont: fontKeySchema.optional(),
  bodyFont: fontKeySchema.optional(),
  radius: z.number().finite().min(0, 'El radio mínimo es 0.').max(32, 'El radio máximo es 32.').optional(),
  brandName: z.string().trim().min(1, 'El nombre de marca no puede estar vacío.').max(40, 'Máximo 40 caracteres.').optional(),
  logoUrl: imageUrlSchema.optional(),
  heroImageUrl: imageUrlSchema.optional(),
  heroOverlay: z.number().finite().min(0).max(1, 'El oscurecimiento máximo es 1.').optional(),
})
export type ThemeConfigPatch = z.infer<typeof themeConfigPatchSchema>

/** Las 4 secciones deben estar presentes, sin duplicados. */
export const sectionsSchema = z
  .array(
    z.object({
      id: z.enum(SECTION_TYPES as [SectionType, ...SectionType[]], { message: 'Sección desconocida.' }),
      visible: z.boolean(),
    }),
  )
  .superRefine((sections, ctx) => {
    const seen = new Set<SectionType>()
    for (const section of sections) {
      if (seen.has(section.id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `La sección "${section.id}" está duplicada.` })
      }
      seen.add(section.id)
    }
    for (const type of SECTION_TYPES) {
      if (!seen.has(type)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Falta la sección obligatoria "${type}".` })
      }
    }
  })
export type SectionsInput = z.infer<typeof sectionsSchema>

/**
 * Cuerpo de PUT /stations/:slug. Solo `themeConfig` y `sections` sobreviven;
 * cualquier otro campo del JSON se descarta antes de tocar la base de datos.
 */
export const stationUpdateSchema = z.object({
  themeConfig: themeConfigPatchSchema.optional(),
  sections: sectionsSchema.optional(),
})
export type StationUpdateInput = z.infer<typeof stationUpdateSchema>

/** Convierte los issues de Zod al array de `details` que ya espera el front. */
export function formatZodIssues(error: z.ZodError): Array<{ path: string; message: string }> {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.join('.') : '(raíz)',
    message: issue.message,
  }))
}
