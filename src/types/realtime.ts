import type { Room } from './auth';

export interface Participant {
  uid: string;
  displayName: string;
  picture?: string;
}

export interface RoomJoinAck {
  ok: boolean;
  code?: string;
  error?: string;
  roomId?: string;
  room?: Pick<Room, 'id' | 'name' | 'ownerUid' | 'ownerName'>;
  role?: 'host' | 'member';
  participants?: Participant[];
}

export interface ChatMessage {
  id: string;
  roomId: string;
  content: string;
  senderUid: string;
  senderName: string;
  createdAt: string;
  ts: number;
}

export interface SendResult {
  ok: boolean;
  error?: string;
}

export interface HistoryResponse {
  ok: boolean;
  messages?: ChatMessage[];
  hasMore?: boolean;
  error?: string;
}
