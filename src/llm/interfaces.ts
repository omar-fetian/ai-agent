import type {
  ResponseInputItem,
  ResponseFunctionToolCall,
  ResponseOutputItem,
} from 'openai/resources/responses/responses';

// Use the SDK's function-call format to carry the tool name, arguments, and call ID.
export type ToolCall = ResponseFunctionToolCall;

// Keep the reply and tool calls together so the agent can decide what to do next.
export interface AIResponse {
  model: string;
  input: ResponseInputItem[];
  output: ResponseOutputItem[];
  content: string;
  toolCalls: ToolCall[];
}
