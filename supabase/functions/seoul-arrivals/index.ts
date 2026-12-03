import { createArrivalHandler } from './handler.ts'

Deno.serve(createArrivalHandler({
  key: Deno.env.get('SEOUL_SUBWAY_API_KEY')?.trim() ?? '',
  origins: (Deno.env.get('SEOUL_ALLOWED_ORIGINS') ?? '').split(',').map(value => value.trim()).filter(Boolean),
}))
