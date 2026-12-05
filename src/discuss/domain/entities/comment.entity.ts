export interface Comment {
  id: string;
  body: string;
  postId: string;
  authorId: string;
  createdAt: Date;
  updatedAt: Date;
}
