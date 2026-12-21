// POST /v1/responses is not implemented. Clients use chat completions.
import { GatewayError } from './claude.mjs';

export async function handleResponses() {
  throw new GatewayError('POST /v1/responses is not implemented. Set the client to the chat completions protocol.', {
    status: 404,
    type: 'invalid_request_error',
  });
}
