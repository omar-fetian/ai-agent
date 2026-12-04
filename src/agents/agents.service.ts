import { BadGatewayException, Injectable } from '@nestjs/common';
import { LlmService } from '../llm/llm.service';
import { AGENT_INSTRUCTION } from './agents.instruction';
import { AIResponse } from '../llm/interfaces';
import {
  ResponseInputItem,
  ResponseFunctionToolCall,
} from 'openai/resources/responses/responses';
import { TicketsService } from '../tickets/tickets.service';

// Coordinate the Groq conversation and the application's ticket lookup.
@Injectable()
export class AgentsService {
  constructor(
    private readonly llmService: LlmService,
    private readonly ticketsService: TicketsService,
  ) {}

  async run(
    message: string,
    customerId: string,
    history: ResponseInputItem[] = [],
  ): Promise<AIResponse> {
    const input: ResponseInputItem[] = [
      ...history,
      {
        role: 'user',
        content: message,
      },
    ];

    // Give the model the customer's message so it can reply or request a lookup.
    const response = await this.llmService.generateResponseWithTools(
      input,
      AGENT_INSTRUCTION,
    );

    const toolOutputs: ResponseInputItem[] = [];

    for (const toolCall of response.toolCalls) {
      if (toolCall.name !== 'get_ticket_details') {
        throw new BadGatewayException('Unexpected assistant tool');
      }

      // Match the result to the original call, including validation errors.
      toolOutputs.push({
        type: 'function_call_output',
        call_id: toolCall.call_id,
        output: await this.getTicketToolOutput(toolCall.arguments, customerId),
      });
    }

    // Return direct replies immediately. When a tool ran, send its result back to the model.
    if (toolOutputs.length === 0) {
      return response;
    }

    const functionCalls: ResponseFunctionToolCall[] = response.output.filter(
      (item): item is ResponseFunctionToolCall => item.type === 'function_call',
    );

    return this.llmService.generateResponseWithTools(
      [...input, ...functionCalls, ...toolOutputs],
      AGENT_INSTRUCTION,
      'none',
    );
  }

  private async getTicketToolOutput(
    rawArguments: string,
    customerId: string,
  ): Promise<string> {
    // Tool arguments arrive as JSON text. Validate them before looking up a ticket.
    let args: unknown;
    try {
      args = JSON.parse(rawArguments);
    } catch {
      return JSON.stringify({ error: 'Tool arguments must be valid JSON.' });
    }

    if (
      typeof args !== 'object' ||
      args === null ||
      !('ticketId' in args) ||
      Object.keys(args).length !== 1
    ) {
      return JSON.stringify({ error: 'Expected a single ticketId field.' });
    }

    // A null ticket number means the customer wants the latest ticket on their account.
    if (args.ticketId === null) {
      return JSON.stringify({
        result: 'latest_ticket',
        latestTicket:
          await this.ticketsService.findLatestCustomerTicket(customerId),
      });
    }

    if (
      typeof args.ticketId !== 'number' ||
      !Number.isSafeInteger(args.ticketId) ||
      args.ticketId < 1
    ) {
      return JSON.stringify({
        error: 'ticketId must be a positive integer or null.',
      });
    }

    // Look up the ticket under the verified account. Use the same fallback for missing and inaccessible tickets.
    const ticket = await this.ticketsService.findCustomerTicket(
      args.ticketId,
      customerId,
    );
    if (!ticket) {
      return JSON.stringify({
        result: 'ticket_unavailable',
        requestedTicketId: args.ticketId,
        latestTicket:
          await this.ticketsService.findLatestCustomerTicket(customerId),
      });
    }

    return JSON.stringify(ticket);
  }
}
