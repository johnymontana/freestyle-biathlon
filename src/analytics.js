// Vercel Web Analytics (ADR 0067): one cookieless page view per visit, and no custom events. Only a build
// on Vercel has this module (__ANALYTICS__ in vite.config.js), and the title loads it once it is at rest.
import { inject } from '@vercel/analytics'

// Adds the script that Vercel serves at /_vercel/insights/. If it is blocked or missing, the package
// logs a line to the console. "production" keeps it from ever asking a CDN for the debug script.
export const countVisit = () => inject({ mode: 'production' })
