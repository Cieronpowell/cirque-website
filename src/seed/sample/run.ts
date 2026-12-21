import { getPayload } from 'payload'

import config from '../../payload.config'
import { assertNotProduction } from './data'
import { removeSampleData, seedSampleData } from './index'

// Before connecting, so production is never even opened.
assertNotProduction(process.env)

const args = process.argv.slice(2)
const payload = await getPayload({ config })
if (args.includes('--remove') || args.includes('--reset')) await removeSampleData(payload)
if (!args.includes('--remove')) await seedSampleData(payload)
process.exit(0)
