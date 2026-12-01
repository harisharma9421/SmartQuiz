import {
  usernameSchema,
  type UsernameAvailabilityDto,
} from '../../shared/index.js';
import type { AuthRepository } from '../auth/auth.repository.js';

interface TrieNode {
  children: Map<string, TrieNode>;
  isTerminal: boolean;
  subtreeCount: number;
}

function createTrieNode(): TrieNode {
  return {
    children: new Map(),
    isTerminal: false,
    subtreeCount: 0,
  };
}

/**
 * In-memory Prefix Trie + HashSet index for fast username lookups:
 * - HashSet provides O(1) exact collision detection.
 * - Prefix Trie provides O(L) prefix density counting and lexicographic traversal
 *   (where L <= 32 is the username length) without scanning all stored usernames.
 */
export class UsernameTrieIndex {
  private readonly root: TrieNode = createTrieNode();
  private readonly exactSet = new Set<string>();

  get size(): number {
    return this.exactSet.size;
  }

  has(username: string): boolean {
    return this.exactSet.has(username.trim().toLowerCase());
  }

  insert(rawUsername: string): boolean {
    const username = rawUsername.trim().toLowerCase();
    if (!username || this.exactSet.has(username)) return false;

    this.exactSet.add(username);
    let node = this.root;
    node.subtreeCount += 1;
    for (const ch of username) {
      let next = node.children.get(ch);
      if (!next) {
        next = createTrieNode();
        node.children.set(ch, next);
      }
      next.subtreeCount += 1;
      node = next;
    }
    node.isTerminal = true;
    return true;
  }

  remove(rawUsername: string): boolean {
    const username = rawUsername.trim().toLowerCase();
    if (!username || !this.exactSet.has(username)) return false;

    this.exactSet.delete(username);
    const stack: Array<{ parent: TrieNode; char: string; node: TrieNode }> = [];
    let node = this.root;
    node.subtreeCount = Math.max(0, node.subtreeCount - 1);

    for (const ch of username) {
      const next = node.children.get(ch);
      if (!next) return false;
      next.subtreeCount = Math.max(0, next.subtreeCount - 1);
      stack.push({ parent: node, char: ch, node: next });
      node = next;
    }
    node.isTerminal = false;

    for (let i = stack.length - 1; i >= 0; i--) {
      const frame = stack[i]!;
      if (!frame.node.isTerminal && frame.node.subtreeCount === 0) {
        frame.parent.children.delete(frame.char);
      } else {
        break;
      }
    }
    return true;
  }

  replaceAll(usernames: Iterable<string>): void {
    this.root.children.clear();
    this.root.subtreeCount = 0;
    this.root.isTerminal = false;
    this.exactSet.clear();
    for (const u of usernames) {
      this.insert(u);
    }
  }

  countWithPrefix(rawPrefix: string): number {
    const prefix = rawPrefix.trim().toLowerCase();
    let node: TrieNode | undefined = this.root;
    for (const ch of prefix) {
      node = node.children.get(ch);
      if (!node) return 0;
    }
    return node.subtreeCount;
  }

  findByPrefix(rawPrefix: string, limit = 10): string[] {
    const prefix = rawPrefix.trim().toLowerCase();
    let node: TrieNode | undefined = this.root;
    for (const ch of prefix) {
      node = node.children.get(ch);
      if (!node) return [];
    }

    const results: string[] = [];
    const dfs = (curr: TrieNode, currentWord: string) => {
      if (results.length >= limit) return;
      if (curr.isTerminal) results.push(currentWord);
      const sortedChars = [...curr.children.keys()].sort();
      for (const ch of sortedChars) {
        if (results.length >= limit) break;
        dfs(curr.children.get(ch)!, currentWord + ch);
      }
    };

    dfs(node, prefix);
    return results;
  }
}

