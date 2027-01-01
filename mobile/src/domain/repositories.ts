import type { CreatedRoute, RouteDraft, RoutePayload, Stop, StopPhoto } from './models';

export interface StopsRepository {
  listAll(query: string, signal?: AbortSignal): Promise<Stop[]>;
  get(id: string, signal?: AbortSignal): Promise<Stop>;
}

export interface PhotosRepository {
  list(id: string, signal?: AbortSignal): Promise<StopPhoto[]>;
}

export interface RoutesRepository {
  create(payload: RoutePayload, signal?: AbortSignal): Promise<CreatedRoute>;
}

export interface DraftRepository {
  read(): Promise<RouteDraft | null>;
  write(draft: RouteDraft): Promise<void>;
  clear(): Promise<void>;
}
