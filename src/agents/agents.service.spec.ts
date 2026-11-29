import { Test } from '@nestjs/testing';
import type { AIResponse, ToolCall } from '../llm/interfaces';
import { LlmService } from '../llm/llm.service';
import { AGENT_INSTRUCTION } from './agents.instruction';
import { AgentsService } from './agents.service';

// Use a mocked LlmService to check how the agent handles ticket tool arguments.
describe('AgentsService ticket tool', () => {
  it.each([
    ['{', { error: 'Tool arguments must be valid JSON.' }],
    ['null', { error: 'Expected a single ticketId field.' }],
    ['{}', { error: 'Expected a single ticketId field.' }],
    [
      '{"ticketId":"42"}',
      { error: 'ticketId must be a positive integer or null.' },
    ],
    [
      '{"ticketId":4.2}',
      { error: 'ticketId must be a positive integer or null.' },
    ],
    [
      '{"ticketId":42,"extra":true}',
      { error: 'Expected a single ticketId field.' },
    ],
    ['{"ticketId":42}', { Id: 42 }],
  ])('sends a result to the model for %s', async (args, expected) => {
    const toolCall: ToolCall = {
      type: 'function_call',
      name: 'get_ticket_details',
      call_id: 'call_ticket',
      arguments: args,
    };
    const first: AIResponse = {
      model: 'test-model',
      input: [],
      output: [toolCall],
      content: '',
      toolCalls: [toolCall],
    };
    const final: AIResponse = {
      ...first,
      output: [],
      content: 'Final reply',
      toolCalls: [],
    };
    // Simulate the model asking for a lookup and then composing the final reply.
    const generate = jest
      .fn()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(final);
    const module = await Test.createTestingModule({
      providers: [
        AgentsService,
        {
          provide: LlmService,
          useValue: { generateResponseWithTools: generate },
        },
      ],
    }).compile();

    try {
      await expect(
        module.get(AgentsService).run('Find ticket 42', '1000000123'),
      ).resolves.toBe(final);
      // Check that the second model call includes the matching tool result and disables tools.
      const [input, instructions, toolChoice] = generate.mock.calls[1];
      expect(instructions).toBe(AGENT_INSTRUCTION);
      expect(toolChoice).toBe('none');
      expect(input[1]).toBe(toolCall);
      expect(input[2]).toMatchObject({
        type: 'function_call_output',
        call_id: 'call_ticket',
      });
      expect(JSON.parse(input[2].output)).toMatchObject(expected);
    } finally {
      await module.close();
    }
  });
});
