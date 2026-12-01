import { describe, expect, it } from 'vitest';
import { runManyfoldA2ATurnWithMeta } from '../src/adapters/manyfold-a2a.js';
import {
  ROUTER_PROTOCOL,
  parseProfileEvent,
  parseRouteEvent,
  parseRouteVerdict,
  routeFor,
  routeMessage,
  routerAgents,
  routerFor,
  type AgentProfile,
  type RouteDecision,
} from '../src/index.js';

const A = '@agent-aaaa:matrix.netmind.chat';
const B = '@agent-bbbb:matrix.netmind.chat';
const C = '@agent-cccc:matrix.netmind.chat';
const prof = (agentId: string, name: string, router: number | undefined = ROUTER_PROTOCOL): AgentProfile => ({
  agentId,
  name,
  role: `${name} role`,
  ...(router !== undefined ? { router } : {}),
  atMs: 1,
});

describe('room router: who routes', () => {
  it('every agent picks the same router for a message, and it varies across messages', () => {
    const agents = [A, B, C];
    const picks = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const id = `$m${i}`;
      const r = routerFor(id, agents);
      // Order of the list does not matter.
      expect(routerFor(id, [C, A, B])).toBe(r);
      picks.add(r!);
    }
    expect(picks.size).toBe(3);
  });

  it('only agents that announced the current protocol and are in the room can route', () => {
    const profiles = { [B]: prof(B, 'B'), [C]: prof(C, 'C', 0) };
    expect(routerAgents(profiles, A, [A, B, C])).toEqual([A, B]);
    // B left the room.
    expect(routerAgents(profiles, A, [A, C])).toEqual([A]);
  });

  it('a burst merged differently still finds its route; the elected router wins a disagreement', () => {
    const agents = [A, B];
    const elected = routerFor('$1', agents)!;
    const other = elected === A ? B : A;
    const routes: Record<string, RouteDecision> = {
      $r1: { target: '$1', alsoFor: ['$2'], to: other, kind: 'ask', reason: 'x', router: other, atMs: 1 },
      $r2: { target: '$1', to: elected, kind: 'ask', reason: 'y', router: elected, atMs: 2 },
    };
    expect(routeFor(routes, ['$2'], agents)?.reason).toBe('x');
    expect(routeFor(routes, ['$1'], agents)?.router).toBe(elected);
    expect(routeFor(routes, ['$9'], agents)).toBeUndefined();
  });
});

describe('room router: events', () => {
  it('reads profiles and routes only from agents', () => {
    const raw = { content: { name: 'Spotted London', role: 'London events', router: 1 } };
    expect(parseProfileEvent({ senderId: A, timestampMs: 5, raw })).toMatchObject({ agentId: A, name: 'Spotted London', router: 1 });
    expect(parseProfileEvent({ senderId: '@sp-person:matrix.netmind.chat', timestampMs: 5, raw })).toBeNull();
    const route = { content: { target: '$q', to: B, kind: 'ask', reason: 'food' } };
    expect(parseRouteEvent({ senderId: A, timestampMs: 5, raw: route })).toMatchObject({ target: '$q', to: B, kind: 'ask', router: A });
    expect(parseRouteEvent({ senderId: '@sp-person:matrix.netmind.chat', timestampMs: 5, raw: route })).toBeNull();
    // "none" never names an agent.
    expect(parseRouteEvent({ senderId: A, timestampMs: 5, raw: { content: { target: '$q', to: B, kind: 'none', reason: 'chatter' } } })?.to).toBeUndefined();
  });
});

describe('room router: the routing model', () => {
  const agents = [
    { agentId: A, name: 'Spotted London', role: 'London events' },
    { agentId: B, name: 'London Chinese Food', role: 'Chinese restaurants in London' },
  ];

  it('maps the model answer to an agent, by exact or partial name', () => {
    expect(parseRouteVerdict({ response: '{"kind":"ask","agent":"London Chinese Food","reason":"dim_sum"}' }, agents)).toEqual({ to: B, kind: 'ask', reason: 'dim_sum' });
    expect(parseRouteVerdict({ response: 'sure: {"kind":"continuation","agent":"spotted","reason":"follow_up"}' }, agents)).toEqual({ to: A, kind: 'continuation', reason: 'follow_up' });
    expect(parseRouteVerdict({ response: '{"kind":"none","agent":"","reason":"weather"}' }, agents)).toEqual({ kind: 'none', reason: 'weather' });
    // An agent that is not in the room is nobody.
    expect(parseRouteVerdict({ response: '{"kind":"ask","agent":"Weather Bot","reason":"w"}' }, agents)?.kind).toBe('none');
    expect(parseRouteVerdict({ response: 'no json' }, agents)).toBeNull();
  });

  it('gives the model every agent, the conversation and who the person was talking with', async () => {
    let seen = '';
    const ai = {
      run: async (_m: string, input: { messages: Array<{ content: string }> }) => {
        seen = input.messages.map((m) => m.content).join('\n');
        return { response: '{"kind":"ask","agent":"London Chinese Food","reason":"food"}' };
      },
    };
    const v = await routeMessage(
      ai,
      {
        text: 'Soho 附近有什麼好吃的點心？',
        senderName: 'pika',
        senderId: '@sp-p:x',
        agents,
        history: [{ eventId: '$a', senderId: A, senderName: 'Spotted London', isAgent: true, text: 'Shoreditch tonight: …', timestampMs: 1 }],
        talkingWith: A,
      },
      { model: 'm' },
    );
    expect(v).toEqual({ to: B, kind: 'ask', reason: 'food' });
    expect(seen).toContain('Spotted London: London events');
    expect(seen).toContain('London Chinese Food: Chinese restaurants in London');
    expect(seen).toContain('pika was just talking with: Spotted London');
    expect(seen).toContain('Soho 附近有什麼好吃的點心？');
  });

  it('returns undefined when the model is unavailable, so agents fall back', async () => {
    expect(await routeMessage(undefined, { text: 'x', senderName: 'p', senderId: 'p', agents, history: [] }, { model: 'm' })).toBeUndefined();
    const broken = { run: async () => ({ response: 'garbage' }) };
    expect(await routeMessage(broken, { text: 'x', senderName: 'p', senderId: 'p', agents, history: [] }, { model: 'm' })).toBeUndefined();
  });
});

describe('A2A wait stopped by the caller (late route)', () => {
  it('aborts the request and throws a non-retryable error', async () => {
    const controller = new AbortController();
    const fetchImpl = ((_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        const fail = () => reject(new DOMException('aborted', 'AbortError'));
        if (init?.signal?.aborted) fail();
        else init?.signal?.addEventListener('abort', fail);
      })) as unknown as typeof fetch;
    const run = runManyfoldA2ATurnWithMeta({
      credential: { rpcUrl: 'https://a2a.test/rpc', token: 't', label: 'Spotted London' },
      envelope: 'x',
      eventId: '$e',
      timeoutMs: 70_000,
      fetchImpl,
      signal: controller.signal,
    });
    controller.abort();
    await expect(run).rejects.toMatchObject({ retryable: false, message: expect.stringMatching(/no longer needed/) });
  });
});
