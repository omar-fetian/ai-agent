// Tell the model how to ask for a numbered ticket or the latest ticket. The backend supplies the account.
export const getTicketDetails = {
  type: 'function' as const,
  name: 'get_ticket_details',
  description:
    'Look up a specific or the latest billing or water service ticket on the signed-in customer account.',
  strict: true,
  parameters: {
    type: 'object' as const,
    properties: {
      ticketId: {
        type: ['integer', 'null'],
        description:
          'The positive ticket number provided by the customer, or null for the latest ticket on their account.',
      },
    },
    required: ['ticketId'],
    additionalProperties: false,
  },
};
