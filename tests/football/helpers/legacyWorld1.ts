import { vi } from 'vitest';

// These fixtures still exercise pre-conversion World 1 gameplay until Task 10 replaces or removes them.
vi.mock('../../../src/football/store/toWorld2', () => ({ toWorld2: async () => false }));
