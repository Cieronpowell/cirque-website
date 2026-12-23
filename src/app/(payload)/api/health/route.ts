import config from '@payload-config'
import { getPayload } from 'payload'

import { healthCheck } from '@/lib/health'

export const dynamic = 'force-dynamic'

// Next answers HEAD, which some monitors send, with this too.
export const GET = () => healthCheck(async () => getPayload({ config: await config }))
