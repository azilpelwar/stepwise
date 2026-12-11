import type { Pattern, ProblemListItem } from '@/api/types';

export const PATTERNS: Pattern[] = [
  {
    slug: 'arrays-hashing',
    name: 'Arrays & Hashing',
    description: 'Count, look up and group values in one pass.',
    sortOrder: 1,
    problemCount: 2,
  },
  {
    slug: 'stack-linked-list',
    name: 'Stacks & Linked Lists',
    description: 'Last in, first out.',
    sortOrder: 4,
    problemCount: 1,
  },
];

export const PROBLEMS: ProblemListItem[] = [
  {
    id: 1,
    slug: 'two-sum',
    lcNumber: 1,
    title: 'Two Sum',
    difficulty: 'easy',
    pattern: 'arrays-hashing',
    sortOrder: 1,
    approachCount: 2,
    scenarioTitle: 'Spend a gift card exactly',
  },
  {
    id: 2,
    slug: 'top-k-frequent-elements',
    lcNumber: 347,
    title: 'Top K Frequent Elements',
    difficulty: 'medium',
    pattern: 'arrays-hashing',
    sortOrder: 2,
    approachCount: 3,
    scenarioTitle: 'Most ordered dishes',
  },
  {
    id: 6,
    slug: 'valid-parentheses',
    lcNumber: 20,
    title: 'Valid Parentheses',
    difficulty: 'easy',
    pattern: 'stack-linked-list',
    sortOrder: 1,
    approachCount: 1,
    scenarioTitle: 'Check the brackets',
  },
];
