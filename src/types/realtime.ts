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
