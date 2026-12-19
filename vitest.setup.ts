// Load .env files
import 'dotenv/config'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// `server-only` throws outside a React Server environment.
vi.mock('server-only', () => ({}))

afterEach(() => cleanup())
