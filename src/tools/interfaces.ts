// Define the ticket details returned by both account-scoped lookups.
export interface Ticket {
  Id: number;
  title: string;
  description: string;
  status: 'open' | 'closed' | 'in-progress';
  assignee: string;
}
