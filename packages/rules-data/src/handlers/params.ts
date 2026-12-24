// Building blocks for the params of handlers.
import { ABILITIES, DurationSchema, ExprSchema } from '@fukuro/rules'
import { z } from 'zod'

/** A number, or a value such as "1 + floor(level / 2)". Read it with ctx.value(). */
export const Amount = ExprSchema
export const FeatureId = z.string().regex(/^feature\./)
export const Lasting = DurationSchema
export const ActionId = z.string().regex(/^action\./)
export const AbilityName = z.enum(ABILITIES)
