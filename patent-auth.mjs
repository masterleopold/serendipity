import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

function sibling(path) {
  try {
    return parseEnv(
      readFileSync(new URL('../parallax/' + path, import.meta.url), 'utf8'),
    )
  } catch {
    return {}
  }
}

// Keep pairs from the same source. Never merge a sibling's environment into the process.
export function patentAuth(provider, env, read = sibling) {
  const files =
    provider === 'JPO'
      ? ['data-pipeline/.env', 'prototype/.env']
      : ['web/.env.local']
  const aliases = {
    JPO: [
      ['JPO_USERNAME', 'JPO_PASSWORD'],
      ['JPO_IPDATA_ID', 'JPO_IPDATA_PASSWORD'],
    ],
    EPO: [
      ['EPO_KEY', 'EPO_SECRET'],
      ['EPO_CONSUMER_KEY', 'EPO_CONSUMER_SECRET'],
      ['EPO_OPS_CONSUMER_KEY', 'EPO_OPS_CONSUMER_SECRET'],
    ],
    USPTO: [['USPTO_API_KEY']],
  }[provider]
  if (!aliases) return {}
  if (provider === 'JPO' && env.JPO_ACCESS_TOKEN)
    return { JPO_ACCESS_TOKEN: env.JPO_ACCESS_TOKEN }
  for (const path of [null, ...files]) {
    const source = path ? read(path) : env
    const pairs = path && provider === 'JPO' ? [...aliases].reverse() : aliases
    const match = pairs.find((keys) => keys.every((key) => source[key]?.trim()))
    if (match)
      return Object.fromEntries(
        aliases[0].map((key, i) => [key, source[match[i]]]),
      )
    if (
      !path &&
      ((read === sibling && env !== process.env) ||
        env.SERENDIPITY_PARALLAX_AUTH === 'off' ||
        aliases.flat().some((key) => source[key]))
    )
      break
  }
  return {}
}
