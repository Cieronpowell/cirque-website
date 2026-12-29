import { getPayload } from 'payload'

import config from '../payload.config'
import { prepareNightlyEvent } from './nightlyEvent'
import { assertNotProduction } from './sample/data'

// Before connecting, so production is never even opened.
assertNotProduction(process.env)

const payload = await getPayload({ config })
const { removed } = await prepareNightlyEvent(payload)
payload.logger.info(`Nightly test event is ready. Removed ${removed} old test order(s).`)
process.exit(0)
