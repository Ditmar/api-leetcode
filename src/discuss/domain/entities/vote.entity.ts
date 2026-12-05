export type VoteValue = -1 | 1;

export interface Vote {
  id: string;
  postId: string;
  userId: string;
  value: VoteValue;
  createdAt: Date;
}
