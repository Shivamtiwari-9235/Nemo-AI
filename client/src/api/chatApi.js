import { apiRequest } from './client';

export function listConversations() {
  return apiRequest('/chat/conversations');
}

export function getConversation(id) {
  return apiRequest(`/chat/conversations/${encodeURIComponent(id)}`);
}

export function sendChatMessage(payload) {
  return apiRequest('/chat/messages', {
    method: 'POST',
    body: payload,
  });
}

export function deleteConversation(id) {
  return apiRequest(`/chat/conversations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
