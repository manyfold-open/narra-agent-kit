export type LangCode = 'zh-Hant' | 'zh-Hans' | 'en';
export type ChatType = 'dm' | 'group';
export type EventKind = 'text' | 'notice' | 'image' | 'reaction' | 'edit' | 'redaction' | 'voice' | 'compound'
/** A kit agent's hidden `ai.narra.profile` announcement (v2 routing). */
 | 'profile'
/** A kit agent's hidden `ai.narra.route` decision for one message (v2 routing). */
 | 'route' | 'other';
export interface AgentCapabilities {
    supportsVoice?: boolean;
    supportsImages?: boolean;
    supportsProactiveDm?: boolean;
}
export interface AgentSpec {
    id: string;
    matrixId?: string;
    name: string;
    aliases?: string[];
    domainDescription: string;
    domainKeywords?: Array<string | RegExp>;
    antiKeywords?: Array<string | RegExp>;
    silenceThreshold?: number;
    sessionWindowMs?: number;
    staleGroupMs?: number;
    politeYieldDelayMs?: number;
    cooldownMs?: number;
    capabilities?: AgentCapabilities;
    /** Opt in when this agent owns a distinct request within an unmentioned group message. */
    matchesIndependentGroupRequest?: (text: string, context: RoomContext) => boolean;
}
export interface PeerAgentInfo {
    matrixId: string;
    displayName?: string;
    aliases?: string[];
    roleHint?: string;
}
export interface VoiceMeta {
    rtcSessionId?: string;
    turnId?: string;
    transcript?: string;
}
export interface InboundEvent {
    roomId: string;
    roomName?: string;
    chatType: ChatType;
    eventId: string;
    senderId: string;
    senderName?: string;
    type: string;
    kind: EventKind;
    msgtype?: string;
    text: string;
    timestampMs: number;
    timeIso: string;
    mentions: string[];
    replyToEventId?: string;
    /** Kit agents' replies name the message they answer (`ai.narra.answers`), quoted or not. */
    answersEventId?: string;
    /** Kit agents' scheduled digests (`ai.narra.broadcast`): never an answer to anyone. */
    isBroadcast?: boolean;
    replacesEventId?: string;
    redactsEventId?: string;
    reactionKey?: string;
    /** A kit agent's 👀 claim carries how strongly it fits the message (`ai.narra.claim.priority_milli` / 1000). */
    claimPriority?: number;
    /** Reason given on a redaction (kit agents mark claims they only release to retry). */
    redactionReason?: string;
    isVoice?: boolean;
    voiceMeta?: VoiceMeta;
    mediaUrl?: string;
    coalescedEventIds?: string[];
    raw?: Record<string, unknown>;
}
export interface RoomMemberInfo {
    matrixId: string;
    displayName?: string;
    isAgent: boolean;
}
export interface HistoryTurn {
    eventId: string;
    senderId: string;
    senderName?: string;
    isAgent: boolean;
    isSelf?: boolean;
    text: string;
    timestampMs: number;
    replyToEventId?: string;
    answersEventId?: string;
    isBroadcast?: boolean;
    /** This agent's own 👀 on the message it answered (removed with the answer if the message is taken back). */
    ownEyesEventId?: string;
}
export interface ReplyTargetContext {
    eventId: string;
    senderId: string;
    senderName?: string;
    isSelf: boolean;
    isAgent: boolean;
    text: string;
}
export interface ActiveSessionInfo {
    active: boolean;
    lastAgentReplyAtMs?: number;
    lastUserTurnAtMs?: number;
    expiresAtMs?: number;
}
export interface RoomContext {
    roomId: string;
    roomName?: string;
    chatType: ChatType;
    members: RoomMemberInfo[];
    peers?: PeerAgentInfo[];
    recentHistory: HistoryTurn[];
    replyToTarget?: ReplyTargetContext;
    consecutiveAgentMessages?: number;
    roomLanguageHint?: LangCode;
    userLanguageHint?: LangCode;
    roomMuted?: boolean;
    roomThreshold?: number;
    activeSession?: ActiveSessionInfo;
    lastUnmentionedReplyAtMs?: number;
    subsequentEvents?: Array<{
        eventId: string;
        senderId: string;
        kind?: string;
        answersEventId?: string;
        isBroadcast?: boolean;
    }>;
    latestEventId?: string;
    latestHumanEventId?: string;
}
export interface TriageDecision {
    shouldReply: boolean;
    tier: 0 | 1;
    reason: string;
    confidence: number;
    detectedLang: LangCode;
    shouldQuote: boolean;
    directRoute?: boolean;
    independentGroupReply?: boolean;
    yieldDelayMs?: number;
    triageSource?: 'heuristic' | 'model' | 'fast_path';
    /** Set by an ask-aware triage model: the message is a real question/request to the group,
     *  whoever ends up answering it. Lets agents make sure such a message never goes unanswered. */
    isAsk?: boolean;
    /** BCP-47 code of the message when it is neither Chinese nor English (e.g. `ja`, `es`, `de`):
     *  zh/en templates can't answer it, so the reply goes through A2A in that language. */
    replyLang?: string;
}
export type MemoryScope = 'user' | 'room';
export type MemoryKind = 'preference' | 'correction' | 'fact' | 'language' | 'feedback';
export interface MemoryEntry {
    id: string;
    scope: MemoryScope;
    agentId: string;
    userId?: string;
    roomId?: string;
    originChatType?: ChatType;
    kind: MemoryKind;
    key: string;
    value: string;
    confidence?: number;
    createdAt: string;
    updatedAt: string;
}
export interface AgentUpdateItem {
    updateKey: string;
    roomId: string;
    chatType?: ChatType;
    title?: string;
    text: string;
    lang?: LangCode;
    priority?: 'normal' | 'high';
    createdAt?: string;
    metadata?: Record<string, unknown>;
    /**
     * Keys of the things this update lists (e.g. pop-up ids). Each is remembered per room once sent,
     * so a later digest skips what the room already saw, and skips the room if nothing is new.
     */
    itemKeys?: string[];
    /**
     * Renders the text in the room's language (from its recent human messages) for the items the room
     * has not seen yet (all `itemKeys`, minus sent ones). Without it, `text` is posted as is.
     */
    render?: (lang: LangCode, freshItemKeys: string[]) => string;
}
export interface TriageModel {
    name?: string;
    /** Returns `ask` (question vs statement/chatter): routing also consults it inside an active session. */
    askAware?: boolean;
    score(input: {
        event: InboundEvent;
        context: RoomContext;
        spec: AgentSpec;
        detectedLang: LangCode;
    }): Promise<{
        score: number;
        reason?: string;
        ask?: boolean;
        lang?: string;
    }>;
}
export interface FastPathModel {
    name?: string;
    tryRespond(input: {
        envelope: string;
        event: InboundEvent;
        context: RoomContext;
        decision: TriageDecision;
        signal?: AbortSignal;
    }): Promise<{
        handled: boolean;
        text?: string;
    } | null>;
}
export interface KeyValueStore {
    get<T>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
    delete(key: string): Promise<boolean>;
    list<T>(options: {
        prefix: string;
        limit?: number;
    }): Promise<Map<string, T>>;
}
//# sourceMappingURL=types.d.ts.map