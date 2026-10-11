import type { Paginated } from '@autocenter/contracts';

export interface PageParams {
  page: number;
  pageSize: number;
}

export function pageArgs({ page, pageSize }: PageParams) {
  return { skip: (page - 1) * pageSize, take: pageSize };
}

export function toPaginated<T>(
  data: T[],
  total: number,
  { page, pageSize }: PageParams,
): Paginated<T> {
  return {
    data,
    pagination: { page, pageSize, totalItems: total, totalPages: Math.ceil(total / pageSize) },
  };
}
