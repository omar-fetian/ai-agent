import { sampleTickets } from './sample-tickets';
import type { Ticket } from './interfaces';

// Copy only the ticket fields the model needs. The sample record also contains the account ID.
function toTicketDetails({
  Id,
  title,
  description,
  status,
  assignee,
}: Ticket): Ticket {
  return { Id, title, description, status, assignee };
}

// Match both the requested ticket number and the verified account.
export function findCustomerTicket(
  ticketId: number,
  accountId: string,
): Ticket | null {
  const ticket = sampleTickets.find(
    (entry) => entry.Id === ticketId && entry.accountId === accountId,
  );

  return ticket ? toTicketDetails(ticket) : null;
}

// Find the latest demo ticket within the verified account.
export function findLatestCustomerTicket(accountId: string): Ticket | null {
  // Sample ticket numbers increase in creation order.
  const latest = sampleTickets.reduce<Ticket | null>((current, ticket) => {
    if (
      ticket.accountId === accountId &&
      (!current || ticket.Id > current.Id)
    ) {
      return ticket;
    }
    return current;
  }, null);

  return latest ? toTicketDetails(latest) : null;
}
