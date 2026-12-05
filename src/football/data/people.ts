import sample from './people.sample.json';
import type { Snapshot } from '../world/people';

export const samplePeople = sample as Snapshot;

// Task 13 generates people.json. Vite includes it at build time when the file is present.
const snapshots = import.meta.glob<Snapshot>('./people.json', { eager: true, import: 'default' });
export const peopleSnapshot = snapshots['./people.json'] ?? samplePeople;
