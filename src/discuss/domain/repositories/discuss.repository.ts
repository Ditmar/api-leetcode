import type { Post } from '../entities/post.entity';
import type { Comment } from '../entities/comment.entity';
import type { Vote, VoteValue } from '../entities/vote.entity';

export interface CreatePostData {
  title: string;
  body: string;
  authorId: string;
  problemId?: string;
}

export interface UpdatePostData {
  title?: string;
  body?: string;
}

export interface PostFilters {
  search?: string;
  problemId?: string;
  authorId?: string;
  sort: 'new' | 'top';
  page: number;
  limit: number;
}

export interface PostSummary extends Post {
  score: number;
  commentCount: number;
}

export interface PaginatedPosts {
  posts: PostSummary[];
  total: number;
}

export interface DiscussRepository {
  findPosts(filters: PostFilters): Promise<PaginatedPosts>;

  findPostById(id: string): Promise<Post | null>;

  createPost(data: CreatePostData): Promise<Post>;

  updatePost(
    id: string,
    authorId: string,
    data: UpdatePostData
  ): Promise<Post | null>;

  deleteOwnPost(id: string, authorId: string): Promise<boolean>;

  findComments(postId: string, page: number, limit: number): Promise<Comment[]>;

  createComment(
    postId: string,
    authorId: string,
    body: string
  ): Promise<Comment>;

  setVote(postId: string, userId: string, value: VoteValue): Promise<Vote>;

  removeVote(postId: string, userId: string): Promise<void>;

  hidePost(id: string): Promise<boolean>;

  deletePostByAdmin(id: string): Promise<boolean>;

  problemExists(id: string): Promise<boolean>;
}
