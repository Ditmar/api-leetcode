export interface Post {
  id: string;
  title: string;
  body: string;
  authorId: string;
  problemId: string | null;
  isHidden: boolean;
  createdAt: Date;
  updatedAt: Date;
}
