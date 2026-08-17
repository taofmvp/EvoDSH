import type {
  ToolExecutionInput,
  ToolExecutionResult,
  ToolRunContext,
  ToolRuntime,
} from '@deepseek-ai/dsh-tools'

export interface NestedToolRequest {
  readonly callId: ToolExecutionInput['callId']
  readonly name: string
  readonly arguments: unknown
  readonly signal?: AbortSignal
}

// Dispatch one composite step through the public DSH ToolRuntime contract.
// Receiving only `execute` prevents this adapter from using primitive
// implementations or the internal scheduler.
export async function dispatchNestedTool(
  tools: Pick<ToolRuntime, 'execute'>,
  outer: ToolRunContext,
  request: NestedToolRequest,
): Promise<ToolExecutionResult> {
  const result = await tools.execute({
    callId: request.callId,
    rootCallId: outer.rootCallId,
    name: request.name,
    arguments: request.arguments,
    ...(outer.agent === undefined ? {} : { agent: outer.agent }),
    parent: outer.token,
    signal: request.signal ?? outer.signal,
  })

  for (const context of result.additionalContexts ?? []) {
    outer.deferContext(context)
  }
  if (!result.isError && result.concludesTurn) {
    outer.concludeTurn()
  }

  return result
}
