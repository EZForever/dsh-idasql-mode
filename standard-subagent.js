/**
 * Optional Standard -> IDASQL delegation bridge.
 *
 * A Loader patch replaces a shipped preset declaration's whole `config`, so
 * adding `allowedAgentPresets` to Standard by patching `preset-standard` means
 * copying the complete Standard plugin list. That copy goes stale whenever
 * DSH renames or adds a row (the old copy named the removed dsh-tool-office).
 *
 * This Host plugin avoids the copy. For each agent currently composed under
 * the `standard` preset it mounts the official `@deepseek-ai/dsh-tool-subagent`
 * plugin on that agent's own context, configured exactly like Standard's spawn
 * tool plus `allowedAgentPresets: ['idasql']`. The nearer agent-scope
 * registration shadows Standard's inherited `subagent` tool; the preset's
 * declaration and every other row stay untouched. A preset switch or agent
 * disposal removes the shadow.
 *
 * Insert it from the profile's cordis.patch.yml through
 * `profile-patches/allowed-agent-presets.yml`.
 */
import * as toolSubagent from '@deepseek-ai/dsh-tool-subagent'

export const name = 'idasql-standard-subagent'
export const inject = ['agents', 'agentPresets', 'tools', 'subagents', 'systemPrompt']

const ROOT_PRESET = 'standard'

/** Mirrors the shipped Standard `tool-subagent` row, plus the IDASQL choice. */
const SUBAGENT_CONFIG = {
  provider: 'spawn',
  toolName: 'subagent',
  modelSelection: true,
  modelDiscovery: true,
  allowedAgentPresets: ['idasql'],
}

export function apply(ctx) {
  /** @type {Map<object, import('@deepseek-ai/cordis').Fiber>} */
  const installed = new Map()
  /** @type {Map<object, Promise<void>>} */
  const queues = new Map()

  const shouldShadow = (agent) => ctx.agentPresets.composedPreset?.(agent.ctx) === ROOT_PRESET

  const reconcile = async (agent) => {
    const shadowed = installed.get(agent)
    if (shouldShadow(agent)) {
      if (shadowed !== undefined) return
      const fiber = agent.ctx.plugin(toolSubagent, SUBAGENT_CONFIG)
      installed.set(agent, fiber)
      try {
        await fiber
      } catch (error) {
        installed.delete(agent)
        await fiber.dispose().catch(() => {})
        ctx.logger.warn(error)
      }
      return
    }
    if (shadowed === undefined) return
    installed.delete(agent)
    await shadowed.dispose()
  }

  /** Serialize state changes per agent; the latest queued check reads live state. */
  const schedule = (agent) => {
    const next = (queues.get(agent) ?? Promise.resolve())
      .then(() => reconcile(agent))
      .catch((error) => { ctx.logger.warn(error) })
    queues.set(agent, next)
    next.finally(() => {
      if (queues.get(agent) === next) queues.delete(agent)
    })
    return next
  }

  ctx.on('agent/created', async ({ agent }) => { await schedule(agent) })
  ctx.on('agent-preset/selected', (sessionId) => {
    const agent = ctx.agents.get(sessionId)
    if (agent !== undefined) void schedule(agent)
  })
  ctx.on('agent/disposed', ({ agent }) => {
    const fiber = installed.get(agent)
    if (fiber !== undefined) {
      installed.delete(agent)
      void fiber.dispose().catch((error) => { ctx.logger.warn(error) })
    }
    queues.delete(agent)
  })
  ctx.effect(() => async () => {
    const fibers = [...installed.values()]
    installed.clear()
    queues.clear()
    await Promise.allSettled(fibers.map(fiber => fiber.dispose()))
  })

  return Promise.all(ctx.agents.list().map(schedule)).then(() => undefined)
}
