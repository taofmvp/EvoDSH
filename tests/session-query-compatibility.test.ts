import { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import SessionStore, { SessionId } from '@deepseek-ai/dsh-session'
import SessionQueryEngine, {
  type SessionEventSearchPage,
  type SessionEventSearchRequest,
  type SessionSearchExecContext,
  type SessionSearchHit,
  type SessionSearchPage,
  type SessionSearchRequest,
} from '@deepseek-ai/dsh-session-query'
import { describe, expect, it } from 'vitest'

class G1SessionQueryProvider extends SessionQueryEngine {
  override searchSessions(
    _request: SessionSearchRequest,
    _exec?: SessionSearchExecContext,
  ): Promise<SessionSearchPage<SessionSearchHit>> {
    return Promise.resolve({ items: [] })
  }

  override async searchEvents(
    request: SessionEventSearchRequest,
    _exec?: SessionSearchExecContext,
  ): Promise<SessionEventSearchPage> {
    return {
      session: (await this.readSurface(request.sessionId)).session,
      items: [],
    }
  }
}

describe('DSH session-query compatibility', () => {
  it('requires a mounted provider, reads a detached live log, and disposes cleanly', async () => {
    const ctx = new Context()
    await ctx.plugin(SessionStore)
    expect(ctx.sessionQuery).toBeUndefined()

    const queryFiber = await ctx.plugin(G1SessionQueryProvider)
    const sessionId = SessionId('evodsh-g1-session')
    const session = ctx.sessions.create(sessionId)
    session.append('user/message', createUserMessage({
      content: [{ type: 'text', text: 'G1 session query' }],
      source: { kind: 'user' },
    }), { surfaceOp: 'append' })

    const first = await ctx.sessionQuery.readSession(sessionId)
    const second = await ctx.sessionQuery.readSession(sessionId)

    expect(first.session.id).toBe(sessionId)
    expect(first.events).toHaveLength(1)
    expect(first.events[0]).toMatchObject({
      type: 'user/message',
      seq: 0,
      data: {
        content: [{ type: 'text', text: 'G1 session query' }],
      },
    })
    expect(first).not.toBe(second)
    expect(first.events).not.toBe(second.events)

    await queryFiber.dispose()
    expect(ctx.sessionQuery).toBeUndefined()
  })
})