function sanitizeUsernameSegment(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function clampCandidate(base: string, suffix = ''): string | null {
  const cleanSuffix = suffix ? sanitizeUsernameSegment(suffix) : '';
  const maxBaseLen = Math.max(3, 32 - cleanSuffix.length);
  let stem = sanitizeUsernameSegment(base).slice(0, maxBaseLen).replace(/_+$/g, '');
  if (!stem) stem = 'scholar';
  while (stem.length + cleanSuffix.length < 3) {
    stem = `${stem}_qp`;
  }
  const combined = `${stem}${cleanSuffix}`.slice(0, 32);
  return usernameSchema.safeParse(combined).success ? combined : null;
}

export function buildCandidateUsernames(params: {
  requested: string;
  fullName?: string;
  country?: string;
  trie: UsernameTrieIndex;
  excludeUsername?: string;
  batchSize?: number;
}): string[] {
  const { requested, fullName, country, trie, excludeUsername, batchSize = 18 } = params;
  const rawList: Array<string | null> = [];
  const baseReq = sanitizeUsernameSegment(requested) || 'scholar';

  // 1. Personalized name-derived variations
  if (fullName) {
    const parts = fullName
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .map((p) => sanitizeUsernameSegment(p))
      .filter(Boolean);

    if (parts.length >= 2) {
      const first = parts[0]!;
      const last = parts[parts.length - 1]!;
      rawList.push(
        clampCandidate(`${first}_${last}`),
        clampCandidate(`${first}${last}`),
        clampCandidate(`${first[0]}_${last}`),
        clampCandidate(`${first}_${last[0]}`),
        clampCandidate(`${last}_${first}`),
      );
    } else if (parts.length === 1 && parts[0]) {
      rawList.push(clampCandidate(parts[0]));
    }
  }

  // 2. Country-tagged variation when available
  if (country) {
    const countryCode = country.toLowerCase().replace(/[^a-z]/g, '').slice(0, 2);
    if (countryCode.length === 2) {
      rawList.push(clampCandidate(baseReq, `_${countryCode}`));
    }
  }

  // 3. Clean domain & semantic suffixes
  for (const tag of ['_dev', '_iq', '_pro', '_hub', '_01', '_07', '_24', '_99', '_2026']) {
    rawList.push(clampCandidate(baseReq, tag));
  }

  // 4. Trie-informed offset numbering so busy prefixes jump directly past occupied counts
  const occupiedWithPrefix = trie.countWithPrefix(`${baseReq}_`);
  const startOffset = Math.max(1, occupiedWithPrefix + 1);
  for (let i = startOffset; i < startOffset + 12; i++) {
    rawList.push(clampCandidate(baseReq, `_${i}`));
  }
  for (let i = 1; i <= 8; i++) {
    rawList.push(clampCandidate(baseReq, `${i}`));
  }

  const seen = new Set<string>();
  const excluded = excludeUsername?.trim().toLowerCase();
  const normalizedRequested = requested.trim().toLowerCase();
  const filtered: string[] = [];

  for (const cand of rawList) {
    if (!cand || seen.has(cand) || cand === normalizedRequested || cand === excluded) continue;
    seen.add(cand);
    // O(1) in-memory collision filter before hitting PostgreSQL
    if (!trie.has(cand)) {
      filtered.push(cand);
      if (filtered.length >= batchSize) break;
    }
  }

  return filtered;
}

/**
 * Coordinates O(L) Prefix Trie filtering + single-round-trip PostgreSQL B-Tree batch lookups.
 */
export class UsernameRecommendationEngine {
  private readonly trie = new UsernameTrieIndex();
  private hydrationPromise: Promise<void> | null = null;
  private hydrated = false;

  constructor(private readonly repo: AuthRepository) {}

  async ensureHydrated(): Promise<void> {
    if (this.hydrated) return;
    if (!this.hydrationPromise) {
      this.hydrationPromise = this.repo
        .listUsernames()
        .then((usernames) => {
          this.trie.replaceAll(usernames);
          this.hydrated = true;
        })
        .catch((err) => {
          this.hydrationPromise = null;
          throw err;
        });
    }
    await this.hydrationPromise;
  }

  onUsernameCreated(username: string): void {
    this.trie.insert(username);
  }

  onUsernameChanged(oldUsername: string | null, newUsername: string): void {
    if (oldUsername && oldUsername !== newUsername) {
      this.trie.remove(oldUsername);
    }
    this.trie.insert(newUsername);
  }

  searchExistingByPrefix(prefix: string, limit = 10): string[] {
    return this.trie.findByPrefix(prefix, limit);
  }

  async checkAvailability(params: {
    requestedUsername: string;
    currentUsername?: string;
    fullName?: string;
    country?: string;
    suggestionLimit?: number;
  }): Promise<UsernameAvailabilityDto> {
    await this.ensureHydrated();

    const normalized = params.requestedUsername.trim().toLowerCase();
    const current = params.currentUsername?.trim().toLowerCase();
    const suggestionLimit = params.suggestionLimit ?? 5;
    const parsed = usernameSchema.safeParse(normalized);

    if (!parsed.success) {
      const suggestions = await this.generateVerifiedSuggestions({
        requested: normalized || params.fullName || 'scholar',
        fullName: params.fullName,
        country: params.country,
        excludeUsername: current,
        limit: suggestionLimit,
      });

      return {
        requested: params.requestedUsername,
        normalized,
        valid: false,
        available: false,
        isCurrent: false,
        reason: parsed.error.issues[0]?.message ?? 'Invalid username format',
        suggestions,
        algorithm: 'PrefixTrie+HashSet+BatchBTreeLookup',
      };
    }

    if (current && parsed.data === current) {
      return {
        requested: params.requestedUsername,
        normalized: parsed.data,
        valid: true,
        available: true,
        isCurrent: true,
        suggestions: [],
        algorithm: 'PrefixTrie+HashSet+BatchBTreeLookup',
      };
    }

    // Authoritative check against DB unique B-Tree index; keeps Trie synchronized with external mutations
    const existing = await this.repo.findUserByUsername(parsed.data);
    if (!existing) {
      this.trie.remove(parsed.data);
      return {
        requested: params.requestedUsername,
        normalized: parsed.data,
        valid: true,
        available: true,
        isCurrent: false,
        suggestions: [],
        algorithm: 'PrefixTrie+HashSet+BatchBTreeLookup',
      };
    }

    this.trie.insert(existing.username);
    const suggestions = await this.generateVerifiedSuggestions({
      requested: parsed.data,
      fullName: params.fullName,
      country: params.country,
      excludeUsername: current,
      limit: suggestionLimit,
    });

    return {
      requested: params.requestedUsername,
      normalized: parsed.data,
      valid: true,
      available: false,
      isCurrent: false,
      reason: 'This username is already taken',
      suggestions,
      algorithm: 'PrefixTrie+HashSet+BatchBTreeLookup',
    };
  }

  async generateVerifiedSuggestions(params: {
    requested: string;
    fullName?: string;
    country?: string;
    excludeUsername?: string;
    limit?: number;
  }): Promise<string[]> {
    await this.ensureHydrated();
    const limit = params.limit ?? 5;

    for (let attempt = 0; attempt < 2; attempt++) {
      const candidates = buildCandidateUsernames({
        requested: params.requested,
        fullName: params.fullName,
        country: params.country,
        trie: this.trie,
        excludeUsername: params.excludeUsername,
        batchSize: 18,
      });
      if (candidates.length === 0) break;

      // Single batched WHERE username IN (...) query instead of N sequential checks
      const taken = new Set(
        (await this.repo.findExistingUsernames(candidates)).map((u) => u.toLowerCase()),
      );
      for (const u of taken) {
        this.trie.insert(u);
      }

      const available = candidates.filter((c) => !taken.has(c)).slice(0, limit);
      if (available.length > 0) {
        return available;
      }
    }

    return [];
  }
}
