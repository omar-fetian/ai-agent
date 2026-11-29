import type { Ticket } from './interfaces';

// Provide demo tickets for two accounts so the lookup can demonstrate account isolation.
export const sampleTickets: ReadonlyArray<Ticket & { accountId: string }> = [
  {
    accountId: '1000000123',
    Id: 42,
    title: 'Sample Ticket Title',
    description: 'This is a sample ticket description.',
    status: 'open',
    assignee: 'John Doe',
  },
  {
    accountId: '1000000123',
    Id: 43,
    title: 'Low water pressure',
    description: 'Water pressure is low in the mornings.',
    status: 'in-progress',
    assignee: 'Sarah Wilson',
  },
  {
    accountId: '1000000123',
    Id: 44,
    title: 'Water meter reading',
    description: 'The customer requested a review of the latest meter reading.',
    status: 'closed',
    assignee: 'Omar Hassan',
  },
  {
    // Use a different account here to demonstrate that the demo token cannot access ticket 45.
    accountId: '1000000456',
    Id: 45,
    title: 'Water supply interruption',
    description: 'The customer reported an interruption in the water supply.',
    status: 'open',
    assignee: 'Maya Patel',
  },
];
