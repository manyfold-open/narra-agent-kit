import type { HistoryTurn, InboundEvent } from '../types.js';
/** Hidden room event an agent posts once per room to say what it is for (and that it can route). */
export declare const PROFILE_EVENT_TYPE = "ai.narra.profile";
/** Hidden room event the router posts with its decision for one message. */
export declare const ROUTE_EVENT_TYPE = "ai.narra.route";
/** Version of the routing protocol; agents only elect routers that speak the same one. */
export declare const ROUTER_PROTOCOL = 1;
/** How long a follower waits for the router's decision before falling back to its own gate. */
export declare const ROUTE_WAIT_MS = 10000;
/** How often a follower looks again while it waits. */
export declare const ROUTE_RECHECK_MS = 400;
/** Routes older than this are dropped from room state. */
export declare const ROUTE_TTL_MS: number;
export interface AgentProfile {
    agentId: string;
    name: string;
    /** One or two sentences: what the agent is for. */
    role: string;
    /** Routing protocol version it speaks (absent = cannot route). */
    router?: number;
    atMs: number;
}
/** What the message is, as the router sees it. */
export type RouteKind = 
/** A question or need that the chosen agent should answer. */
'ask'
/** Continues the chosen agent's conversation (a follow-up, an answer to its question). */
 | 'continuation'
/** Thanks / ok / praise to the chosen agent: an emoji at most. */
 | 'ack'
/** People chatting, or a need no agent here is for: nobody answers. */
 | 'none';
export interface RouteDecision {
    /** The message the route is for (the first event of a burst). */
    target: string;
    /** Other event ids in the same burst, so agents that merged the burst differently still match. */
    alsoFor?: string[];
    /** The agent that should act, or undefined for nobody. */
    to?: string;
    kind: RouteKind;
    reason: string;
    /** The agent that routed it. */
    router: string;
    atMs: number;
}
/**
 * The agents that can route in this room: those that announced the current protocol, plus this
 * agent. Sorted by id so every agent lists them the same way.
 */
export declare function routerAgents(profiles: Record<string, AgentProfile>, selfId: string | undefined, memberIds?: Iterable<string>): string[];
/** The router for a message: the same agent for every agent that knows the same profiles. */
export declare function routerFor(eventId: string, agents: readonly string[]): string | undefined;
/** The route for any event of a burst, if one was posted. When two routers disagree, the elected one wins. */
export declare function routeFor(routes: Record<string, RouteDecision> | undefined, eventIds: readonly string[], agents: readonly string[]): RouteDecision | undefined;
export declare function pruneRoutes(routes: Record<string, RouteDecision>, nowMs: number): Record<string, RouteDecision>;
/** Reads an `ai.narra.profile` event. */
export declare function parseProfileEvent(ev: Pick<InboundEvent, 'senderId' | 'timestampMs' | 'raw'>): AgentProfile | null;
/** Reads an `ai.narra.route` event. Only agents route. */
export declare function parseRouteEvent(ev: Pick<InboundEvent, 'senderId' | 'timestampMs' | 'raw'>): RouteDecision | null;
export declare function routeEventContent(route: Omit<RouteDecision, 'router' | 'atMs'>): Record<string, unknown>;
export declare function profileEventContent(name: string, role: string): Record<string, unknown>;
export interface RouteRequest {
    /** The newest message (mentions of agents already stripped). */
    text: string;
    senderName: string;
    senderId: string;
    /** Every agent in the room that could answer, with what it is for. */
    agents: Array<{
        agentId: string;
        name: string;
        role: string;
    }>;
    /** Recent room history, oldest first (the newest message excluded). */
    history: HistoryTurn[];
    /** The agent this person was just talking with, if any (room state, not a guess). */
    talkingWith?: string;
    /** An agent's question still waiting for an answer, if any. */
    openQuestionFrom?: string;
}
export interface RouteVerdict {
    to?: string;
    kind: RouteKind;
    reason: string;
}
export declare function parseRouteVerdict(raw: unknown, agents: RouteRequest['agents']): RouteVerdict | null;
/** Asks the routing model. Undefined when it is unavailable, so agents fall back to their own gate. */
export declare function routeMessage(ai: unknown, req: RouteRequest, options: {
    model: string;
    timeoutMs?: number;
}): Promise<RouteVerdict | undefined>;
//# sourceMappingURL=room-router.d.ts.map