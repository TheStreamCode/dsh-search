/** Minimal raw ToolDefinition wrapper for plain-text results. */

import { wellFormed } from '../text.js'

/**
 * Wrap a text-producing function as a native DSH tool definition.
 * @param {object} definition - name, description, parameters, run(args, exec), plus optional host/timeoutMs.
 * @returns {object} Raw ToolDefinition accepted by ctx.tools.register().
 */
export function textTool(definition) {
  const { run, ...rest } = definition
  return {
    ...rest,
    output: {
      schema: {},
      render(_args, value) {
        const text = value && typeof value.text === 'string' ? value.text : JSON.stringify(value)
        return [{ type: 'text', text: wellFormed(text) }]
      },
    },
    async execute(args, exec) {
      const input = args && typeof args === 'object' ? args : {}
      const text = await run(input, exec)
      return { text: wellFormed(typeof text === 'string' ? text : String(text)) }
    },
  }
}
