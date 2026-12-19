#!/usr/bin/env node
// Prints the deploy target for GITHUB_REF_NAME as KEY=value lines for $GITHUB_ENV.
import { deployTarget } from './config.mjs'

const target = deployTarget(process.env.GITHUB_REF_NAME)
if (!target) {
  console.error(`Branch ${process.env.GITHUB_REF_NAME} does not deploy. Only develop and master do.`)
  process.exit(1)
}
console.log(`CLOUDFLARE_ENV=${target.env}`)
console.log(`SITE=${target.site}`)
console.log(`SECRET_SUFFIX=${target.suffix}`)
