import type {
  AdminTag,
  Page,
  PageQuery,
  TagAdminRepository,
} from '../domain/admin-content';
import {
  TagInUseError,
  TagNameTakenError,
  TagNotFoundError,
} from '../domain/admin-errors';

/**
 * Tags have no `isActive` column. A tag only groups problems, so it is deleted for real,
 * but only when no problem uses it (otherwise 409 TAG_IN_USE).
 */
export class ManageTags {
  constructor(private readonly tags: TagAdminRepository) {}

  list(query: PageQuery): Promise<Page<AdminTag>> {
    return this.tags.list(query);
  }

  async get(id: string): Promise<AdminTag> {
    const tag = await this.tags.findById(id);
    if (!tag) throw new TagNotFoundError(id);
    return tag;
  }

  async create(input: { name: string }): Promise<AdminTag> {
    await this.ensureNameIsFree(input.name);
    return this.tags.create(input);
  }

  async update(id: string, input: { name: string }): Promise<AdminTag> {
    await this.get(id);
    await this.ensureNameIsFree(input.name, id);
    return this.tags.update(id, input);
  }

  async delete(id: string): Promise<void> {
    const tag = await this.get(id);
    if (tag.problemCount > 0) throw new TagInUseError(tag.problemCount);
    await this.tags.delete(id);
  }

  private async ensureNameIsFree(name: string, ownId?: string): Promise<void> {
    const existing = await this.tags.findByName(name);
    if (existing && existing.id !== ownId) throw new TagNameTakenError(name);
  }
}
